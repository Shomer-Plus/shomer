package org.shomer.android

import java.io.BufferedReader
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.Proxy
import java.net.URL
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.Arrays
import java.util.Locale
import java.util.concurrent.atomic.AtomicReference
import java.util.zip.GZIPInputStream

/**
 * Offline Nightly Blocklist Sync Manager for Android (ADR-0032 Phase 1, Issue #170).
 *
 * Fetches `manifest.json` + gzipped HaGeZi/OISD domain packs from the dedicated
 * `blocklists-latest` GitHub Release, verifies SHA-256 checksums before touching disk or RAM,
 * caches verified packs locally for instant offline boot, and atomically swaps the in-memory
 * domain set via [AtomicReference] for < 0.1ms lock-free O(labels) lookup.
 *
 * Pure Kotlin / JVM (zero Android framework imports) for 100% deterministic JVM unit testing.
 */
class BlocklistSyncManager(
    private val cacheDir: File,
    private val releaseBaseUrl: String = DEFAULT_RELEASE_BASE_URL,
    private val fetcher: PackFetcher = HttpPackFetcher(),
) {
    companion object {
        const val DEFAULT_RELEASE_BASE_URL =
            "https://github.com/Shomer-Plus/shomer/releases/download/blocklists-latest"
        const val MANIFEST_FILE_NAME = "manifest.json"
        const val DEFAULT_SYNC_INTERVAL_MS = 6L * 60L * 60L * 1000L // 6 hours
        private const val MAX_PACK_BYTES = 25 * 1024 * 1024 // 25 MB safety cap
        private const val MAX_MANIFEST_BYTES = 512 * 1024 // 512 KB safety cap
        private const val MAX_REDIRECTS = 5

        val VALID_CATEGORIES: Set<String> = setOf(
            "nsfw",
            "gambling",
            "malware_tif",
            "bypass_doh_vpn",
            "ads_oisd",
            "native_telemetry",
            "nrd_crypto",
        )

        val DEFAULT_CATEGORIES: Set<String> = VALID_CATEGORIES

        /**
         * Critical safety allowlist — must NEVER be inserted into any compiled blocklist set
         * even if an upstream feed suffers a temporary poisoning event.
         */
        val SAFETY_MUST_ALLOW: Set<String> = setOf(
            "dirshu.co.il",
            "gov.il",
            "google.com",
            "google.co.il",
            "whatsapp.net",
            "shomer-plus.onrender.com",
        )

        private val HEX_64_REGEX = Regex("^[a-f0-9]{64}$")
        private val SAFE_FILENAME_REGEX = Regex("^[a-zA-Z0-9._-]+$")
        private val DOMAIN_REGEX =
            Regex("^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$")

        fun categoriesForPolicyLevel(level: String, blockAds: Boolean = true): Set<String> {
            val base = when (level.trim().lowercase(Locale.US)) {
                "custom" -> mutableSetOf("malware_tif", "bypass_doh_vpn")
                else -> mutableSetOf("nsfw", "gambling", "malware_tif", "bypass_doh_vpn")
            }
            if (blockAds) base.add("ads_oisd")
            return base
        }

        fun sha256Hex(bytes: ByteArray): String {
            val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
            val sb = StringBuilder(64)
            for (b in digest) {
                val v = b.toInt() and 0xFF
                sb.append(HEX_CHARS[v ushr 4])
                sb.append(HEX_CHARS[v and 0x0F])
            }
            return sb.toString()
        }

        fun verifySha256(bytes: ByteArray, expectedHex: String): Boolean {
            val normalizedExpected = expectedHex.trim().lowercase(Locale.US)
            if (!HEX_64_REGEX.matches(normalizedExpected)) return false
            val actual = sha256Hex(bytes)
            return MessageDigest.isEqual(
                actual.toByteArray(StandardCharsets.US_ASCII),
                normalizedExpected.toByteArray(StandardCharsets.US_ASCII),
            )
        }

        fun parseManifestJson(json: String): BlocklistManifest? {
            val root = MinimalJsonParser.parseObject(json) ?: return null
            val schemaVersion = (root["schemaVersion"] as? Number)?.toInt() ?: return null
            if (schemaVersion != 1) return null
            val generatedAt = (root["generatedAt"] as? String)?.trim()?.takeIf { it.isNotEmpty() } ?: return null
            val totalDomains = (root["totalDomains"] as? Number)?.toInt() ?: return null
            if (totalDomains < 0) return null
            val rawPacks = root["packs"] as? List<*> ?: return null

            val packs = ArrayList<BlocklistPackEntry>(rawPacks.size)
            for (item in rawPacks) {
                val obj = item as? Map<*, *> ?: return null
                val category = (obj["category"] as? String)?.trim() ?: return null
                // Forward-compatible: gracefully skip unknown future pack categories instead of rejecting manifest
                if (category !in VALID_CATEGORIES) continue
                val fileName = (obj["fileName"] as? String)?.trim() ?: return null
                if (!SAFE_FILENAME_REGEX.matches(fileName) || fileName.contains("..")) return null
                val domainCount = (obj["domainCount"] as? Number)?.toInt() ?: return null
                val gzipBytes = (obj["gzipBytes"] as? Number)?.toInt() ?: return null
                if (domainCount < 0 || gzipBytes < 0) return null
                val sha256 = (obj["sha256"] as? String)?.trim()?.lowercase(Locale.US) ?: return null
                if (!HEX_64_REGEX.matches(sha256)) return null
                val sourceName = (obj["sourceName"] as? String)?.trim() ?: return null
                val sourceUrl = (obj["sourceUrl"] as? String)?.trim() ?: return null

                packs.add(
                    BlocklistPackEntry(
                        category = category,
                        fileName = fileName,
                        domainCount = domainCount,
                        gzipBytes = gzipBytes,
                        sha256 = sha256,
                        sourceName = sourceName,
                        sourceUrl = sourceUrl,
                    ),
                )
            }

            return BlocklistManifest(
                schemaVersion = schemaVersion,
                generatedAt = generatedAt,
                totalDomains = totalDomains,
                packs = packs,
            )
        }

        fun decompressGzipDomains(gzipBytes: ByteArray): Set<String> {
            val out = HashSet<String>()
            GZIPInputStream(ByteArrayInputStream(gzipBytes)).use { gzis ->
                BufferedReader(InputStreamReader(gzis, StandardCharsets.UTF_8)).use { reader ->
                    var line = reader.readLine()
                    while (line != null) {
                        val normalized = normalizeDomainLine(line)
                        if (normalized != null &&
                            normalized !in SAFETY_MUST_ALLOW &&
                            normalized.removePrefix("www.") !in SAFETY_MUST_ALLOW
                        ) {
                            out.add(normalized)
                        }
                        line = reader.readLine()
                    }
                }
            }
            return out
        }

        internal fun normalizeDomainLine(rawLine: String): String? {
            var line = rawLine.trim()
            if (line.isEmpty() || line.startsWith("#") || line.startsWith("!")) return null
            val hashIdx = line.indexOf('#')
            if (hashIdx != -1) line = line.substring(0, hashIdx).trim()
            if (line.startsWith("*.")) line = line.substring(2)
            line = line.lowercase(Locale.US).trimEnd('.')
            if (line.isEmpty() || !DOMAIN_REGEX.matches(line)) return null
            return line
        }

        private val HEX_CHARS = "0123456789abcdef".toCharArray()
    }

    fun interface PackFetcher {
        /**
         * Fetches raw bytes from [url], or returns null on network / HTTP failure.
         */
        fun fetchBytes(url: String): ByteArray?
    }

    class HttpPackFetcher(
        private val connectTimeoutMs: Int = 8_000,
        private val readTimeoutMs: Int = 20_000,
    ) : PackFetcher {
        override fun fetchBytes(url: String): ByteArray? {
            val maxBytes = if (url.endsWith(MANIFEST_FILE_NAME)) MAX_MANIFEST_BYTES else MAX_PACK_BYTES
            var currentUrl = url
            for (hop in 0..MAX_REDIRECTS) {
                var conn: HttpURLConnection? = null
                try {
                    val parsedUrl = URL(currentUrl)
                    if (!parsedUrl.protocol.equals("https", ignoreCase = true)) {
                        return null
                    }
                    // Always bypass local proxy so VPN/proxy mode never loops back into itself
                    conn = (parsedUrl.openConnection(Proxy.NO_PROXY) as HttpURLConnection).apply {
                        requestMethod = "GET"
                        instanceFollowRedirects = false
                        connectTimeout = connectTimeoutMs
                        readTimeout = readTimeoutMs
                        useCaches = false
                        setRequestProperty(
                            "User-Agent",
                            "ShomerPlus-Android-BlocklistSync/1.0 (+https://github.com/Shomer-Plus/shomer)",
                        )
                    }
                    val code = conn.responseCode
                    if (code in 301..303 || code == 307 || code == 308) {
                        val location = conn.getHeaderField("Location") ?: return null
                        currentUrl = URL(URL(currentUrl), location).toString()
                        continue
                    }
                    if (code != 200) return null

                    return conn.inputStream.use { input ->
                        val baos = ByteArrayOutputStream()
                        val buf = ByteArray(16_384)
                        var total = 0
                        while (true) {
                            val n = input.read(buf)
                            if (n <= 0) break
                            total += n
                            if (total > maxBytes) return null
                            baos.write(buf, 0, n)
                        }
                        baos.toByteArray()
                    }
                } catch (_: Exception) {
                    return null
                } finally {
                    try { conn?.disconnect() } catch (_: Exception) {}
                }
            }
            return null
        }
    }

    data class BlocklistPackEntry(
        val category: String,
        val fileName: String,
        val domainCount: Int,
        val gzipBytes: Int,
        val sha256: String,
        val sourceName: String,
        val sourceUrl: String,
    )

    data class BlocklistManifest(
        val schemaVersion: Int,
        val generatedAt: String,
        val totalDomains: Int,
        val packs: List<BlocklistPackEntry>,
    )

    data class SyncResult(
        val success: Boolean,
        val loadedDomains: Int,
        val loadedPacks: Int,
        val cacheHits: Int,
        val manifestGeneratedAt: String? = null,
        val error: String? = null,
    )

    /**
     * Ultra-compact, zero-GC sorted 64-bit FNV-1a domain hash set.
     * 1.26M domains occupy ~10.1 MB of primitive LongArray (vs ~420 MB peak HashSet<String> heap),
     * preventing OutOfMemoryError crashes on 3-4 GB RAM Android phones while providing < 1us O(log n) lookups.
     */
    internal class CompactDomainHashSet(private val sortedHashes: LongArray) {
        val size: Int get() = sortedHashes.size
        fun isEmpty(): Boolean = sortedHashes.isEmpty()
        fun containsExact(domain: String): Boolean {
            if (sortedHashes.isEmpty()) return false
            val h = fnv1a64(domain)
            return Arrays.binarySearch(sortedHashes, h) >= 0
        }

        companion object {
            val EMPTY = CompactDomainHashSet(LongArray(0))

            fun fnv1a64(s: String): Long {
                var h = -3750763034362895579L // 0xcbf29ce484222325
                for (i in 0 until s.length) {
                    h = h xor (s[i].code.toLong() and 0xFFL)
                    h *= 1099511628211L // 0x100000001b3
                }
                return h
            }
        }
    }

    private class PrimitiveLongHashBuilder(initialCapacity: Int = 1024) {
        private var buf = LongArray(initialCapacity.coerceAtLeast(16))
        private var count = 0

        fun add(hash: Long) {
            if (count >= buf.size) {
                buf = buf.copyOf(buf.size + (buf.size ushr 1).coerceAtLeast(1024))
            }
            buf[count++] = hash
        }

        fun buildDeduplicated(): CompactDomainHashSet {
            if (count == 0) return CompactDomainHashSet.EMPTY
            val slice = buf.copyOf(count)
            Arrays.sort(slice)
            var unique = 1
            for (i in 1 until slice.size) {
                if (slice[i] != slice[i - 1]) {
                    slice[unique++] = slice[i]
                }
            }
            return CompactDomainHashSet(if (unique == slice.size) slice else slice.copyOf(unique))
        }
    }

    private val domainSetRef = AtomicReference<CompactDomainHashSet>(CompactDomainHashSet.EMPTY)

    @Volatile
    var lastSyncedManifest: BlocklistManifest? = null
        private set

    @Volatile
    var lastSyncedAtMs: Long = 0L
        private set

    fun domainCount(): Int = domainSetRef.get().size

    fun shouldSync(
        nowMs: Long = System.currentTimeMillis(),
        intervalMs: Long = DEFAULT_SYNC_INTERVAL_MS,
    ): Boolean {
        val last = lastSyncedAtMs
        if (last <= 0L) return true
        if (nowMs < last) return true
        return (nowMs - last) >= intervalMs
    }

    /**
     * Lock-free O(labels * log N) lookup against the currently loaded atomic primitive hash snapshot (< 0.1ms).
     * Respects explicit [normalizedAllowed] overrides and [criticalServerHost] exemption.
     */
    fun shouldBlockDomain(
        rawDomain: String,
        normalizedAllowed: Set<String> = emptySet(),
        criticalServerHost: String = "shomer-plus.onrender.com",
    ): Boolean {
        val snapshot = domainSetRef.get()
        if (snapshot.isEmpty()) return false
        val domain = rawDomain.trim().trimEnd('.').lowercase(Locale.US)
        if (domain.isEmpty()) return false
        if (domain == criticalServerHost || domain.endsWith(".$criticalServerHost")) return false
        if (domain in SAFETY_MUST_ALLOW || domain.removePrefix("www.") in SAFETY_MUST_ALLOW) return false

        // Explicit parent allowlist ALWAYS wins over community blocklists
        if (normalizedAllowed.isNotEmpty()) {
            var cand = domain
            while (true) {
                if (cand in normalizedAllowed) return false
                val dot = cand.indexOf('.')
                if (dot == -1) break
                cand = cand.substring(dot + 1)
            }
        }

        // Suffix walk against compact sorted hash table
        var candidate = domain
        while (true) {
            if (snapshot.containsExact(candidate)) return true
            val dot = candidate.indexOf('.')
            if (dot == -1) break
            candidate = candidate.substring(dot + 1)
        }
        return false
    }

    private fun streamGzipHashesInto(input: InputStream, builder: PrimitiveLongHashBuilder) {
        GZIPInputStream(input).use { gzis ->
            BufferedReader(InputStreamReader(gzis, StandardCharsets.UTF_8)).use { reader ->
                var line = reader.readLine()
                while (line != null) {
                    val normalized = normalizeDomainLine(line)
                    if (normalized != null &&
                        normalized !in SAFETY_MUST_ALLOW &&
                        normalized.removePrefix("www.") !in SAFETY_MUST_ALLOW
                    ) {
                        builder.add(CompactDomainHashSet.fnv1a64(normalized))
                    }
                    line = reader.readLine()
                }
            }
        }
    }

    private fun contentAddressedFile(pack: BlocklistPackEntry): File =
        File(cacheDir, "${pack.fileName}.${pack.sha256.take(12)}")

    /**
     * Loads previously verified packs from [cacheDir] on offline boot.
     * Re-verifies every pack's SHA-256 against the cached `manifest.json` before swapping into RAM.
     */
    fun loadFromDiskCache(enabledCategories: Set<String> = DEFAULT_CATEGORIES): Int {
        val manifestFile = File(cacheDir, MANIFEST_FILE_NAME)
        if (!manifestFile.isFile) return 0
        val manifest = try {
            parseManifestJson(manifestFile.readText(StandardCharsets.UTF_8))
        } catch (_: Exception) {
            null
        } ?: return 0

        val selected = manifest.packs.filter { it.category in enabledCategories }
        val builder = PrimitiveLongHashBuilder(minOf(manifest.totalDomains.coerceAtLeast(16), 1_500_000))
        for (pack in selected) {
            val packFile = contentAddressedFile(pack).takeIf { it.isFile } ?: File(cacheDir, pack.fileName)
            if (!packFile.isFile) continue
            val bytes = try {
                packFile.readBytes()
            } catch (_: Exception) {
                continue
            }
            if (!verifySha256(bytes, pack.sha256)) continue
            try {
                streamGzipHashesInto(ByteArrayInputStream(bytes), builder)
            } catch (_: Exception) {
                continue
            }
        }

        val compact = builder.buildDeduplicated()
        if (!compact.isEmpty()) {
            domainSetRef.set(compact)
            lastSyncedManifest = manifest
        }
        return compact.size
    }

    /**
     * Fetches `manifest.json` + required gzipped packs from [releaseBaseUrl], verifies every SHA-256
     * checksum, persists verified packs to [cacheDir] under content-addressed filenames, commits
     * `manifest.json` LAST, and atomically swaps the compact primitive hash snapshot.
     *
     * On any fetch, parse, decompression, or SHA-256 mismatch error, both the existing in-memory
     * domain set and the existing on-disk `manifest.json` remain untouched (fail-safe).
     */
    fun syncNow(
        enabledCategories: Set<String> = DEFAULT_CATEGORIES,
        nowMs: Long = System.currentTimeMillis(),
    ): SyncResult {
        val base = releaseBaseUrl.trimEnd('/')
        val manifestBytes = fetcher.fetchBytes("$base/$MANIFEST_FILE_NAME")
            ?: return SyncResult(
                success = false,
                loadedDomains = domainCount(),
                loadedPacks = 0,
                cacheHits = 0,
                error = "manifest_fetch_failed",
            )

        val manifestJson = String(manifestBytes, StandardCharsets.UTF_8)
        val manifest = parseManifestJson(manifestJson)
            ?: return SyncResult(
                success = false,
                loadedDomains = domainCount(),
                loadedPacks = 0,
                cacheHits = 0,
                error = "manifest_invalid",
            )

        if (!cacheDir.exists()) {
            cacheDir.mkdirs()
        }

        val selectedPacks = manifest.packs.filter { it.category in enabledCategories }
        val builder = PrimitiveLongHashBuilder(minOf(manifest.totalDomains.coerceAtLeast(16), 1_500_000))
        var cacheHits = 0
        var loadedPacks = 0
        val activePackFileNames = HashSet<String>()

        for (pack in selectedPacks) {
            val hashedFile = contentAddressedFile(pack)
            val legacyFile = File(cacheDir, pack.fileName)
            activePackFileNames.add(hashedFile.name)
            var packBytes: ByteArray? = null

            val candidateFile = when {
                hashedFile.isFile -> hashedFile
                legacyFile.isFile -> legacyFile
                else -> null
            }
            if (candidateFile != null) {
                val existing = try {
                    candidateFile.readBytes()
                } catch (_: Exception) {
                    null
                }
                if (existing != null && verifySha256(existing, pack.sha256)) {
                    // Migrate legacy filename to content-addressed filename before stale-file cleanup
                    if (candidateFile == legacyFile && !hashedFile.isFile) {
                        if (!legacyFile.renameTo(hashedFile)) {
                            writeFileAtomically(hashedFile, existing)
                        }
                    }
                    packBytes = existing
                    cacheHits++
                }
            }

            if (packBytes == null) {
                val downloaded = fetcher.fetchBytes("$base/${pack.fileName}")
                    ?: return SyncResult(
                        success = false,
                        loadedDomains = domainCount(),
                        loadedPacks = loadedPacks,
                        cacheHits = cacheHits,
                        error = "pack_fetch_failed:${pack.fileName}",
                    )
                if (!verifySha256(downloaded, pack.sha256)) {
                    return SyncResult(
                        success = false,
                        loadedDomains = domainCount(),
                        loadedPacks = loadedPacks,
                        cacheHits = cacheHits,
                        error = "sha256_mismatch:${pack.fileName}",
                    )
                }
                writeFileAtomically(hashedFile, downloaded)
                packBytes = downloaded
            }

            try {
                streamGzipHashesInto(ByteArrayInputStream(packBytes), builder)
            } catch (_: Exception) {
                return SyncResult(
                    success = false,
                    loadedDomains = domainCount(),
                    loadedPacks = loadedPacks,
                    cacheHits = cacheHits,
                    error = "gzip_decode_failed:${pack.fileName}",
                )
            }
            loadedPacks++
        }

        val compact = builder.buildDeduplicated()
        // Commit manifest.json LAST so partial failures never invalidate previous offline packs
        writeFileAtomically(File(cacheDir, MANIFEST_FILE_NAME), manifestBytes)

        // Clean up unreferenced stale pack files
        try {
            cacheDir.listFiles()?.forEach { file ->
                if (file.isFile &&
                    file.name != MANIFEST_FILE_NAME &&
                    !file.name.endsWith(".tmp") &&
                    file.name !in activePackFileNames
                ) {
                    file.delete()
                }
            }
        } catch (_: Exception) {
        }

        // Single atomic reference swap — readers never observe partial state
        domainSetRef.set(compact)
        lastSyncedManifest = manifest
        lastSyncedAtMs = nowMs

        return SyncResult(
            success = true,
            loadedDomains = compact.size,
            loadedPacks = loadedPacks,
            cacheHits = cacheHits,
            manifestGeneratedAt = manifest.generatedAt,
        )
    }

    private fun writeFileAtomically(target: File, data: ByteArray) {
        val parent = target.parentFile
        if (parent != null && !parent.exists()) parent.mkdirs()
        val tmp = File(parent, "${target.name}.tmp")
        FileOutputStream(tmp).use { fos ->
            fos.write(data)
            fos.flush()
            try {
                fos.fd.sync()
            } catch (_: Exception) {
            }
        }
        if (!tmp.renameTo(target)) {
            FileOutputStream(target).use { fos ->
                fos.write(data)
                fos.flush()
            }
            tmp.delete()
        }
    }
}

