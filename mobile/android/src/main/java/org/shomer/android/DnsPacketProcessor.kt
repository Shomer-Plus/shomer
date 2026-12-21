package org.shomer.android

import java.util.Locale

/**
 * Hardened Dual-Stack IPv4 + IPv6 UDP/DNS Packet Processor for Shomer+ Local VPN.
 *
 * Implements:
 * - RFC 791 (IPv4), RFC 8200 (IPv6 with mandatory pseudo-header UDP checksum), RFC 768 (UDP), RFC 1035 (DNS)
 * - O(labels) HashSet suffix matching (scales to 100k+ domains at <0.01ms/query)
 * - Local SafeSearch VIP rewriting (Google, Bing, YouTube Restricted) with QTYPE 64/65 (SVCB/HTTPS) NODATA suppression
 * - 30-second DNS response TTL clamping (skipping EDNS0 OPT TYPE=41) to defeat Chrome's 5-minute DNS cache
 * - Strict exact-host emergency recovery exemption (never wildcarding *.onrender.com)
 */
object DnsPacketProcessor {

    const val QTYPE_A = 1
    const val QTYPE_AAAA = 28
    const val QTYPE_OPT = 41
    const val QTYPE_SVCB = 64
    const val QTYPE_HTTPS = 65

    private val GOOGLE_SAFESEARCH_IPV4 = byteArrayOf(216.toByte(), 239.toByte(), 38.toByte(), 120.toByte())
    private val GOOGLE_SAFESEARCH_IPV6 = byteArrayOf(
        0x20, 0x01, 0x48, 0x60, 0x48, 0x02, 0x00, 0x32,
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x78,
    )
    private val BING_SAFESEARCH_IPV4 = byteArrayOf(204.toByte(), 79.toByte(), 197.toByte(), 220.toByte())

    private val GOOGLE_SAFESEARCH_HOSTS: Set<String> = setOf(
        "google.com", "www.google.com", "m.google.com", "search.google.com",
        "google.co.il", "www.google.co.il", "m.google.co.il",
        "google.co.uk", "www.google.co.uk",
        "google.ca", "www.google.ca",
        "google.fr", "www.google.fr",
        "google.de", "www.google.de",
    )

    private val BING_SAFESEARCH_HOSTS: Set<String> = setOf(
        "bing.com", "www.bing.com", "m.bing.com",
    )

    private val YOUTUBE_RESTRICTED_HOSTS: Set<String> = setOf(
        "youtube.com", "www.youtube.com", "m.youtube.com",
        "youtubei.googleapis.com", "youtube.googleapis.com",
        "www.youtube-nocookie.com",
    )

    data class ParsedDnsRequest(
        val isIpv6: Boolean,
        val srcIp: ByteArray,
        val dstIp: ByteArray,
        val srcPort: Int,
        val dstPort: Int,
        val dnsPayload: ByteArray,
        val qname: String,
        val qtype: Int,
        val questionEndOffset: Int,
    )

    fun parseUdpDnsRequest(packet: ByteArray, length: Int): ParsedDnsRequest? {
        val safeLen = minOf(length, packet.size)
        if (safeLen < 28) return null
        val version = (packet[0].toInt() ushr 4) and 0x0F
        return when (version) {
            4 -> parseIpv4UdpDnsRequest(packet, safeLen)
            6 -> parseIpv6UdpDnsRequest(packet, safeLen)
            else -> null
        }
    }

