package org.shomer.protection

import android.annotation.SuppressLint
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.inputmethod.EditorInfo
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import org.shomer.android.DnsPacketProcessor
import org.shomer.android.HtmlDomSanitizer
import java.io.ByteArrayInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.nio.charset.StandardCharsets

/**
 * Built-in Shomer+ Clean Browser (ADR-0025).
 *
 * Performs true PRE-RENDER HTML & DOM sanitization inside `shouldInterceptRequest`:
 * - Deletes `data:image/*;base64`, `<img>`, `<video>`, `#tads`, `.pla-unit`, `"ממומן"` / `"Sponsored"`
 *   cards, and Google Images/Videos/Shopping/News/AI Mode tabs BEFORE Chromium parses a single DOM node.
 * - Zero flash, zero root, zero CA certificate install, zero external proxy required.
 */
class ShomerBrowserActivity : AppCompatActivity() {

    private lateinit var prefs: ShomerPrefs
    private lateinit var webView: WebView
    private lateinit var urlInput: EditText
    private lateinit var progressBar: ProgressBar

    private fun buildSanitizerConfig(): HtmlDomSanitizer.Config {
        val lvl = prefs.policyLevel.lowercase()
        val isStrictOrKosher = lvl == "kosher" || lvl == "strict"
        return HtmlDomSanitizer.Config(
            blockImages = prefs.blockGoogleImages || isStrictOrKosher,
            blockVideos = prefs.blockGoogleVideos || isStrictOrKosher,
            blockNews = prefs.blockGoogleNews || lvl == "kosher",
            blockAiMode = prefs.blockGoogleAiMode || isStrictOrKosher,
            blockShopping = prefs.blockGoogleShopping,
            blockAds = prefs.enforceSafeSearch || lvl != "custom",
            allowlistOnly = prefs.allowlistOnly,
            blockedDomains = DnsPacketProcessor.normalizeDomainSet(prefs.blockedDomains) + DnsPacketProcessor.GOOGLE_AD_AND_SHOPPING_DOMAINS,
            allowedDomains = DnsPacketProcessor.normalizeDomainSet(prefs.allowedDomains),
            criticalServerHost = try {
                Uri.parse(prefs.serverUrl).host?.lowercase() ?: "shomer-plus.onrender.com"
            } catch (_: Exception) {
                "shomer-plus.onrender.com"
            },
        )
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        supportActionBar?.hide()
        prefs = ShomerPrefs(this)
        val isHe = prefs.isHebrew
        val p = ShomerTheme.palette(this)
        val dir = if (isHe) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        val dp = { v: Int -> ShomerTheme.dp(this, v) }

        window.statusBarColor = p.bg
        window.navigationBarColor = p.bg

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutDirection = dir
            setBackgroundColor(p.bg)
            fitsSystemWindows = true
        }

