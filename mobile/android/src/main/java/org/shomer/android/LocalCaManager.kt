package org.shomer.android

import org.bouncycastle.asn1.x500.X500Name
import org.bouncycastle.asn1.x509.BasicConstraints
import org.bouncycastle.asn1.x509.ExtendedKeyUsage
import org.bouncycastle.asn1.x509.Extension
import org.bouncycastle.asn1.x509.GeneralName
import org.bouncycastle.asn1.x509.GeneralNames
import org.bouncycastle.asn1.x509.KeyPurposeId
import org.bouncycastle.asn1.x509.KeyUsage
import org.bouncycastle.cert.jcajce.JcaX509CertificateConverter
import org.bouncycastle.cert.jcajce.JcaX509ExtensionUtils
import org.bouncycastle.cert.jcajce.JcaX509v3CertificateBuilder
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.math.BigInteger
import java.security.KeyPair
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.SecureRandom
import java.security.cert.X509Certificate
import java.util.Date
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import javax.net.ssl.KeyManagerFactory
import javax.net.ssl.SSLContext

/**
 * Rimon-Style Per-Device Local CA Manager (ADR-0026).
 *
 * Generates a unique 2048-bit RSA Root CA strictly inside the phone's private storage
 * (private key NEVER leaves the device — 100% Zero-Log, $0) and signs ephemeral leaf
 * certificates in RAM strictly for search engines (google.*, bing.com) so normal Chrome
 * receives pre-render sanitized HTML with zero flash.
 */
class LocalCaManager(private val storageDir: File) {

    companion object {
        private const val CA_ALIAS = "shomer-local-ca"
        private const val CA_SUBJECT = "CN=Shomer Plus Local Protection CA, O=Shomer Plus Open Source"
        private const val KEYSTORE_FILE = "shomer-local-ca.p12"
        private const val PUBLIC_CERT_FILE = "ShomerLocalCA.crt"
        private val STORE_PASS = "shomer-local-ca-store".toCharArray()

        /**
         * Hosts that MUST NEVER be TLS-inspected (banking, government, payments,
         * auth, Play Store, WhatsApp, Shomer+ recovery). Every other general web
         * host IS inspected in Chrome for universal zero-flash protection (ADR-0027).
         */
        private val NEVER_MITM_SUFFIXES = setOf(
            "shomer-plus.onrender.com",
            "github.com",
            "githubusercontent.com",
            "accounts.google.com",
            "play.google.com",
            "android.clients.google.com",
            "fcm.googleapis.com",
            "firebaseinstallations.googleapis.com",
            "whatsapp.com",
            "whatsapp.net",
            "apple.com",
            "icloud.com",
            "gov.il",
            "bankhapoalim.co.il",
            "leumi.co.il",
            "discountbank.co.il",
            "mizrahi-tefahot.co.il",
            "fibi.co.il",
            "bankotsar.co.il",
            "bankjerusalem.co.il",
            "onezero.co.il",
            "isracard.co.il",
            "cal-online.co.il",
            "max.co.il",
            "bitpay.co.il",
            "payboxapp.com",
            "paypal.com",
            "stripe.com",
        )

        /**
         * Returns true for general web hosts (universal Rimon-style protection in Chrome),
         * and false for banking, auth, government, messaging, and Shomer+ recovery hosts.
         */
        fun shouldInspectTlsHost(rawHost: String): Boolean {
            val host = rawHost.trim().lowercase(Locale.US).trimEnd('.')
            if (host.isEmpty() || !host.contains('.')) return false
            // Never MITM raw IP literals
            if (host.all { it.isDigit() || it == '.' || it == ':' }) return false
            for (suffix in NEVER_MITM_SUFFIXES) {
                if (host == suffix || host.endsWith(".$suffix")) return false
            }
            return true
        }
    }

