package org.shomer.android

import java.util.Locale

/**
 * Pure IPv4 + UDP + DNS packet parser and response builder for Shomer+ local DNS VPN filtering.
 *
 * Implements RFC 791 (IPv4), RFC 768 (UDP), and RFC 1035 (DNS) with strict bounds checking
 * so malformed packets never crash the VPN loop.
 */
object DnsPacketProcessor {

    private val SHOMER_CRITICAL_DOMAINS: Set<String> = setOf(
        "shomer-plus.onrender.com",
        "onrender.com",
        "github.com",
        "githubusercontent.com",
    )

    data class ParsedDnsRequest(
        val srcIp: ByteArray,
        val dstIp: ByteArray,
        val srcPort: Int,
        val dstPort: Int,
        val dnsPayload: ByteArray,
        val qname: String,
        val questionEndOffset: Int,
    )

    fun parseIpv4UdpDnsRequest(packet: ByteArray, length: Int): ParsedDnsRequest? {
        if (length < 28) return null
        val version = (packet[0].toInt() ushr 4) and 0x0F
        if (version != 4) return null

        val ihlBytes = (packet[0].toInt() and 0x0F) * 4
        if (ihlBytes < 20 || length < ihlBytes + 8 + 12) return null

        val protocol = packet[9].toInt() and 0xFF
        if (protocol != 17) return null // UDP only

        val srcPort = readUInt16(packet, ihlBytes)
        val dstPort = readUInt16(packet, ihlBytes + 2)
        if (dstPort != 53) return null

        val udpLength = readUInt16(packet, ihlBytes + 4)
        val dnsOffset = ihlBytes + 8
        val availableDnsLen = minOf(length - dnsOffset, udpLength - 8)
        if (availableDnsLen < 12) return null

        val dnsPayload = packet.copyOfRange(dnsOffset, dnsOffset + availableDnsLen)
        val (qname, qEnd) = extractQname(dnsPayload) ?: return null

        return ParsedDnsRequest(
            srcIp = packet.copyOfRange(12, 16),
            dstIp = packet.copyOfRange(16, 20),
            srcPort = srcPort,
            dstPort = dstPort,
            dnsPayload = dnsPayload,
            qname = qname,
            questionEndOffset = qEnd,
        )
    }

    fun shouldBlockDomain(
        rawDomain: String,
        blockedDomains: Set<String>,
        allowedDomains: Set<String>,
    ): Boolean {
        val domain = rawDomain.trim().trimEnd('.').lowercase(Locale.US)
        if (domain.isEmpty() || blockedDomains.isEmpty()) return false

        // Anti-Lockout invariant: never block Shomer+ recovery/control domains
        for (critical in SHOMER_CRITICAL_DOMAINS) {
            if (isDomainOrSubdomain(domain, critical)) return false
        }
        for (allowed in allowedDomains) {
            val cleanAllowed = allowed.trim().trimEnd('.').lowercase(Locale.US)
            if (cleanAllowed.isNotEmpty() && isDomainOrSubdomain(domain, cleanAllowed)) {
                return false
            }
        }
        for (blocked in blockedDomains) {
            val cleanBlocked = blocked.trim().trimEnd('.').lowercase(Locale.US)
            if (cleanBlocked.isNotEmpty() && isDomainOrSubdomain(domain, cleanBlocked)) {
                return true
            }
        }
        return false
    }

    fun buildNxDomainDnsPayload(queryPayload: ByteArray, questionEndOffset: Int): ByteArray {
        val end = minOf(questionEndOffset, queryPayload.size)
        val response = queryPayload.copyOfRange(0, maxOf(12, end))
        val rdBit = queryPayload[2].toInt() and 0x01
        response[2] = (0x80 or rdBit).toByte() // QR=1, Opcode=0, AA=0, TC=0, RD preserved
        response[3] = 0x83.toByte() // RA=1, RCODE=3 (NXDOMAIN)
        // QDCOUNT = 1, ANCOUNT = 0, NSCOUNT = 0, ARCOUNT = 0
        response[4] = 0
        response[5] = if (end > 12) 1 else 0
        for (i in 6..11) {
            response[i] = 0
        }
        return response
    }