    fun parseIpv4UdpDnsRequest(packet: ByteArray, length: Int): ParsedDnsRequest? {
        val safeLen = minOf(length, packet.size)
        if (safeLen < 28) return null
        val version = (packet[0].toInt() ushr 4) and 0x0F
        if (version != 4) return null

        val ihlBytes = (packet[0].toInt() and 0x0F) * 4
        if (ihlBytes < 20 || safeLen < ihlBytes + 8 + 12) return null

        val protocol = packet[9].toInt() and 0xFF
        if (protocol != 17) return null

        val srcPort = readUInt16(packet, ihlBytes)
        val dstPort = readUInt16(packet, ihlBytes + 2)
        if (dstPort != 53) return null

        val udpLength = readUInt16(packet, ihlBytes + 4)
        val dnsOffset = ihlBytes + 8
        val availableDnsLen = minOf(safeLen - dnsOffset, udpLength - 8)
        if (availableDnsLen < 12) return null

        val dnsPayload = packet.copyOfRange(dnsOffset, dnsOffset + availableDnsLen)
        val question = extractQuestion(dnsPayload) ?: return null

        return ParsedDnsRequest(
            isIpv6 = false,
            srcIp = packet.copyOfRange(12, 16),
            dstIp = packet.copyOfRange(16, 20),
            srcPort = srcPort,
            dstPort = dstPort,
            dnsPayload = dnsPayload,
            qname = question.qname,
            qtype = question.qtype,
            questionEndOffset = question.questionEndOffset,
        )
    }

    fun parseIpv6UdpDnsRequest(packet: ByteArray, length: Int): ParsedDnsRequest? {
        val safeLen = minOf(length, packet.size)
        if (safeLen < 40 + 8 + 12) return null
        val version = (packet[0].toInt() ushr 4) and 0x0F
        if (version != 6) return null

        var nextHeader = packet[6].toInt() and 0xFF
        var udpOffset = 40
        var hops = 0
        while (hops < 8 && (nextHeader == 0 || nextHeader == 43 || nextHeader == 44 || nextHeader == 60)) {
            if (nextHeader == 44) {
                if (udpOffset + 8 > safeLen) return null
                val fragOffset = (((packet[udpOffset + 2].toInt() and 0xFF) shl 8) or
                    (packet[udpOffset + 3].toInt() and 0xFF)) ushr 3
                if (fragOffset != 0) return null
                nextHeader = packet[udpOffset].toInt() and 0xFF
                udpOffset += 8
            } else {
                if (udpOffset + 2 > safeLen) return null
                val extLen = ((packet[udpOffset + 1].toInt() and 0xFF) + 1) * 8
                if (udpOffset + extLen > safeLen) return null
                nextHeader = packet[udpOffset].toInt() and 0xFF
                udpOffset += extLen
            }
            hops++
        }
        if (nextHeader != 17 || safeLen < udpOffset + 8 + 12) return null

        val srcPort = readUInt16(packet, udpOffset)
        val dstPort = readUInt16(packet, udpOffset + 2)
        if (dstPort != 53) return null

        val udpLength = readUInt16(packet, udpOffset + 4)
        val dnsOffset = udpOffset + 8
        val availableDnsLen = minOf(safeLen - dnsOffset, udpLength - 8)
        if (availableDnsLen < 12) return null

        val dnsPayload = packet.copyOfRange(dnsOffset, dnsOffset + availableDnsLen)
        val question = extractQuestion(dnsPayload) ?: return null

        return ParsedDnsRequest(
            isIpv6 = true,
            srcIp = packet.copyOfRange(8, 24),
            dstIp = packet.copyOfRange(24, 40),
            srcPort = srcPort,
            dstPort = dstPort,
            dnsPayload = dnsPayload,
            qname = question.qname,
            qtype = question.qtype,
            questionEndOffset = question.questionEndOffset,
        )
    }

    fun normalizeDomainSet(rawSet: Set<String>): Set<String> {
        val out = HashSet<String>(rawSet.size * 2)
        for (raw in rawSet) {
            val clean = raw.trim().trimEnd('.').lowercase(Locale.US)
            if (clean.isNotEmpty()) out.add(clean)
        }
        return out
    }