    private val random = SecureRandom()
    // Bounded 128-entry LRU cache (ADR-0029): prevents OOM on long-running devices
    private val leafCacheLock = Any()
    private val leafSslContexts = object : LinkedHashMap<String, SSLContext>(128, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, SSLContext>?): Boolean {
            return size > 128
        }
    }
    // Single shared 2048-bit RSA keypair across leaf certs: <5ms handshake instead of ~300ms per new host!
    private val sharedLeafKeyPair: KeyPair by lazy { generateRsaKeyPair() }

    @Volatile
    private var caPrivateKey: PrivateKey? = null

    @Volatile
    private var caCertificate: X509Certificate? = null

    val publicCertFile: File
        get() = File(storageDir, PUBLIC_CERT_FILE)

    @Synchronized
    fun ensureInitialized(): X509Certificate {
        caCertificate?.let { return it }
        if (!storageDir.exists()) storageDir.mkdirs()

        val ksFile = File(storageDir, KEYSTORE_FILE)
        if (ksFile.exists()) {
            try {
                val ks = KeyStore.getInstance("PKCS12")
                FileInputStream(ksFile).use { ks.load(it, STORE_PASS) }
                val key = ks.getKey(CA_ALIAS, STORE_PASS) as? PrivateKey
                val cert = ks.getCertificate(CA_ALIAS) as? X509Certificate
                if (key != null && cert != null) {
                    caPrivateKey = key
                    caCertificate = cert
                    if (!publicCertFile.exists()) {
                        FileOutputStream(publicCertFile).use { it.write(cert.encoded) }
                    }
                    return cert
                }
            } catch (_: Exception) {
                // Regenerate cleanly if corrupted
            }
        }

        val keyPair = generateRsaKeyPair()
        val now = System.currentTimeMillis()
        val notBefore = Date(now - 24L * 60 * 60 * 1000)
        val notAfter = Date(now + 10L * 365 * 24 * 60 * 60 * 1000)
        val subject = X500Name(CA_SUBJECT)
        val serial = BigInteger(128, random).abs()

        val builder = JcaX509v3CertificateBuilder(
            subject,
            serial,
            notBefore,
            notAfter,
            subject,
            keyPair.public,
        )
        val extUtils = JcaX509ExtensionUtils()
        builder.addExtension(Extension.basicConstraints, true, BasicConstraints(true))
        builder.addExtension(Extension.keyUsage, true, KeyUsage(KeyUsage.keyCertSign or KeyUsage.cRLSign))
        builder.addExtension(Extension.subjectKeyIdentifier, false, extUtils.createSubjectKeyIdentifier(keyPair.public))

        val signer = JcaContentSignerBuilder("SHA256WithRSA").build(keyPair.private)
        val cert = JcaX509CertificateConverter().getCertificate(builder.build(signer))

        val ks = KeyStore.getInstance("PKCS12")
        ks.load(null, STORE_PASS)
        ks.setKeyEntry(CA_ALIAS, keyPair.private, STORE_PASS, arrayOf(cert))
        FileOutputStream(ksFile).use { ks.store(it, STORE_PASS) }
        FileOutputStream(publicCertFile).use { it.write(cert.encoded) }

        caPrivateKey = keyPair.private
        caCertificate = cert
        return cert
    }

    /**
     * Checks whether the user has installed our local CA into the Android User CA store.
     * Safe no-op (returns false) on non-Android JVM tests.
     */
    fun isInstalledInAndroidTrustStore(): Boolean {
        return try {
            val localCert = ensureInitialized()
            val ks = KeyStore.getInstance("AndroidCAStore")
            ks.load(null, null)
            val aliases = ks.aliases()
            while (aliases.hasMoreElements()) {
                val alias = aliases.nextElement()
                val cert = ks.getCertificate(alias) as? X509Certificate ?: continue
                if (cert.encoded.contentEquals(localCert.encoded) ||
                    cert.subjectX500Principal == localCert.subjectX500Principal
                ) {
                    return true
                }
            }
            false
        } catch (_: Exception) {
            false
        }
    }

    fun getSslContextForHost(rawHost: String): SSLContext {
        val host = rawHost.trim().lowercase(Locale.US).trimEnd('.')
        synchronized(leafCacheLock) {
            leafSslContexts[host]?.let { return it }
        }
        val created = createLeafSslContext(host)
        synchronized(leafCacheLock) {
            leafSslContexts[host] = created
        }
        return created
    }

    private fun createLeafSslContext(host: String): SSLContext {
        val caCert = ensureInitialized()
        val caKey = caPrivateKey ?: throw IllegalStateException("CA key not initialized")

        val leafPair = sharedLeafKeyPair
        val now = System.currentTimeMillis()
        val notBefore = Date(now - 24L * 60 * 60 * 1000)
        val notAfter = Date(now + 365L * 24 * 60 * 60 * 1000)
        val issuer = X500Name(CA_SUBJECT)
        val subject = X500Name("CN=$host, O=Shomer Plus Local")
        val serial = BigInteger(128, random).abs()

        val builder = JcaX509v3CertificateBuilder(
            issuer,
            serial,
            notBefore,
            notAfter,
            subject,
            leafPair.public,
        )
        val extUtils = JcaX509ExtensionUtils()
        builder.addExtension(Extension.basicConstraints, true, BasicConstraints(false))
        builder.addExtension(Extension.keyUsage, true, KeyUsage(KeyUsage.digitalSignature or KeyUsage.keyEncipherment))
        builder.addExtension(Extension.extendedKeyUsage, false, ExtendedKeyUsage(KeyPurposeId.id_kp_serverAuth))
        builder.addExtension(Extension.subjectKeyIdentifier, false, extUtils.createSubjectKeyIdentifier(leafPair.public))
        builder.addExtension(Extension.authorityKeyIdentifier, false, extUtils.createAuthorityKeyIdentifier(caCert))
        builder.addExtension(
            Extension.subjectAlternativeName,
            false,
            GeneralNames(GeneralName(GeneralName.dNSName, host)),
        )

        val signer = JcaContentSignerBuilder("SHA256WithRSA").build(caKey)
        val leafCert = JcaX509CertificateConverter().getCertificate(builder.build(signer))

        val ks = KeyStore.getInstance("PKCS12")
        ks.load(null, STORE_PASS)
        ks.setKeyEntry(host, leafPair.private, STORE_PASS, arrayOf(leafCert, caCert))

        val kmf = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm())
        kmf.init(ks, STORE_PASS)
        val ctx = SSLContext.getInstance("TLS")
        ctx.init(kmf.keyManagers, null, random)
        return ctx
    }

    private fun generateRsaKeyPair(): KeyPair {
        val kpg = KeyPairGenerator.getInstance("RSA")
        kpg.initialize(2048, random)
        return kpg.generateKeyPair()
    }
}
