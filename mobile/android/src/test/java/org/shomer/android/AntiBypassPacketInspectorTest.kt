package org.shomer.android

import org.junit.Assert.assertEquals
import org.junit.Test

class AntiBypassPacketInspectorTest {

    private fun buildIpv4Packet(proto: Int, dstPort: Int): ByteArray {
        val pkt = ByteArray(28)
        pkt[0] = 0x45 // IPv4, IHL=5 (20 bytes)
        pkt[9] = proto.toByte()
        pkt[22] = ((dstPort ushr 8) and 0xFF).toByte()
        pkt[23] = (dstPort and 0xFF).toByte()
        return pkt
    }

    private fun buildIpv6Packet(nextHeader: Int, dstPort: Int): ByteArray {
        val pkt = ByteArray(48)
        pkt[0] = 0x60 // IPv6
        pkt[6] = nextHeader.toByte()
        pkt[42] = ((dstPort ushr 8) and 0xFF).toByte()
        pkt[43] = (dstPort and 0xFF).toByte()
        return pkt
    }

    @Test
    fun dropsIpv4AndIpv6QuicUdp443() {
        assertEquals(
            AntiBypassPacketInspector.PacketAction.DROP_QUIC_UDP_443,
            AntiBypassPacketInspector.inspectIpPacket(buildIpv4Packet(17, 443)),
        )
        assertEquals(
            AntiBypassPacketInspector.PacketAction.DROP_QUIC_UDP_443,
            AntiBypassPacketInspector.inspectIpPacket(buildIpv6Packet(17, 443)),
        )
    }

    @Test
    fun dropsDotTcp853AndDoqUdp853() {
        assertEquals(
            AntiBypassPacketInspector.PacketAction.DROP_DOT_TCP_853,
            AntiBypassPacketInspector.inspectIpPacket(buildIpv4Packet(6, 853)),
        )
        assertEquals(
            AntiBypassPacketInspector.PacketAction.DROP_DOQ_UDP_853,
            AntiBypassPacketInspector.inspectIpPacket(buildIpv6Packet(17, 853)),
        )
    }

    @Test
    fun allowsNormalTcp443AndDnsUdp53() {
        assertEquals(
            AntiBypassPacketInspector.PacketAction.ALLOW,
            AntiBypassPacketInspector.inspectIpPacket(buildIpv4Packet(6, 443)),
        )
        assertEquals(
            AntiBypassPacketInspector.PacketAction.ALLOW,
            AntiBypassPacketInspector.inspectIpPacket(buildIpv4Packet(17, 53)),
        )
        assertEquals(
            AntiBypassPacketInspector.PacketAction.ALLOW,
            AntiBypassPacketInspector.inspectIpPacket(ByteArray(10)),
        )
    }
}