    /**
     * O(labels) HashSet suffix matcher (~3-5 lookups per DNS packet).
     * Supports both Blacklist mode (`allowlistOnly = false`) and Kosher Default-Deny
     * Allowlist mode (`allowlistOnly = true`, where everything is blocked unless allowed).
     */
    /**
     * Dedicated Sponsored/Ad-click redirect & Google Shopping domains (ADR-0023).
     * Safe to block across all levels without impacting organic Google Search.
     */
    val GOOGLE_AD_AND_SHOPPING_DOMAINS: Set<String> = setOf(
        "googleadservices.com",
        "partner.googleadservices.com",
        "googlesyndication.com",
        "pagead2.googlesyndication.com",
        "tpc.googlesyndication.com",
        "afs.googlesyndication.com",
        "doubleclick.net",
        "adclick.g.doubleclick.net",
        "googleads.g.doubleclick.net",
        "ad.doubleclick.net",
        "adservice.google.com",
        "adservice.google.co.il",
        "ads.google.com",
        "adsense.google.com",
        "shopping.google.com",
        "shopping.google.co.il",
        "2mdn.net",
        "taboola.com",
        "taboolasyndication.com",
        "outbrain.com",
        "outbrainimg.com",
        "mgid.com",
    )

    fun shouldBlockDomain(
        rawDomain: String,
        normalizedBlocked: Set<String>,
        normalizedAllowed: Set<String>,
        criticalServerHost: String = "shomer-plus.onrender.com",
        allowlistOnly: Boolean = false,
    ): Boolean {
        val domain = rawDomain.trim().trimEnd('.').lowercase(Locale.US)
        if (domain.isEmpty()) return false

        val cleanCritical = criticalServerHost.trim().trimEnd('.').lowercase(Locale.US)
        if (cleanCritical.isNotEmpty() && (domain == cleanCritical || domain.endsWith(".$cleanCritical"))) {
            return false
        }

        if (allowlistOnly) {
            // In Default-Deny Kosher mode, longest-suffix match wins (equal-length explicit allowlist
            // beats parent block, while more-specific sub-blocks like images.google.com beat google.com).
            val allowDepth = longestMatchingSuffixLength(domain, normalizedAllowed)
            val blockDepth = longestMatchingSuffixLength(domain, normalizedBlocked)
            if (blockDepth > 0 && blockDepth > allowDepth) return true
            return allowDepth == 0
        }

        if (normalizedBlocked.isEmpty()) return false
        val allowDepth = longestMatchingSuffixLength(domain, normalizedAllowed)
        val blockDepth = longestMatchingSuffixLength(domain, normalizedBlocked)
        if (blockDepth == 0) return false
        // Equal-length match favors explicit allowlist; more-specific sub-block (e.g. adservice.google.com) wins over parent allowlist (google.com)
        return blockDepth > allowDepth
    }

    private fun longestMatchingSuffixLength(domain: String, domainSet: Set<String>): Int {
        if (domainSet.isEmpty()) return 0
        if (domain in domainSet) return domain.length
        var dotIdx = domain.indexOf('.')
        while (dotIdx != -1 && dotIdx < domain.length - 1) {
            val suffix = domain.substring(dotIdx + 1)
            if (suffix in domainSet) return suffix.length
            dotIdx = domain.indexOf('.', dotIdx + 1)
        }
        return 0
    }

    /**
     * Returns a synthetic SafeSearch DNS payload when enforceSafeSearch is enabled and the
     * queried host is Google Search, Bing, or YouTube (when not already blocked).
     * Returns null if this query should be forwarded normally.
     */
    private val REGIONAL_GOOGLE_SEARCH_REGEX =
        Regex("^(www\\.|m\\.|search\\.)?google\\.[a-z]{2,3}(\\.[a-z]{2})?$")