        // Sleek Minimalist Top Bar (Back | URL/Search | Reload | Home)
        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutDirection = dir
            setBackgroundColor(p.card)
            setPadding(dp(10), dp(8), dp(10), dp(8))
        }

        val backBtn = TextView(this).apply {
            text = if (isHe) "→" else "←"
            textSize = 20f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(p.textPrimary)
            setPadding(dp(10), dp(6), dp(10), dp(6))
            setOnClickListener {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        }
        topBar.addView(backBtn)

        urlInput = EditText(this).apply {
            hint = if (isHe) "חיפוש נקי בגוגל או כתובת אתר..." else "Clean Google search or URL..."
            textSize = 14f
            setTextColor(p.textPrimary)
            setHintTextColor(p.textDim)
            setSingleLine(true)
            imeOptions = EditorInfo.IME_ACTION_GO
            setPadding(dp(12), dp(8), dp(12), dp(8))
            background = ShomerTheme.roundedRect(this@ShomerBrowserActivity, p.inputBg, p.border, 1, 14)
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginStart = dp(6)
                marginEnd = dp(6)
            }
            setOnEditorActionListener { _, actionId, _ ->
                if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_DONE) {
                    navigateToInput(text.toString())
                    true
                } else {
                    false
                }
            }
        }
        topBar.addView(urlInput)

        val reloadBtn = TextView(this).apply {
            text = "↻"
            textSize = 19f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(p.textMuted)
            setPadding(dp(10), dp(6), dp(10), dp(6))
            setOnClickListener { webView.reload() }
        }
        topBar.addView(reloadBtn)

        root.addView(topBar)

        progressBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(3))
        }
        root.addView(progressBar)

        val cfg = buildSanitizerConfig()
        webView = WebView(this).apply {
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.loadsImagesAutomatically = !cfg.blockImages
            settings.blockNetworkImage = cfg.blockImages
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            settings.safeBrowsingEnabled = true

            webChromeClient = object : WebChromeClient() {
                override fun onProgressChanged(view: WebView?, newProgress: Int) {
                    progressBar.progress = newProgress
                    progressBar.visibility = if (newProgress in 1..99) View.VISIBLE else View.GONE
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val target = request?.url?.toString() ?: return false
                    val liveCfg = buildSanitizerConfig()
                    val reason = HtmlDomSanitizer.getBlockReasonForUrl(target, liveCfg, isMainFrame = true)
                    if (reason != null) {
                        prefs.incrementBlockedCount()
                        view?.loadDataWithBaseURL(
                            "https://shomer.local/blocked",
                            HtmlDomSanitizer.renderBlockedPageHtml(reason, prefs.isHebrew),
                            "text/html",
                            "utf-8",
                            null,
                        )
                        return true
                    }
                    return false
                }

                override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                    val reqUrl = request?.url?.toString() ?: return null
                    val liveCfg = buildSanitizerConfig()
                    val isMain = request.isForMainFrame

                    // 1. Pre-Fetch Block (ZERO bytes leave the device!)
                    val reason = HtmlDomSanitizer.getBlockReasonForUrl(reqUrl, liveCfg, isMainFrame = isMain)
                    if (reason != null) {
                        prefs.incrementBlockedCount()
                        return if (isMain) {
                            val html = HtmlDomSanitizer.renderBlockedPageHtml(reason, prefs.isHebrew)
                            WebResourceResponse(
                                "text/html",
                                "utf-8",
                                403,
                                "Blocked",
                                mapOf("Cache-Control" to "no-store"),
                                ByteArrayInputStream(html.toByteArray(StandardCharsets.UTF_8)),
                            )
                        } else {
                            WebResourceResponse(
                                "text/plain",
                                "utf-8",
                                204,
                                "No Content",
                                mapOf("Cache-Control" to "no-store"),
                                ByteArrayInputStream(ByteArray(0)),
                            )
                        }
                    }

                    // 2. Pre-Render HTML DOM Sanitization (strip base64 images, Sponsored cards & blocked tabs BEFORE render!)
                    if (isMain && request.method.equals("GET", ignoreCase = true) &&
                        (reqUrl.startsWith("https://") || reqUrl.startsWith("http://")) &&
                        (liveCfg.blockImages || liveCfg.blockAds || liveCfg.blockVideos || liveCfg.blockAiMode)
                    ) {
                        return fetchAndSanitizeMainHtml(reqUrl, request.requestHeaders, liveCfg)
                    }

                    return super.shouldInterceptRequest(view, request)
                }

                override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                    super.onPageStarted(view, url, favicon)
                    if (!url.isNullOrBlank() && !url.startsWith("https://shomer.local")) {
                        urlInput.setText(url)
                    }
                    val js = HtmlDomSanitizer.buildDynamicDomCleanerJs(buildSanitizerConfig())
                    if (js.isNotEmpty()) {
                        view?.evaluateJavascript(js, null)
                    }
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    val js = HtmlDomSanitizer.buildDynamicDomCleanerJs(buildSanitizerConfig())
                    if (js.isNotEmpty()) {
                        view?.evaluateJavascript(js, null)
                    }
                }
            }
        }
        root.addView(webView)
        setContentView(root)

        val initialUrl = intent?.dataString?.takeIf { it.startsWith("http://") || it.startsWith("https://") }
            ?: if (isHe) "https://www.google.co.il/?safe=active" else "https://www.google.com/?safe=active"
        navigateToInput(initialUrl)
    }

    private fun fetchAndSanitizeMainHtml(
        urlStr: String,
        reqHeaders: Map<String, String>?,
        cfg: HtmlDomSanitizer.Config,
    ): WebResourceResponse? {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = true
                connectTimeout = 8_000
                readTimeout = 10_000
                setRequestProperty("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
                setRequestProperty("Accept-Encoding", "identity")
                val ua = reqHeaders?.get("User-Agent")
                if (!ua.isNullOrBlank()) setRequestProperty("User-Agent", ua)
            }
            val code = conn.responseCode
            val contentType = conn.contentType ?: ""
            if (code !in 200..299 || !contentType.lowercase().contains("text/html")) {
                return null
            }
            val rawHtml = conn.inputStream.bufferedReader(StandardCharsets.UTF_8).use { it.readText() }
            val cleanedHtml = HtmlDomSanitizer.sanitizeHtml(rawHtml, cfg)
            WebResourceResponse(
                "text/html",
                "utf-8",
                code,
                "OK",
                mapOf("Cache-Control" to "no-store"),
                ByteArrayInputStream(cleanedHtml.toByteArray(StandardCharsets.UTF_8)),
            )
        } catch (_: Exception) {
            // Safe fallback to native WebView loading + MutationObserver if direct fetch fails
            null
        } finally {
            try { conn?.disconnect() } catch (_: Exception) {}
        }
    }

    private fun navigateToInput(raw: String) {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return
        val url = when {
            trimmed.startsWith("http://") || trimmed.startsWith("https://") -> trimmed
            trimmed.contains(".") && !trimmed.contains(" ") -> "https://$trimmed"
            else -> {
                val q = URLEncoder.encode(trimmed, "UTF-8")
                if (prefs.isHebrew) "https://www.google.co.il/search?safe=active&q=$q"
                else "https://www.google.com/search?safe=active&q=$q"
            }
        }
        urlInput.setText(url)
        webView.loadUrl(url)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            @Suppress("DEPRECATION")
            super.onBackPressed()
        }
    }
}
