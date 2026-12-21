package org.shomer.android

/**
 * Pure Domain Packet Inspector for Anti-Bypass Hardening (ADR-0032 Slice 4).
 *
 * Inspects raw IPv4 and IPv6 packet headers captured by the local TUN interface
 * to identify and drop encrypted DNS & QUIC bypass vectors:
 * - UDP 443 (QUIC / HTTP/3): dropping forces Chrome & WebView into seamless
 *   TCP TLS fallback where LocalFilteringProxy performs 0ms pre-render DOM filtering.
 * - TCP 853 (DNS-over-TLS / DoT): prevents hardcoded private DoT bypass.
 * - UDP 853 (DNS-over-QUIC / DoQ): prevents hardcoded DoQ bypass.
 */
object AntiBypassPacketInspector {
    private const val PROTO_TCP = 6
    private const val PROTO_UDP = 17
    private const val PORT_QUIC_HTTPS = 443
    private const val PORT_DOT_DOQ = 853

    enum class PacketAction {
        ALLOW,
        DROP_QUIC_UDP_443,
        DROP_DOT_TCP_853,
        DROP_DOQ_UDP_853,
    }

    fun inspectIpPacket(packet: ByteArray, length: Int = packet.size): PacketAction {
        if (length < 20 || packet.size < length) return PacketAction.ALLOW
        val version = (packet[0].toInt() ushr 4) and 0x0F

        val proto: Int
        val transportOffset: Int

        when (version) {
            4 -> {
                val ihl = (packet[0].toInt() and 0x0F) * 4
                if (ihl < 20 || length < ihl + 4) return PacketAction.ALLOW
                proto = packet[9].toInt() and 0xFF
                transportOffset = ihl
            }
            6 -> {
                if (length < 44) return PacketAction.ALLOW
                var nextHdr = packet[6].toInt() and 0xFF
                var offset = 40
                var hops = 0
                while (hops < 8 && (nextHdr == 0 || nextHdr == 43 || nextHdr == 44 || nextHdr == 60)) {
                    if (nextHdr == 44) {
                        // RFC 8200 §4.5: Fragment header is fixed 8 bytes; non-first fragments lack L4 ports
                        if (offset + 8 > length) return PacketAction.ALLOW
                        val fragOffset = (((packet[offset + 2].toInt() and 0xFF) shl 8) or
                            (packet[offset + 3].toInt() and 0xFF)) ushr 3
                        if (fragOffset != 0) return PacketAction.ALLOW
                        nextHdr = packet[offset].toInt() and 0xFF
                        offset += 8
                    } else {
                        if (offset + 2 > length) return PacketAction.ALLOW
                        val extLen = ((packet[offset + 1].toInt() and 0xFF) + 1) * 8
                        if (offset + extLen > length) return PacketAction.ALLOW
                        nextHdr = packet[offset].toInt() and 0xFF
                        offset += extLen
                    }
                    hops++
                }
                if (offset + 4 > length) return PacketAction.ALLOW
                proto = nextHdr
                transportOffset = offset
            }
            else -> return PacketAction.ALLOW
        }

        val dstPort =
            ((packet[transportOffset + 2].toInt() and 0xFF) shl 8) or
                (packet[transportOffset + 3].toInt() and 0xFF)

        return when {
            proto == PROTO_UDP && dstPort == PORT_QUIC_HTTPS -> PacketAction.DROP_QUIC_UDP_443
            proto == PROTO_TCP && dstPort == PORT_DOT_DOQ -> PacketAction.DROP_DOT_TCP_853
            proto == PROTO_UDP && dstPort == PORT_DOT_DOQ -> PacketAction.DROP_DOQ_UDP_853
            else -> PacketAction.ALLOW
        }
    }
}
