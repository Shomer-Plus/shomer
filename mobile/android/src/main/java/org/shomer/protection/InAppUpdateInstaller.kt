package org.shomer.protection

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.content.FileProvider
import org.shomer.android.AppUpdateEvaluator
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * Handles seamless in-place APK download, Android FileProvider installation intent,
 * and once-per-version update notifications (ADR-0019).
 */
object InAppUpdateInstaller {

    private const val UPDATE_CHANNEL_ID = "shomer_updates_channel"
    private const val UPDATE_NOTIF_ID = 4091
    private const val MAX_REDIRECTS = 5

    fun canInstallPackages(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.packageManager.canRequestPackageInstalls()
        } else {
            true
        }
    }

    fun openInstallUnknownAppsSettings(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}"),
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        }
    }

    /**
     * Downloads the signed APK into `cacheDir/updates/shomer-update.apk`, following HTTPS redirects.
     */
    fun downloadApk(
        context: Context,
        apkUrl: String,
        onProgressPercent: (Int) -> Unit,
    ): File {
        val updatesDir = File(context.cacheDir, "updates").apply { mkdirs() }
        val targetFile = File(updatesDir, "shomer-update.apk")
        val tmpFile = File(updatesDir, "shomer-update.apk.tmp")

        var currentUrl = apkUrl
        var redirects = 0
        var conn: HttpURLConnection? = null

        while (redirects < MAX_REDIRECTS) {
            conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                instanceFollowRedirects = false
                connectTimeout = 15_000
                readTimeout = 30_000
            }
            val code = conn.responseCode
            if (code in 300..399) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrBlank()) {
                    throw IllegalStateException("Redirect without Location header")
                }
                currentUrl = location
                redirects++
            } else {
                break
            }
        }

        val activeConn = conn ?: throw IllegalStateException("Failed to open connection")
        try {
            if (activeConn.responseCode !in 200..299) {
                throw IllegalStateException("Download failed with HTTP ${activeConn.responseCode}")
            }
            val totalBytes = activeConn.contentLengthLong
            var downloaded = 0L
            var lastPercent = -1

            activeConn.inputStream.use { input ->
                FileOutputStream(tmpFile).use { output ->
                    val buffer = ByteArray(16 * 1024)
                    while (true) {
                        val read = input.read(buffer)
                        if (read <= 0) break
                        output.write(buffer, 0, read)
                        downloaded += read
                        if (totalBytes > 0) {
                            val pct = ((downloaded * 100L) / totalBytes).toInt().coerceIn(0, 100)
                            if (pct != lastPercent) {
                                lastPercent = pct
                                onProgressPercent(pct)
                            }
                        }
                    }
                    output.flush()
                }
            }
        } finally {
            activeConn.disconnect()
        }

        if (tmpFile.length() < 100_000L) {
            tmpFile.delete()
            throw IllegalStateException("Downloaded APK appears incomplete (${tmpFile.length()} bytes)")
        }

        if (targetFile.exists()) targetFile.delete()
        if (!tmpFile.renameTo(targetFile)) {
            tmpFile.copyTo(targetFile, overwrite = true)
            tmpFile.delete()
        }
        return targetFile
    }

    /**
     * Launches Android's native in-place "Update" dialog for the downloaded signed APK.
     */
    fun launchApkInstaller(context: Context, apkFile: File) {
        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            apkFile,
        )
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(intent)
    }

    /**
     * Posts a single, non-spammy notification once per new `latestVersionCode`.
     */
    fun notifyUpdateAvailableIfNew(
        context: Context,
        prefs: ShomerPrefs,
        decision: AppUpdateEvaluator.Decision,
        isHe: Boolean,
    ) {
        if (decision.status == AppUpdateEvaluator.Status.UP_TO_DATE) return
        if (prefs.lastNotifiedVersionCode >= decision.latestVersionCode) return

        try {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                ?: return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val ch = NotificationChannel(
                    UPDATE_CHANNEL_ID,
                    if (isHe) "עדכוני שומר+" else "Shomer+ Updates",
                    NotificationManager.IMPORTANCE_DEFAULT,
                )
                nm.createNotificationChannel(ch)
            }

            val openIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pi = PendingIntent.getActivity(
                context,
                UPDATE_NOTIF_ID,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )

            val isMandatory = decision.status == AppUpdateEvaluator.Status.MANDATORY_UPDATE
            val title = if (isHe) {
                if (isMandatory) "נדרש עדכון חובה ל-Shomer+ v${decision.latestVersionName}"
                else "עדכון חדש ל-Shomer+ v${decision.latestVersionName}"
            } else {
                if (isMandatory) "Required Shomer+ Update v${decision.latestVersionName}"
                else "Shomer+ Update Available v${decision.latestVersionName}"
            }
            val body = if (isHe) {
                decision.releaseNotesHe.ifBlank { "לחץ לפתיחת שומר+ ועדכון בלחיצה אחת." }
            } else {
                decision.releaseNotesEn.ifBlank { "Tap to open Shomer+ and update in place." }
            }

            val notif = NotificationCompat.Builder(context, UPDATE_CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setAutoCancel(true)
                .setContentIntent(pi)
                .build()

            nm.notify(UPDATE_NOTIF_ID, notif)
            prefs.lastNotifiedVersionCode = decision.latestVersionCode
        } catch (_: Exception) {
            // Gracefully ignore if POST_NOTIFICATIONS permission was not granted
        }
    }
}
