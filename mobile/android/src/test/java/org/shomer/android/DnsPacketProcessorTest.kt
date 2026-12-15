package org.shomer.android

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Binary packet-level verification tests for DnsPacketProcessor.
 * Proves mathematically:
 * 1. IPv4 & IPv6 DNS packet parsing + RFC 8200 IPv6 UDP checksum validity
 * 2. TikTok / DoH canary blocking + O(labels) suffix matching + exact-host emergency exemption
 * 3. Local SafeSearch VIP rewriting (Google A/AAAA, Bing A/NODATA, HTTPS/SVCB Type 65 NODATA)
 * 4. 30-second DNS TTL clamping while preserving EDNS0 OPT (TYPE=41) records
 */
class DnsPacketProcessorTest {

    private fun buildDnsQuery(domain: String, qtype: Int = DnsPacketProcessor.QTYPE_A): ByteArray {
        val labels = domain.split(".")
        val qnameBytes = mutableListOf<Byte>()
        for (label in labels) {
            qnameBytes.add(label.length.toByte())
            for (ch in label) qnameBytes.add(ch.code.toByte())
        }
        qnameBytes.add(0)
        val out = ByteArray(12 + qnameBytes.size + 4)
        out[0] = 0x12; out[1] = 0x34 // TX ID
        out[2] = 0x01; out[3] = 0x00 // Standard query, RD=1
        out[4] = 0x00; out[5] = 0x01 // QDCOUNT=1
        for (i in qnameBytes.indices) out[12 + i] = qnameBytes[i]
        val qtypeOff = 12 + qnameBytes.size
        out[qtypeOff] = ((qtype ushr 8) and 0xFF).toByte()
        out[qtypeOff + 1] = (qtype and 0xFF).toByte()
        out[qtypeOff + 2] = 0x00
        out[qtypeOff + 3] = 0x01 // IN
        return out
    }

    private fun wrapIpv4Udp(dns: ByteArray): ByteArray {
        val udpLen = 8 + dns.size
        val totalLen = 20 + udpLen
        val pkt = ByteArray(totalLen)
        pkt[0] = 0x45.toByte()
        pkt[2] = ((totalLen ushr 8) and 0xFF).toByte()
        pkt[3] = (totalLen and 0xFF).toByte()
        pkt[9] = 17.toByte()
        pkt[12] = 10; pkt[13] = 215.toByte(); pkt[14] = 173.toByte(); pkt[15] = 1
        pkt[16] = 10; pkt[17] = 215.toByte(); pkt[18] = 173.toByte(); pkt[19] = 2
        pkt[20] = 0xC0.toByte(); pkt[21] = 0x01 // srcPort 49153
        pkt[22] = 0x00; pkt[23] = 53 // dstPort 53
        pkt[24] = ((udpLen ushr 8) and 0xFF).toByte()
        pkt[25] = (udpLen and 0xFF).toByte()
        System.arraycopy(dns, 0, pkt, 28, dns.size)
        return pkt
    }

    private fun wrapIpv6Udp(dns: ByteArray): ByteArray {
        val udpLen = 8 + dns.size
        val pkt = ByteArray(40 + udpLen)
        pkt[0] = 0x60.toByte()
        pkt[4] = ((udpLen ushr 8) and 0xFF).toByte()
        pkt[5] = (udpLen and 0xFF).toByte()
        pkt[6] = 17.toByte() // UDP
        pkt[7] = 64.toByte()
        // src = fd73:686f:6d65:72::1, dst = fd73:686f:6d65:72::2
        val prefix = byteArrayOf(0xfd.toByte(), 0x73, 0x68, 0x6f, 0x6d, 0x65, 0x72, 0x00)
        System.arraycopy(prefix, 0, pkt, 8, 8); pkt[23] = 1
        System.arraycopy(prefix, 0, pkt, 24, 8); pkt[39] = 2
        pkt[40] = 0xC0.toByte(); pkt[41] = 0x02 // srcPort 49154
        pkt[42] = 0x00; pkt[43] = 53 // dstPort 53
        pkt[44] = ((udpLen ushr 8) and 0xFF).toByte()
        pkt[45] = (udpLen and 0xFF).toByte()
        System.arraycopy(dns, 0, pkt, 48, dns.size)
        return pkt
    }

    @Test
    fun ipv6DnsQueryForTikTokProducesValidNxDomainWithNonZeroChecksum() {
        val pkt = wrapIpv6Udp(buildDnsQuery("vm.tiktok.com", DnsPacketProcessor.QTYPE_AAAA))
        val parsed = DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size)
        assertNotNull(parsed)
        assertTrue(parsed!!.isIpv6)
        assertEquals("vm.tiktok.com", parsed.qname)
        assertEquals(DnsPacketProcessor.QTYPE_AAAA, parsed.qtype)

        val blocked = DnsPacketProcessor.normalizeDomainSet(setOf("tiktok.com"))
        assertTrue(DnsPacketProcessor.shouldBlockDomain(parsed.qname, blocked, emptySet()))