    fun buildSafeSearchDnsPayloadOrNull(
        req: ParsedDnsRequest,
        enforceSafeSearch: Boolean,
        ttlSeconds: Int = 10,
    ): ByteArray? {
        // ADR-0024: Globally suppress HTTPS (65) / SVCB (64) records on ALL queries so Chrome
        // cannot receive alpn=h3 (QUIC), ECH keys, or ipv4hint/ipv6hint bypass records.
        if (req.qtype == QTYPE_HTTPS || req.qtype == QTYPE_SVCB) {
            return buildNoDataDnsPayload(req.dnsPayload, req.questionEndOffset)
        }

        if (!enforceSafeSearch) return null
        val host = req.qname.lowercase(Locale.US)

        val isGoogleOrYt =
            host in GOOGLE_SAFESEARCH_HOSTS ||
                host in YOUTUBE_RESTRICTED_HOSTS ||
                REGIONAL_GOOGLE_SEARCH_REGEX.matches(host)
        val isBing = host in BING_SAFESEARCH_HOSTS
        if (!isGoogleOrYt && !isBing) return null

        if (req.qtype == QTYPE_A) {
            val ipv4 = if (isBing) BING_SAFESEARCH_IPV4 else GOOGLE_SAFESEARCH_IPV4
            return buildSyntheticIpDnsPayload(req.dnsPayload, req.questionEndOffset, QTYPE_A, ipv4, ttlSeconds)
        }

        if (req.qtype == QTYPE_AAAA) {
            return if (isGoogleOrYt) {
                buildSyntheticIpDnsPayload(
                    req.dnsPayload,
                    req.questionEndOffset,
                    QTYPE_AAAA,
                    GOOGLE_SAFESEARCH_IPV6,
                    ttlSeconds,
                )
            } else {
                // Bing SafeSearch VIP is IPv4-only -> return NODATA for AAAA
                buildNoDataDnsPayload(req.dnsPayload, req.questionEndOffset)
            }
        }

        return null
    }

    fun buildNxDomainDnsPayload(queryPayload: ByteArray, questionEndOffset: Int): ByteArray {
        val end = minOf(questionEndOffset, queryPayload.size).coerceAtLeast(0)
        val response = queryPayload.copyOf(maxOf(12, end))
        val rdBit = if (queryPayload.size > 2) (queryPayload[2].toInt() and 0x01) else 0
        response[2] = (0x80 or rdBit).toByte() // QR=1, RD preserved
        response[3] = 0x83.toByte() // RA=1, RCODE=3 (NXDOMAIN)
        response[4] = 0
        response[5] = if (end > 12) 1 else 0
        for (i in 6..11) response[i] = 0
        return response
    }

    fun buildNoDataDnsPayload(queryPayload: ByteArray, questionEndOffset: Int): ByteArray {
        val end = minOf(questionEndOffset, queryPayload.size).coerceAtLeast(0)
        val response = queryPayload.copyOf(maxOf(12, end))
        val rdBit = if (queryPayload.size > 2) (queryPayload[2].toInt() and 0x01) else 0
        response[2] = (0x80 or rdBit).toByte()
        response[3] = 0x80.toByte() // RA=1, RCODE=0 (NOERROR, ANCOUNT=0)
        response[4] = 0
        response[5] = if (end > 12) 1 else 0
        for (i in 6..11) response[i] = 0
        return response
    }

    /** Builds a valid TC=1 (Truncated) response when an upstream UDP reply exceeds TUN MTU (1440B). */
    fun buildTruncatedDnsPayload(queryPayload: ByteArray, questionEndOffset: Int): ByteArray {
        val end = minOf(questionEndOffset, queryPayload.size).coerceAtLeast(0)
        val response = queryPayload.copyOf(maxOf(12, end))
        val rdBit = if (queryPayload.size > 2) (queryPayload[2].toInt() and 0x01) else 0
        response[2] = (0x82 or rdBit).toByte() // QR=1, TC=1, RD preserved
        response[3] = 0x80.toByte() // RA=1, RCODE=0
        response[4] = 0
        response[5] = if (end > 12) 1 else 0
        for (i in 6..11) response[i] = 0
        return response
    }

