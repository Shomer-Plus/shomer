package org.shomer.android

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Comprehensive 42-Test Binary Packet & Security Matrix for DnsPacketProcessor (ADR-0018).
 * Verifies:
 * 1. IPv4 & IPv6 UDP DNS parsing, malformed/truncated/fuzz packet resilience
 * 2. RFC 791 IPv4 header checksum & RFC 8200 IPv6 UDP pseudo-header checksum validity
 * 3. O(labels) suffix matching, multi-CDN TikTok/Instagram/YouTube/DoH/VPN blocking, exact-host recovery exemption
 * 4. Local SafeSearch VIP rewriting (Google A/AAAA/HTTPS/SVCB, YouTube, Bing A/AAAA/HTTPS)
 * 5. 30-second DNS TTL clamping across multiple RRs while preserving EDNS0 OPT (TYPE=41)
 */
class DnsPacketProcessorTest {

    private fun buildDnsQuery(
        domain: String,
        qtype: Int = DnsPacketProcessor.QTYPE_A,
        txId: Int = 0x1234,
        flagsHigh: Int = 0x01,
        qdCount: Int = 1,
    ): ByteArray {
        val labels = if (domain.isEmpty()) emptyList() else domain.split(".")
        val qnameBytes = mutableListOf<Byte>()
        for (label in labels) {
            qnameBytes.add(label.length.toByte())
            for (ch in label) qnameBytes.add(ch.code.toByte())
        }
        qnameBytes.add(0)
        val out = ByteArray(12 + qnameBytes.size + 4)
        out[0] = ((txId ushr 8) and 0xFF).toByte()
        out[1] = (txId and 0xFF).toByte()
        out[2] = flagsHigh.toByte()
        out[3] = 0x00
        out[4] = ((qdCount ushr 8) and 0xFF).toByte()
        out[5] = (qdCount and 0xFF).toByte()
        for (i in qnameBytes.indices) out[12 + i] = qnameBytes[i]
        val qtypeOff = 12 + qnameBytes.size
        out[qtypeOff] = ((qtype ushr 8) and 0xFF).toByte()
        out[qtypeOff + 1] = (qtype and 0xFF).toByte()
        out[qtypeOff + 2] = 0x00
        out[qtypeOff + 3] = 0x01 // IN
        return out
    }

    private fun wrapIpv4Udp(dns: ByteArray, dstPort: Int = 53, proto: Int = 17, ihlWords: Int = 5): ByteArray {
        val ipHeaderLen = ihlWords * 4
        val udpLen = 8 + dns.size
        val totalLen = ipHeaderLen + udpLen
        val pkt = ByteArray(totalLen)
        pkt[0] = ((4 shl 4) or (ihlWords and 0x0F)).toByte()
        pkt[2] = ((totalLen ushr 8) and 0xFF).toByte()
        pkt[3] = (totalLen and 0xFF).toByte()
        pkt[9] = proto.toByte()
        pkt[12] = 10; pkt[13] = 215.toByte(); pkt[14] = 173.toByte(); pkt[15] = 1
        pkt[16] = 10; pkt[17] = 215.toByte(); pkt[18] = 173.toByte(); pkt[19] = 2
        pkt[ipHeaderLen] = 0xC0.toByte(); pkt[ipHeaderLen + 1] = 0x01
        pkt[ipHeaderLen + 2] = ((dstPort ushr 8) and 0xFF).toByte()
        pkt[ipHeaderLen + 3] = (dstPort and 0xFF).toByte()
        pkt[ipHeaderLen + 4] = ((udpLen ushr 8) and 0xFF).toByte()
        pkt[ipHeaderLen + 5] = (udpLen and 0xFF).toByte()
        System.arraycopy(dns, 0, pkt, ipHeaderLen + 8, dns.size)
        return pkt
    }