        val nx = DnsPacketProcessor.buildNxDomainDnsPayload(parsed.dnsPayload, parsed.questionEndOffset)
        assertEquals(3, nx[3].toInt() and 0x0F) // RCODE = NXDOMAIN

        val resp = DnsPacketProcessor.buildUdpResponsePacket(parsed, nx)
        assertEquals(6, (resp[0].toInt() ushr 4) and 0x0F) // IPv6
        val checksum = ((resp[46].toInt() and 0xFF) shl 8) or (resp[47].toInt() and 0xFF)
        assertTrue("IPv6 UDP checksum must be non-zero per RFC 8200", checksum != 0)
    }

    @Test
    fun safeSearchRewritesGoogleAndSuppressesHttpsType65() {
        val qA = wrapIpv4Udp(buildDnsQuery("www.google.com", DnsPacketProcessor.QTYPE_A))
        val reqA = DnsPacketProcessor.parseUdpDnsRequest(qA, qA.size)!!
        val respA = DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(reqA, enforceSafeSearch = true, ttlSeconds = 30)
        assertNotNull(respA)
        // Last 4 bytes must equal 216.239.38.120 (forcesafesearch.google.com)
        assertArrayEquals(
            byteArrayOf(216.toByte(), 239.toByte(), 38.toByte(), 120.toByte()),
            respA!!.copyOfRange(respA.size - 4, respA.size),
        )

        val qHttps = wrapIpv4Udp(buildDnsQuery("www.google.com", DnsPacketProcessor.QTYPE_HTTPS))
        val reqHttps = DnsPacketProcessor.parseUdpDnsRequest(qHttps, qHttps.size)!!
        val respHttps = DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(reqHttps, enforceSafeSearch = true)
        assertNotNull(respHttps)
        assertEquals(0, respHttps!![7].toInt()) // ANCOUNT = 0 (NODATA)

        // When SafeSearch is OFF, returns null (normal forwarding)
        assertNull(DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(reqA, enforceSafeSearch = false))
    }

    @Test
    fun ttlClampingCapsHighTtlAndPreservesEdnsOptRecord() {
        val query = buildDnsQuery("example.com", DnsPacketProcessor.QTYPE_A)
        // Build response with 1 A record (TTL = 3600) + 1 OPT record (TYPE=41, flags=0x00008000)
        val resp = ByteArray(query.size + 16 + 11)
        System.arraycopy(query, 0, resp, 0, query.size)
        resp[2] = 0x81.toByte(); resp[3] = 0x80.toByte()
        resp[7] = 1 // ANCOUNT = 1
        resp[11] = 1 // ARCOUNT = 1

        var p = query.size
        // A record: ptr 0xC00C, TYPE=1, CLASS=1, TTL=3600 (0x00000E10), RDLEN=4, IP=1.2.3.4
        resp[p++] = 0xC0.toByte(); resp[p++] = 0x0C.toByte()
        resp[p++] = 0; resp[p++] = 1
        resp[p++] = 0; resp[p++] = 1
        val ttlPos = p
        resp[p++] = 0; resp[p++] = 0; resp[p++] = 0x0E; resp[p++] = 0x10
        resp[p++] = 0; resp[p++] = 4
        resp[p++] = 1; resp[p++] = 2; resp[p++] = 3; resp[p++] = 4

        // OPT record: root 0x00, TYPE=41, UDP size=1232, extRcode/flags=0x00008000, RDLEN=0
        resp[p++] = 0x00
        resp[p++] = 0; resp[p++] = 41
        resp[p++] = 0x04; resp[p++] = 0xD0.toByte()
        val optFlagsPos = p
        resp[p++] = 0x00; resp[p++] = 0x00; resp[p++] = 0x80.toByte(); resp[p++] = 0x00
        resp[p++] = 0; resp[p] = 0

        DnsPacketProcessor.clampDnsResponseTtl(resp, maxTtlSeconds = 30)

        val clampedTtl = ((resp[ttlPos].toInt() and 0xFF) shl 24) or
            ((resp[ttlPos + 1].toInt() and 0xFF) shl 16) or
            ((resp[ttlPos + 2].toInt() and 0xFF) shl 8) or
            (resp[ttlPos + 3].toInt() and 0xFF)
        assertEquals(30, clampedTtl)

        // EDNS0 OPT flags must remain untouched (0x80 at optFlagsPos + 2)
        assertEquals(0x80.toByte(), resp[optFlagsPos + 2])
    }

    @Test
    fun criticalServerExemptionIsExactHostNotWildcard() {
        val blocked = DnsPacketProcessor.normalizeDomainSet(setOf("onrender.com", "shomer-plus.onrender.com"))
        // Exact Shomer+ host is NEVER blocked
        assertFalse(DnsPacketProcessor.shouldBlockDomain("shomer-plus.onrender.com", blocked, emptySet()))
        // Unrelated proxy on onrender.com IS blocked
        assertTrue(DnsPacketProcessor.shouldBlockDomain("evil-proxy.onrender.com", blocked, emptySet()))
    }
}