    private fun buildSyntheticIpDnsPayload(
        queryPayload: ByteArray,
        questionEndOffset: Int,
        rrType: Int,
        ipBytes: ByteArray,
        ttlSeconds: Int,
    ): ByteArray {
        val qEnd = maxOf(12, minOf(questionEndOffset, queryPayload.size))
        // Answer RR: 2-byte pointer (0xC0 0x0C) + TYPE(2) + CLASS(2) + TTL(4) + RDLEN(2) + RDATA
        val answerLen = 12 + ipBytes.size
        val out = ByteArray(qEnd + answerLen)
        System.arraycopy(queryPayload, 0, out, 0, minOf(qEnd, queryPayload.size))

        val rdBit = if (queryPayload.size > 2) (queryPayload[2].toInt() and 0x01) else 0
        out[2] = (0x80 or rdBit).toByte()
        out[3] = 0x80.toByte() // RA=1, NOERROR
        out[4] = 0; out[5] = 1 // QDCOUNT=1
        out[6] = 0; out[7] = 1 // ANCOUNT=1
        out[8] = 0; out[9] = 0 // NSCOUNT=0
        out[10] = 0; out[11] = 0 // ARCOUNT=0

        var p = qEnd
        out[p++] = 0xC0.toByte()
        out[p++] = 0x0C.toByte() // Pointer to QNAME at offset 12
        writeUInt16(out, p, rrType); p += 2
        writeUInt16(out, p, 1); p += 2 // CLASS IN
        writeUInt32(out, p, ttlSeconds.toLong()); p += 4
        writeUInt16(out, p, ipBytes.size); p += 2
        System.arraycopy(ipBytes, 0, out, p, ipBytes.size)
        return out
    }

    /**
     * Clamps all Answer, Authority, and Additional RR TTLs to `maxTtlSeconds` in-place
     * (strictly skipping EDNS0 OPT pseudo-records where TYPE == 41).
     */
    fun clampDnsResponseTtl(dnsResponse: ByteArray, maxTtlSeconds: Int = 30): ByteArray {
        if (dnsResponse.size < 12) return dnsResponse
        val qdCount = readUInt16(dnsResponse, 4)
        val totalRrs = readUInt16(dnsResponse, 6) + readUInt16(dnsResponse, 8) + readUInt16(dnsResponse, 10)
        if (totalRrs == 0) return dnsResponse

        var pos = 12
        // Skip questions
        for (q in 0 until qdCount) {
            pos = skipDnsName(dnsResponse, pos) ?: return dnsResponse
            pos += 4 // QTYPE + QCLASS
            if (pos > dnsResponse.size) return dnsResponse
        }

        // Clamp RR TTLs
        for (i in 0 until totalRrs) {
            pos = skipDnsName(dnsResponse, pos) ?: return dnsResponse
            if (pos + 10 > dnsResponse.size) return dnsResponse
            val rrType = readUInt16(dnsResponse, pos)
            val ttlOffset = pos + 4
            val rdLen = readUInt16(dnsResponse, pos + 8)
            if (rrType != QTYPE_OPT) {
                val currentTtl = readUInt32(dnsResponse, ttlOffset)
                if (currentTtl > maxTtlSeconds.toLong()) {
                    writeUInt32(dnsResponse, ttlOffset, maxTtlSeconds.toLong())
                }
            }
            pos += 10 + rdLen
            if (pos > dnsResponse.size) return dnsResponse
        }
        return dnsResponse
    }

    fun buildUdpResponsePacket(request: ParsedDnsRequest, dnsResponsePayload: ByteArray): ByteArray {
        return if (request.isIpv6) {
            buildIpv6UdpResponsePacket(request, dnsResponsePayload)
        } else {
            buildIpv4UdpResponsePacket(request, dnsResponsePayload)
        }
    }

