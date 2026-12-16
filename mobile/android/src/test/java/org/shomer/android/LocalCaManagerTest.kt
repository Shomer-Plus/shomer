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

            // Strictly search engines ONLY — never banking or messaging!
            assertTrue(LocalCaManager.isSearchEngineMitmTarget("www.google.co.il"))
            assertTrue(LocalCaManager.isSearchEngineMitmTarget("www.google.com"))
            assertTrue(LocalCaManager.isSearchEngineMitmTarget("www.bing.com"))
            assertFalse(LocalCaManager.isSearchEngineMitmTarget("www.bankhapoalim.co.il"))
            assertFalse(LocalCaManager.isSearchEngineMitmTarget("web.whatsapp.com"))
            assertFalse(LocalCaManager.isSearchEngineMitmTarget("shomer-plus.onrender.com"))
        } finally {
            tmpDir.deleteRecursively()
        }
    }
}
