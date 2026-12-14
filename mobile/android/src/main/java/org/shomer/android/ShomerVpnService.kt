package org.shomer.android

import android.content.Intent
import android.net.VpnService
import android.os.ParcelFileDescriptor

class ShomerVpnService : VpnService() {
    private var vpnInterface: ParcelFileDescriptor? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startLocalFilterTunnel()
        return START_STICKY
    }

    private fun startLocalFilterTunnel() {
        val builder = Builder()
            .setSession("Shomer Local Content Protection")
            .addAddress("10.10.0.2", 32)
            .addDnsServer("1.1.1.3")
            .addRoute("1.1.1.3", 32)
            .setBlocking(true)

        vpnInterface?.close()
        vpnInterface = builder.establish()
    }

    override fun onDestroy() {
        vpnInterface?.close()
        vpnInterface = null
        super.onDestroy()
    }
}