    fun buildIpv4UdpResponsePacket(request: ParsedDnsRequest, dnsResponsePayload: ByteArray): ByteArray {
        val udpLength = 8 + dnsResponsePayload.size
        val totalLength = 20 + udpLength
        val out = ByteArray(totalLength)

        out[0] = 0x45.toByte()
        out[1] = 0x00
        writeUInt16(out, 2, totalLength)
        out[4] = if (dnsResponsePayload.isNotEmpty()) dnsResponsePayload[0] else 0
        out[5] = if (dnsResponsePayload.size > 1) dnsResponsePayload[1] else 0
        out[6] = 0x40.toByte()
        out[7] = 0x00
        out[8] = 64.toByte()
        out[9] = 17.toByte()
        out[10] = 0
        out[11] = 0
        System.arraycopy(request.dstIp, 0, out, 12, 4)
        System.arraycopy(request.srcIp, 0, out, 16, 4)

        val ipChecksum = computeChecksum(out, 0, 20)
        writeUInt16(out, 10, ipChecksum)

        writeUInt16(out, 20, request.dstPort)
        writeUInt16(out, 22, request.srcPort)
        writeUInt16(out, 24, udpLength)
        writeUInt16(out, 26, 0) // Optional in IPv4 UDP (RFC 768)

        System.arraycopy(dnsResponsePayload, 0, out, 28, dnsResponsePayload.size)
        return out
    }

    fun buildIpv6UdpResponsePacket(request: ParsedDnsRequest, dnsResponsePayload: ByteArray): ByteArray {
        val udpLength = 8 + dnsResponsePayload.size
        val totalLength = 40 + udpLength
        val out = ByteArray(totalLength)

        // 40-byte IPv6 base header
        out[0] = 0x60.toByte() // Version 6
        out[1] = 0x00; out[2] = 0x00; out[3] = 0x00
        writeUInt16(out, 4, udpLength) // Payload length
        out[6] = 17.toByte() // Next Header = UDP
        out[7] = 64.toByte() // Hop Limit
        System.arraycopy(request.dstIp, 0, out, 8, 16) // Src IP = original Dst IP
        System.arraycopy(request.srcIp, 0, out, 24, 16) // Dst IP = original Src IP

        // 8-byte UDP header
        writeUInt16(out, 40, request.dstPort)
        writeUInt16(out, 42, request.srcPort)
        writeUInt16(out, 44, udpLength)
        writeUInt16(out, 46, 0)

        System.arraycopy(dnsResponsePayload, 0, out, 48, dnsResponsePayload.size)

        // Mandatory IPv6 UDP checksum with pseudo-header (RFC 8200 Section 8.1)
        val udpChecksum = computeIpv6UdpChecksum(
            srcIp = request.dstIp,
            dstIp = request.srcIp,
            udpSegment = out,
            udpOffset = 40,
            udpLength = udpLength,
        )
        writeUInt16(out, 46, if (udpChecksum == 0) 0xFFFF else udpChecksum)
        return out
    }

    private data class ParsedQuestion(val qname: String, val qtype: Int, val questionEndOffset: Int)