/**
 * Minimal, zero-dependency RFC 8259 JSON parser so [BlocklistSyncManager] runs identically
 * on Android and pure JVM unit tests without `org.json` Android stub exceptions.
 */
internal class MinimalJsonParser(private val src: String) {
    private var pos = 0

    companion object {
        fun parseObject(json: String): Map<String, Any?>? {
            return try {
                val parser = MinimalJsonParser(json)
                val value = parser.parseValue()
                parser.skipWhitespace()
                if (parser.pos != json.length) return null
                @Suppress("UNCHECKED_CAST")
                value as? Map<String, Any?>
            } catch (_: Exception) {
                null
            }
        }
    }

    private fun skipWhitespace() {
        while (pos < src.length && src[pos].isWhitespace()) pos++
    }

    private fun parseValue(): Any? {
        skipWhitespace()
        if (pos >= src.length) throw IllegalArgumentException("Unexpected EOF")
        return when (src[pos]) {
            '{' -> parseObjectInternal()
            '[' -> parseArrayInternal()
            '"' -> parseString()
            't' -> { expectLiteral("true"); true }
            'f' -> { expectLiteral("false"); false }
            'n' -> { expectLiteral("null"); null }
            '-', in '0'..'9' -> parseNumber()
            else -> throw IllegalArgumentException("Unexpected char at $pos")
        }
    }

