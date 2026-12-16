package org.shomer.android

import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class LocalCaManagerTest {

    @Test
    fun generatesPerDeviceRootCaAndLeafSslContextStrictlyForSearchEngines() {
        val tmpDir = File(System.getProperty("java.io.tmpdir"), "shomer-ca-test-${System.nanoTime()}")
        try {
            val mgr = LocalCaManager(tmpDir)
            val caCert = mgr.ensureInitialized()
            assertNotNull(caCert)
            assertTrue(mgr.publicCertFile.exists())
            assertTrue(mgr.publicCertFile.length() > 300)

            val leafCtx = mgr.getSslContextForHost("www.google.co.il")
            assertNotNull(leafCtx)

            // Universal web protection for ALL general websites — while NEVER touching banking, gov.il, auth, or WhatsApp!
            assertTrue(LocalCaManager.shouldInspectTlsHost("www.google.co.il"))
            assertTrue(LocalCaManager.shouldInspectTlsHost("www.ynet.co.il"))
            assertTrue(LocalCaManager.shouldInspectTlsHost("en.wikipedia.org"))
            assertTrue(LocalCaManager.shouldInspectTlsHost("www.example.com"))
            assertFalse(LocalCaManager.shouldInspectTlsHost("www.bankhapoalim.co.il"))
            assertFalse(LocalCaManager.shouldInspectTlsHost("www.gov.il"))
            assertFalse(LocalCaManager.shouldInspectTlsHost("accounts.google.com"))
            assertFalse(LocalCaManager.shouldInspectTlsHost("web.whatsapp.com"))
            assertFalse(LocalCaManager.shouldInspectTlsHost("shomer-plus.onrender.com"))
        } finally {
            tmpDir.deleteRecursively()
        }
    }
}