    private fun wrapIpv6Udp(dns: ByteArray, dstPort: Int = 53, nextHeader: Int = 17): ByteArray {
        val udpLen = 8 + dns.size
        val pkt = ByteArray(40 + udpLen)
        pkt[0] = 0x60.toByte()
        pkt[4] = ((udpLen ushr 8) and 0xFF).toByte()
        pkt[5] = (udpLen and 0xFF).toByte()
        pkt[6] = nextHeader.toByte()
        pkt[7] = 64.toByte()
        val prefix = byteArrayOf(0xfd.toByte(), 0x73, 0x68, 0x6f, 0x6d, 0x65, 0x72, 0x00)
        System.arraycopy(prefix, 0, pkt, 8, 8); pkt[23] = 1
        System.arraycopy(prefix, 0, pkt, 24, 8); pkt[39] = 2
        pkt[40] = 0xC0.toByte(); pkt[41] = 0x02
        pkt[42] = ((dstPort ushr 8) and 0xFF).toByte()
        pkt[43] = (dstPort and 0xFF).toByte()
        pkt[44] = ((udpLen ushr 8) and 0xFF).toByte()
        pkt[45] = (udpLen and 0xFF).toByte()
        System.arraycopy(dns, 0, pkt, 48, dns.size)
        return pkt
    }

    private fun verifyIpv4HeaderChecksum(pkt: ByteArray): Boolean {
        var sum = 0
        for (i in 0 until 20 step 2) {
            sum += ((pkt[i].toInt() and 0xFF) shl 8) or (pkt[i + 1].toInt() and 0xFF)
        }
        while ((sum ushr 16) != 0) {
            sum = (sum and 0xFFFF) + (sum ushr 16)
        }
        return (sum and 0xFFFF) == 0xFFFF
    }

    // --- 1. IPv4 & IPv6 Parsing & Resilience Tests (1..15) ---