    fun buildIpv4UdpResponsePacket(
        request: ParsedDnsRequest,
        dnsResponsePayload: ByteArray,
    ): ByteArray {
        val udpLength = 8 + dnsResponsePayload.size
        val totalLength = 20 + udpLength
        val out = ByteArray(totalLength)

        // IPv4 header (20 bytes)
        out[0] = 0x45.toByte() // Version 4, IHL 5
        out[1] = 0x00
        writeUInt16(out, 2, totalLength)
        // Identification from DNS Transaction ID
        out[4] = if (dnsResponsePayload.isNotEmpty()) dnsResponsePayload[0] else 0
        out[5] = if (dnsResponsePayload.size > 1) dnsResponsePayload[1] else 0
        out[6] = 0x40.toByte() // Don't Fragment
        out[7] = 0x00
        out[8] = 64.toByte() // TTL
        out[9] = 17.toByte() // UDP
        out[10] = 0
        out[11] = 0
        // Swap src and dst IPs
        System.arraycopy(request.dstIp, 0, out, 12, 4)
        System.arraycopy(request.srcIp, 0, out, 16, 4)

        val ipChecksum = computeIpv4HeaderChecksum(out, 0, 20)
        writeUInt16(out, 10, ipChecksum)

        // UDP header (8 bytes)
        writeUInt16(out, 20, request.dstPort)
        writeUInt16(out, 22, request.srcPort)
        writeUInt16(out, 24, udpLength)
        writeUInt16(out, 26, 0) // Optional UDP checksum in IPv4 (RFC 768)

        // DNS payload
        System.arraycopy(dnsResponsePayload, 0, out, 28, dnsResponsePayload.size)
        return out
    }

    private fun extractQname(dns: ByteArray): Pair<String, Int>? {
        if (dns.size < 13) return null
        val sb = StringBuilder()
        var pos = 12
        var guard = 0
        while (pos < dns.size && guard < 128) {
            guard++
            val labelLen = dns[pos].toInt() and 0xFF
            if (labelLen == 0) {
                pos += 1
                // Skip QTYPE (2) + QCLASS (2) if present
                val questionEnd = if (pos + 4 <= dns.size) pos + 4 else pos
                return sb.toString().lowercase(Locale.US) to questionEnd
            }
            // Reject compressed pointers in QNAME (malformed for a standard question)
            if ((labelLen and 0xC0) != 0) return null
            if (pos + 1 + labelLen > dns.size) return null
            if (sb.isNotEmpty()) sb.append('.')
            for (i in 0 until labelLen) {
                sb.append((dns[pos + 1 + i].toInt() and 0xFF).toChar())
            }
            pos += 1 + labelLen
        }
        return null
    }

    private fun isDomainOrSubdomain(domain: String, candidate: String): Boolean {
        return domain == candidate || domain.endsWith(".$candidate")
    }

    private fun readUInt16(buf: ByteArray, offset: Int): Int {
        return ((buf[offset].toInt() and 0xFF) shl 8) or (buf[offset + 1].toInt() and 0xFF)
    }

    private fun writeUInt16(buf: ByteArray, offset: Int, value: Int) {
        buf[offset] = ((value ushr 8) and 0xFF).toByte()
        buf[offset + 1] = (value and 0xFF).toByte()
    }

    private fun computeIpv4HeaderChecksum(buf: ByteArray, offset: Int, length: Int): Int {
        var sum = 0
        var i = offset
        while (i < offset + length) {
            val word = ((buf[i].toInt() and 0xFF) shl 8) or (buf[i + 1].toInt() and 0xFF)
            sum += word
            if ((sum and 0xFFFF0000.toInt()) != 0) {
                sum = (sum and 0xFFFF) + (sum ushr 16)
            }
            i += 2
        }
        while ((sum ushr 16) != 0) {
            sum = (sum and 0xFFFF) + (sum ushr 16)
        }
        return (sum.inv()) and 0xFFFF
    }
}