    private fun extractQuestion(dns: ByteArray): ParsedQuestion? {
        if (dns.size < 13) return null
        val isResponse = (dns[2].toInt() and 0x80) != 0
        if (isResponse) return null
        val qdCount = readUInt16(dns, 4)
        if (qdCount < 1) return null

        val sb = StringBuilder()
        var pos = 12
        var guard = 0
        while (pos < dns.size && guard < 128) {
            guard++
            val labelLen = dns[pos].toInt() and 0xFF
            if (labelLen == 0) {
                pos += 1
                val qtype = if (pos + 2 <= dns.size) readUInt16(dns, pos) else QTYPE_A
                val questionEnd = if (pos + 4 <= dns.size) pos + 4 else pos
                return ParsedQuestion(sb.toString().lowercase(Locale.US), qtype, questionEnd)
            }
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

    private fun skipDnsName(buf: ByteArray, startPos: Int): Int? {
        var pos = startPos
        var guard = 0
        while (pos < buf.size && guard < 128) {
            guard++
            val len = buf[pos].toInt() and 0xFF
            if (len == 0) return pos + 1
            if ((len and 0xC0) == 0xC0) {
                return if (pos + 2 <= buf.size) pos + 2 else null
            }
            pos += 1 + len
        }
        return null
    }

    private fun matchesAnySuffix(domain: String, normalizedSet: Set<String>): Boolean {
        if (normalizedSet.isEmpty()) return false
        var current = domain
        while (true) {
            if (normalizedSet.contains(current)) return true
            val dot = current.indexOf('.')
            if (dot < 0 || dot + 1 >= current.length) return false
            current = current.substring(dot + 1)
        }
    }

    private fun readUInt16(buf: ByteArray, offset: Int): Int {
        return ((buf[offset].toInt() and 0xFF) shl 8) or (buf[offset + 1].toInt() and 0xFF)
    }

    private fun writeUInt16(buf: ByteArray, offset: Int, value: Int) {
        buf[offset] = ((value ushr 8) and 0xFF).toByte()
        buf[offset + 1] = (value and 0xFF).toByte()
    }

    private fun readUInt32(buf: ByteArray, offset: Int): Long {
        return ((buf[offset].toLong() and 0xFF) shl 24) or
            ((buf[offset + 1].toLong() and 0xFF) shl 16) or
            ((buf[offset + 2].toLong() and 0xFF) shl 8) or
            (buf[offset + 3].toLong() and 0xFF)
    }

    private fun writeUInt32(buf: ByteArray, offset: Int, value: Long) {
        buf[offset] = ((value ushr 24) and 0xFF).toByte()
        buf[offset + 1] = ((value ushr 16) and 0xFF).toByte()
        buf[offset + 2] = ((value ushr 8) and 0xFF).toByte()
        buf[offset + 3] = (value and 0xFF).toByte()
    }

    private fun computeChecksum(buf: ByteArray, offset: Int, length: Int): Int {
        var sum = 0L
        var i = offset
        val end = offset + length
        while (i + 1 < end) {
            sum += ((buf[i].toInt() and 0xFF) shl 8) or (buf[i + 1].toInt() and 0xFF)
            i += 2
        }
        if (i < end) {
            sum += (buf[i].toInt() and 0xFF) shl 8
        }
        while ((sum ushr 16) != 0L) {
            sum = (sum and 0xFFFF) + (sum ushr 16)
        }
        return (sum.inv() and 0xFFFF).toInt()
    }

    private fun computeIpv6UdpChecksum(
        srcIp: ByteArray,
        dstIp: ByteArray,
        udpSegment: ByteArray,
        udpOffset: Int,
        udpLength: Int,
    ): Int {
        var sum = 0L
        for (i in 0 until 16 step 2) {
            sum += ((srcIp[i].toInt() and 0xFF) shl 8) or (srcIp[i + 1].toInt() and 0xFF)
            sum += ((dstIp[i].toInt() and 0xFF) shl 8) or (dstIp[i + 1].toInt() and 0xFF)
        }
        sum += udpLength.toLong()
        sum += 17L // Next Header = UDP

        var i = udpOffset
        val end = udpOffset + udpLength
        while (i + 1 < end) {
            sum += ((udpSegment[i].toInt() and 0xFF) shl 8) or (udpSegment[i + 1].toInt() and 0xFF)
            i += 2
        }
        if (i < end) {
            sum += (udpSegment[i].toInt() and 0xFF) shl 8
        }
        while ((sum ushr 16) != 0L) {
            sum = (sum and 0xFFFF) + (sum ushr 16)
        }
        return (sum.inv() and 0xFFFF).toInt()
    }
}