    private fun parseObjectInternal(): Map<String, Any?> {
        pos++ // '{'
        val map = LinkedHashMap<String, Any?>()
        skipWhitespace()
        if (pos < src.length && src[pos] == '}') {
            pos++
            return map
        }
        while (true) {
            skipWhitespace()
            if (pos >= src.length || src[pos] != '"') throw IllegalArgumentException("Expected key string")
            val key = parseString()
            skipWhitespace()
            if (pos >= src.length || src[pos] != ':') throw IllegalArgumentException("Expected ':'")
            pos++
            map[key] = parseValue()
            skipWhitespace()
            if (pos >= src.length) throw IllegalArgumentException("Unterminated object")
            when (src[pos]) {
                ',' -> pos++
                '}' -> { pos++; return map }
                else -> throw IllegalArgumentException("Expected ',' or '}'")
            }
        }
    }

    private fun parseArrayInternal(): List<Any?> {
        pos++ // '['
        val list = ArrayList<Any?>()
        skipWhitespace()
        if (pos < src.length && src[pos] == ']') {
            pos++
            return list
        }
        while (true) {
            list.add(parseValue())
            skipWhitespace()
            if (pos >= src.length) throw IllegalArgumentException("Unterminated array")
            when (src[pos]) {
                ',' -> pos++
                ']' -> { pos++; return list }
                else -> throw IllegalArgumentException("Expected ',' or ']'")
            }
        }
    }