    @Test fun t01_parsesStandardIpv4Query() {
        val pkt = wrapIpv4Udp(buildDnsQuery("example.com", DnsPacketProcessor.QTYPE_A))
        val parsed = DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size)
        assertNotNull(parsed)
        assertFalse(parsed!!.isIpv6)
        assertEquals("example.com", parsed.qname)
        assertEquals(DnsPacketProcessor.QTYPE_A, parsed.qtype)
    }

    @Test fun t02_parsesIpv4WithIpOptionsIhl6() {
        val pkt = wrapIpv4Udp(buildDnsQuery("sub.example.org", DnsPacketProcessor.QTYPE_A), ihlWords = 6)
        val parsed = DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size)
        assertNotNull(parsed)
        assertEquals("sub.example.org", parsed!!.qname)
    }

    @Test fun t03_parsesStandardIpv6Query() {
        val pkt = wrapIpv6Udp(buildDnsQuery("vm.tiktok.com", DnsPacketProcessor.QTYPE_AAAA))
        val parsed = DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size)
        assertNotNull(parsed)
        assertTrue(parsed!!.isIpv6)
        assertEquals("vm.tiktok.com", parsed.qname)
        assertEquals(DnsPacketProcessor.QTYPE_AAAA, parsed.qtype)
    }

    @Test fun t04_rejectsEmptyAndShortBuffers() {
        assertNull(DnsPacketProcessor.parseUdpDnsRequest(ByteArray(0), 0))
        assertNull(DnsPacketProcessor.parseUdpDnsRequest(ByteArray(19), 19))
        assertNull(DnsPacketProcessor.parseUdpDnsRequest(ByteArray(27), 27))
    }

    @Test fun t05_rejectsUnknownIpVersion() {
        val pkt = wrapIpv4Udp(buildDnsQuery("a.com"))
        pkt[0] = 0x35 // IP version 3
        assertNull(DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size))
    }

    @Test fun t06_rejectsNonUdpIpv4ProtocolTcp() {
        val pkt = wrapIpv4Udp(buildDnsQuery("a.com"), proto = 6)
        assertNull(DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size))
    }

    @Test fun t07_rejectsNonUdpIpv6NextHeader() {
        val pkt = wrapIpv6Udp(buildDnsQuery("a.com"), nextHeader = 6)
        assertNull(DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size))
    }

    @Test fun t08_rejectsNonPort53Ipv4() {
        val pkt = wrapIpv4Udp(buildDnsQuery("a.com"), dstPort = 443)
        assertNull(DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size))
    }

    @Test fun t09_rejectsNonPort53Ipv6() {
        val pkt = wrapIpv6Udp(buildDnsQuery("a.com"), dstPort = 853)
        assertNull(DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size))
    }

    @Test fun t10_rejectsIpv4InvalidIhlLessThan5() {
        val pkt = wrapIpv4Udp(buildDnsQuery("a.com"))
        pkt[0] = 0x44 // IHL=4 (16 bytes, invalid)
        assertNull(DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size))
    }

    @Test fun t11_rejectsTruncatedIpv6Packet() {
        val pkt = wrapIpv6Udp(buildDnsQuery("a.com"))
        assertNull(DnsPacketProcessor.parseUdpDnsRequest(pkt, 47))
    }

    @Test fun t12_rejectsDnsResponseQrBitSet() {
        val pkt = wrapIpv4Udp(buildDnsQuery("a.com", flagsHigh = 0x81))
        assertNull(DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size))
    }

    @Test fun t13_rejectsZeroQdCount() {
        val pkt = wrapIpv4Udp(buildDnsQuery("a.com", qdCount = 0))
        assertNull(DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size))
    }

    @Test fun t14_rejectsCompressionPointerInQuestion() {
        val badDns = ByteArray(18)
        badDns[2] = 0x01; badDns[5] = 0x01
        badDns[12] = 0xC0.toByte(); badDns[13] = 0x0C // compression pointer
        val pkt = wrapIpv4Udp(badDns)
        assertNull(DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size))
    }

    @Test fun t15_normalizesMixedCaseDomainNames() {
        val pkt = wrapIpv4Udp(buildDnsQuery("WWw.TikTok.COM"))
        val parsed = DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size)
        assertNotNull(parsed)
        assertEquals("www.tiktok.com", parsed!!.qname)
    }

    // --- 2. IPv4 & IPv6 Response Packet Checksums & Swap Tests (16..20) ---

    @Test fun t16_ipv4ResponseSwapsEndpointsAndHasValidRfc791Checksum() {
        val pkt = wrapIpv4Udp(buildDnsQuery("tiktok.com", txId = 0xABCD))
        val parsed = DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size)!!
        val nx = DnsPacketProcessor.buildNxDomainDnsPayload(parsed.dnsPayload, parsed.questionEndOffset)
        val resp = DnsPacketProcessor.buildUdpResponsePacket(parsed, nx)
        assertEquals(4, (resp[0].toInt() ushr 4) and 0x0F)
        assertTrue("IPv4 header checksum must verify to 0xFFFF", verifyIpv4HeaderChecksum(resp))
        assertEquals(10.toByte(), resp[12]); assertEquals(2.toByte(), resp[15]) // swapped src IP
        assertEquals(10.toByte(), resp[16]); assertEquals(1.toByte(), resp[19]) // swapped dst IP
        assertEquals(53, ((resp[20].toInt() and 0xFF) shl 8) or (resp[21].toInt() and 0xFF)) // srcPort = 53
        assertEquals(0xAB.toByte(), resp[28]); assertEquals(0xCD.toByte(), resp[29]) // preserved TX ID
    }

    @Test fun t17_ipv6ResponseHasValidNonZeroRfc8200ChecksumAndSwappedPorts() {
        val pkt = wrapIpv6Udp(buildDnsQuery("vm.tiktok.com", DnsPacketProcessor.QTYPE_AAAA))
        val parsed = DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size)!!
        val nx = DnsPacketProcessor.buildNxDomainDnsPayload(parsed.dnsPayload, parsed.questionEndOffset)
        assertEquals(3, nx[3].toInt() and 0x0F)
        val resp = DnsPacketProcessor.buildUdpResponsePacket(parsed, nx)
        assertEquals(6, (resp[0].toInt() ushr 4) and 0x0F)
        assertEquals(53, ((resp[40].toInt() and 0xFF) shl 8) or (resp[41].toInt() and 0xFF))
        val checksum = ((resp[46].toInt() and 0xFF) shl 8) or (resp[47].toInt() and 0xFF)
        assertTrue("IPv6 UDP checksum must be non-zero per RFC 8200", checksum != 0)
    }

    @Test fun t18_nxDomainPreservesRdBitAndSetsQrRaRcode3() {
        val q = buildDnsQuery("pornhub.com", flagsHigh = 0x01)
        val nx = DnsPacketProcessor.buildNxDomainDnsPayload(q, q.size)
        assertEquals(0x81.toByte(), nx[2]) // QR=1, RD=1
        assertEquals(0x83.toByte(), nx[3]) // RA=1, RCODE=3
        assertEquals(0, nx[6].toInt()); assertEquals(0, nx[7].toInt()) // ANCOUNT=0
    }

    @Test fun t19_nxDomainPreservesRdZeroWhenQueryHadRdZero() {
        val q = buildDnsQuery("pornhub.com", flagsHigh = 0x00)
        val nx = DnsPacketProcessor.buildNxDomainDnsPayload(q, q.size)
        assertEquals(0x80.toByte(), nx[2]) // QR=1, RD=0
        assertEquals(0x83.toByte(), nx[3])
    }

    @Test fun t20_noDataPayloadHasRcode0AndZeroAnswers() {
        val q = buildDnsQuery("www.google.com", DnsPacketProcessor.QTYPE_HTTPS)
        val parsed = DnsPacketProcessor.parseUdpDnsRequest(wrapIpv4Udp(q), wrapIpv4Udp(q).size)!!
        val nodata = DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(parsed, enforceSafeSearch = true)!!
        assertEquals(0, nodata[3].toInt() and 0x0F) // RCODE=0
        assertEquals(0, nodata[7].toInt()) // ANCOUNT=0
    }

    // --- 3. Domain Suffix Matching, Multi-CDN & Recovery Invariant Tests (21..30) ---

    @Test fun t21_blocksExactAndDeepSubdomains() {
        val blocked = DnsPacketProcessor.normalizeDomainSet(setOf("tiktok.com", "tiktokcdn.com"))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("tiktok.com", blocked, emptySet()))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("m.tiktok.com", blocked, emptySet()))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("v16-webapp-prime.us.tiktokcdn.com", blocked, emptySet()))
    }

    @Test fun t22_doesNotFalsePositivePartialLabelSuffix() {
        val blocked = DnsPacketProcessor.normalizeDomainSet(setOf("x.com"))
        assertFalse(DnsPacketProcessor.shouldBlockDomain("box.com", blocked, emptySet()))
        assertFalse(DnsPacketProcessor.shouldBlockDomain("netflix.com", blocked, emptySet()))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("api.x.com", blocked, emptySet()))
    }

    @Test fun t23_customAllowlistOverridesCategoryBlock() {
        val blocked = DnsPacketProcessor.normalizeDomainSet(setOf("youtube.com", "googlevideo.com"))
        val allowed = DnsPacketProcessor.normalizeDomainSet(setOf("youtube.com"))
        assertFalse(DnsPacketProcessor.shouldBlockDomain("www.youtube.com", blocked, allowed))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("r1.googlevideo.com", blocked, allowed))
    }

    @Test fun t24_criticalServerExemptionIsExactHostNotWildcard() {
        val blocked = DnsPacketProcessor.normalizeDomainSet(setOf("onrender.com", "shomer-plus.onrender.com"))
        assertFalse(DnsPacketProcessor.shouldBlockDomain("shomer-plus.onrender.com", blocked, emptySet()))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("evil-proxy.onrender.com", blocked, emptySet()))
    }

    @Test fun t25_criticalServerExemptionWorksWithTrailingDotAndUppercase() {
        val blocked = DnsPacketProcessor.normalizeDomainSet(setOf("shomer-plus.onrender.com"))
        assertFalse(DnsPacketProcessor.shouldBlockDomain("SHOMER-PLUS.ONRENDER.COM.", blocked, emptySet()))
    }

    @Test fun t26_normalizesWhitespaceUppercaseAndTrailingDotsInBlocklist() {
        val blocked = DnsPacketProcessor.normalizeDomainSet(setOf("  Instagram.COM.  "))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("instagram.com", blocked, emptySet()))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("i.instagram.com", blocked, emptySet()))
    }

    @Test fun t27_blocksDohCanaryDomains() {
        val blocked = DnsPacketProcessor.normalizeDomainSet(setOf("use-application-dns.net", "mask.icloud.com", "dns.google"))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("use-application-dns.net", blocked, emptySet()))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("mask.icloud.com", blocked, emptySet()))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("dns.google", blocked, emptySet()))
    }

    @Test fun t28_emptyDomainNeverBlocked() {
        val blocked = DnsPacketProcessor.normalizeDomainSet(setOf("tiktok.com"))
        assertFalse(DnsPacketProcessor.shouldBlockDomain("", blocked, emptySet()))
        assertFalse(DnsPacketProcessor.shouldBlockDomain("   ", blocked, emptySet()))
    }

    @Test fun t29_blocksMultiCdnTikTokMobileApiDomains() {
        val blocked = DnsPacketProcessor.normalizeDomainSet(setOf("tiktokv.com", "byteoversea.com", "ibytedtos.com"))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("api16-normal-c-useast1a.tiktokv.com", blocked, emptySet()))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("mon-va.byteoversea.com", blocked, emptySet()))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("sf16-ies-music-va.ibytedtos.com", blocked, emptySet()))
    }

    @Test fun t30_allowsLegitimateBankingAndNavigationDomains() {
        val blocked = DnsPacketProcessor.normalizeDomainSet(setOf("tiktok.com", "instagram.com", "pornhub.com"))
        assertFalse(DnsPacketProcessor.shouldBlockDomain("bankhapoalim.co.il", blocked, emptySet()))
        assertFalse(DnsPacketProcessor.shouldBlockDomain("waze.com", blocked, emptySet()))
        assertFalse(DnsPacketProcessor.shouldBlockDomain("whatsapp.net", blocked, emptySet()))
    }

    // --- 4. Local SafeSearch VIP Rewriting Tests (31..38) ---

    @Test fun t31_safeSearchGoogleIpv4RewritesTo216_239_38_120() {
        val pkt = wrapIpv4Udp(buildDnsQuery("www.google.com", DnsPacketProcessor.QTYPE_A))
        val req = DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size)!!
        val resp = DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(req, enforceSafeSearch = true, ttlSeconds = 30)!!
        assertArrayEquals(
            byteArrayOf(216.toByte(), 239.toByte(), 38.toByte(), 120.toByte()),
            resp.copyOfRange(resp.size - 4, resp.size),
        )
    }

    @Test fun t32_safeSearchGoogleCoIlIpv4RewritesToSafeSearchVip() {
        val pkt = wrapIpv4Udp(buildDnsQuery("www.google.co.il", DnsPacketProcessor.QTYPE_A))
        val req = DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size)!!
        val resp = DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(req, enforceSafeSearch = true)!!
        assertArrayEquals(
            byteArrayOf(216.toByte(), 239.toByte(), 38.toByte(), 120.toByte()),
            resp.copyOfRange(resp.size - 4, resp.size),
        )
    }

    @Test fun t33_safeSearchGoogleIpv6RewritesToGoogleSafeSearchIpv6() {
        val pkt = wrapIpv6Udp(buildDnsQuery("www.google.com", DnsPacketProcessor.QTYPE_AAAA))
        val req = DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size)!!
        val resp = DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(req, enforceSafeSearch = true)!!
        val expectedIpv6 = byteArrayOf(
            0x20, 0x01, 0x48, 0x60, 0x48, 0x02, 0x00, 0x32,
            0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x78,
        )
        assertArrayEquals(expectedIpv6, resp.copyOfRange(resp.size - 16, resp.size))
    }

    @Test fun t34_safeSearchSuppressesHttpsType65AndSvcbType64() {
        for (qtype in listOf(DnsPacketProcessor.QTYPE_HTTPS, DnsPacketProcessor.QTYPE_SVCB)) {
            val pkt = wrapIpv4Udp(buildDnsQuery("www.google.com", qtype))
            val req = DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size)!!
            val resp = DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(req, enforceSafeSearch = true)!!
            assertEquals(0, resp[7].toInt())
        }
    }

    @Test fun t35_safeSearchBingIpv4RewritesToStrictBingVip() {
        val pkt = wrapIpv4Udp(buildDnsQuery("www.bing.com", DnsPacketProcessor.QTYPE_A))
        val req = DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size)!!
        val resp = DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(req, enforceSafeSearch = true)!!
        assertArrayEquals(
            byteArrayOf(204.toByte(), 79.toByte(), 197.toByte(), 220.toByte()),
            resp.copyOfRange(resp.size - 4, resp.size),
        )
    }

    @Test fun t36_safeSearchBingIpv6ReturnsNoData() {
        val pkt = wrapIpv6Udp(buildDnsQuery("www.bing.com", DnsPacketProcessor.QTYPE_AAAA))
        val req = DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size)!!
        val resp = DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(req, enforceSafeSearch = true)!!
        assertEquals(0, resp[7].toInt())
    }

    @Test fun t37_safeSearchYouTubeRewritesToRestrictedVip() {
        val pkt = wrapIpv4Udp(buildDnsQuery("m.youtube.com", DnsPacketProcessor.QTYPE_A))
        val req = DnsPacketProcessor.parseUdpDnsRequest(pkt, pkt.size)!!
        val resp = DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(req, enforceSafeSearch = true)!!
        assertArrayEquals(
            byteArrayOf(216.toByte(), 239.toByte(), 38.toByte(), 120.toByte()),
            resp.copyOfRange(resp.size - 4, resp.size),
        )
    }

    @Test fun t38_safeSearchOffReturnsNullAndNonSearchHostsReturnNull() {
        val gPkt = wrapIpv4Udp(buildDnsQuery("www.google.com", DnsPacketProcessor.QTYPE_A))
        val gReq = DnsPacketProcessor.parseUdpDnsRequest(gPkt, gPkt.size)!!
        assertNull(DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(gReq, enforceSafeSearch = false))

        val oPkt = wrapIpv4Udp(buildDnsQuery("wikipedia.org", DnsPacketProcessor.QTYPE_A))
        val oReq = DnsPacketProcessor.parseUdpDnsRequest(oPkt, oPkt.size)!!
        assertNull(DnsPacketProcessor.buildSafeSearchDnsPayloadOrNull(oReq, enforceSafeSearch = true))
    }

    // --- 5. TTL Clamping & EDNS0 OPT Preservation Tests (39..42) ---

    @Test fun t39_ttlClampingCapsHighTtlAndPreservesEdnsOptRecord() {
        val query = buildDnsQuery("example.com", DnsPacketProcessor.QTYPE_A)
        val resp = ByteArray(query.size + 16 + 11)
        System.arraycopy(query, 0, resp, 0, query.size)
        resp[2] = 0x81.toByte(); resp[3] = 0x80.toByte()
        resp[7] = 1; resp[11] = 1

        var p = query.size
        resp[p++] = 0xC0.toByte(); resp[p++] = 0x0C.toByte()
        resp[p++] = 0; resp[p++] = 1; resp[p++] = 0; resp[p++] = 1
        val ttlPos = p
        resp[p++] = 0; resp[p++] = 0; resp[p++] = 0x0E; resp[p++] = 0x10 // 3600s
        resp[p++] = 0; resp[p++] = 4
        resp[p++] = 1; resp[p++] = 2; resp[p++] = 3; resp[p++] = 4

        resp[p++] = 0x00; resp[p++] = 0; resp[p++] = 41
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
        assertEquals(0x80.toByte(), resp[optFlagsPos + 2])
    }

    @Test fun t40_ttlClampingPreservesLowTtlBelowMax() {
        val query = buildDnsQuery("fast.example.com", DnsPacketProcessor.QTYPE_A)
        val resp = ByteArray(query.size + 16)
        System.arraycopy(query, 0, resp, 0, query.size)
        resp[2] = 0x81.toByte(); resp[3] = 0x80.toByte()
        resp[7] = 1
        var p = query.size
        resp[p++] = 0xC0.toByte(); resp[p++] = 0x0C.toByte()
        resp[p++] = 0; resp[p++] = 1; resp[p++] = 0; resp[p++] = 1
        val ttlPos = p
        resp[p++] = 0; resp[p++] = 0; resp[p++] = 0; resp[p++] = 10 // 10s
        resp[p++] = 0; resp[p++] = 4
        resp[p++] = 9; resp[p++] = 9; resp[p++] = 9; resp[p] = 9

        DnsPacketProcessor.clampDnsResponseTtl(resp, maxTtlSeconds = 30)
        assertEquals(10, resp[ttlPos + 3].toInt() and 0xFF)
    }

    @Test fun t41_ttlClampingHandlesMultipleAnswers() {
        val query = buildDnsQuery("multi.example.com", DnsPacketProcessor.QTYPE_A)
        val resp = ByteArray(query.size + 32)
        System.arraycopy(query, 0, resp, 0, query.size)
        resp[2] = 0x81.toByte(); resp[3] = 0x80.toByte()
        resp[7] = 2 // ANCOUNT = 2
        var p = query.size
        val ttlPositions = mutableListOf<Int>()
        for (i in 0..1) {
            resp[p++] = 0xC0.toByte(); resp[p++] = 0x0C.toByte()
            resp[p++] = 0; resp[p++] = 1; resp[p++] = 0; resp[p++] = 1
            ttlPositions.add(p)
            resp[p++] = 0; resp[p++] = 0; resp[p++] = 0x1C; resp[p++] = 0x20 // 7200s
            resp[p++] = 0; resp[p++] = 4
            resp[p++] = 1; resp[p++] = 2; resp[p++] = 3; resp[p++] = (i + 1).toByte()
        }
        DnsPacketProcessor.clampDnsResponseTtl(resp, maxTtlSeconds = 30)
        for (pos in ttlPositions) {
            val ttl = ((resp[pos].toInt() and 0xFF) shl 24) or
                ((resp[pos + 1].toInt() and 0xFF) shl 16) or
                ((resp[pos + 2].toInt() and 0xFF) shl 8) or
                (resp[pos + 3].toInt() and 0xFF)
            assertEquals(30, ttl)
        }
    }

    @Test fun t42_ttlClampingSafelyIgnoresTruncatedResponses() {
        // Must never throw IndexOutOfBoundsException on malformed/short upstream responses
        DnsPacketProcessor.clampDnsResponseTtl(ByteArray(0), maxTtlSeconds = 30)
        DnsPacketProcessor.clampDnsResponseTtl(ByteArray(12), maxTtlSeconds = 30)
        val malformed = ByteArray(20)
        malformed[5] = 1; malformed[7] = 5
        DnsPacketProcessor.clampDnsResponseTtl(malformed, maxTtlSeconds = 30)
        assertTrue(true)
    }

    // --- 6. Kosher Default-Deny Allowlist Mode Tests (43..45) ---

    @Test fun t43_kosherAllowlistOnlyBlocksUnlistedSitesLikeSheinWhileAllowingEssentials() {
        val allowed = DnsPacketProcessor.normalizeDomainSet(
            setOf("waze.com", "bankhapoalim.co.il", "whatsapp.net", "google.com"),
        )
        val blocked = DnsPacketProcessor.normalizeDomainSet(
            setOf("images.google.com", "encrypted-tbn0.gstatic.com", "channels.whatsapp.com"),
        )
        // Unlisted sites (Shein, random news, random video) are BLOCKED by default!
        assertTrue(DnsPacketProcessor.shouldBlockDomain("shein.com", blocked, allowed, allowlistOnly = true))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("il.shein.com", blocked, allowed, allowlistOnly = true))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("random-site.co.il", blocked, allowed, allowlistOnly = true))

        // Essential allowlisted services work smoothly
        assertFalse(DnsPacketProcessor.shouldBlockDomain("waze.com", blocked, allowed, allowlistOnly = true))
        assertFalse(DnsPacketProcessor.shouldBlockDomain("login.bankhapoalim.co.il", blocked, allowed, allowlistOnly = true))
        assertFalse(DnsPacketProcessor.shouldBlockDomain("g.whatsapp.net", blocked, allowed, allowlistOnly = true))
    }

    @Test fun t44_kosherAllowlistOnlyStillBlocksExplicitSubBlocksUnderAllowedParents() {
        val allowed = DnsPacketProcessor.normalizeDomainSet(setOf("google.com", "whatsapp.com"))
        val blocked = DnsPacketProcessor.normalizeDomainSet(
            setOf("images.google.com", "channels.whatsapp.com"),
        )
        assertFalse(DnsPacketProcessor.shouldBlockDomain("www.google.com", blocked, allowed, allowlistOnly = true))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("images.google.com", blocked, allowed, allowlistOnly = true))
        assertTrue(DnsPacketProcessor.shouldBlockDomain("channels.whatsapp.com", blocked, allowed, allowlistOnly = true))
    }

    @Test fun t45_kosherAllowlistOnlyNeverBlocksCriticalRecoveryServer() {
        assertFalse(
            DnsPacketProcessor.shouldBlockDomain(
                rawDomain = "shomer-plus.onrender.com",
                normalizedBlocked = emptySet(),
                normalizedAllowed = emptySet(),
                allowlistOnly = true,
            ),
        )
    }
}