    private fun parseString(): String {
        pos++ // '"'
        val sb = StringBuilder()
        while (pos < src.length) {
            val c = src[pos++]
            when (c) {
                '"' -> return sb.toString()
                '\\' -> {
                    if (pos >= src.length) throw IllegalArgumentException("Unterminated escape")
                    when (val esc = src[pos++]) {
                        '"', '\\', '/' -> sb.append(esc)
                        'b' -> sb.append('\b')
                        'f' -> sb.append('\u000C')
                        'n' -> sb.append('\n')
                        'r' -> sb.append('\r')
                        't' -> sb.append('\t')
                        'u' -> {
                            if (pos + 4 > src.length) throw IllegalArgumentException("Short unicode escape")
                            val code = src.substring(pos, pos + 4).toInt(16)
                            sb.append(code.toChar())
                            pos += 4
                        }
                        else -> throw IllegalArgumentException("Invalid escape \\$esc")
                    }
                }
                else -> sb.append(c)
            }
        }
        throw IllegalArgumentException("Unterminated string")
    }

    private fun parseNumber(): Number {
        val start = pos
        if (src[pos] == '-') pos++
        while (pos < src.length && src[pos] in '0'..'9') pos++
        var isFloat = false
        if (pos < src.length && src[pos] == '.') {
            isFloat = true
            pos++
            while (pos < src.length && src[pos] in '0'..'9') pos++
        }
        if (pos < src.length && (src[pos] == 'e' || src[pos] == 'E')) {
            isFloat = true
            pos++
            if (pos < src.length && (src[pos] == '+' || src[pos] == '-')) pos++
            while (pos < src.length && src[pos] in '0'..'9') pos++
        }
        val raw = src.substring(start, pos)
        return if (isFloat) raw.toDouble() else raw.toLong()
    }

    private fun expectLiteral(lit: String) {
        if (!src.startsWith(lit, pos)) throw IllegalArgumentException("Expected $lit")
        pos += lit.length
    }
}
