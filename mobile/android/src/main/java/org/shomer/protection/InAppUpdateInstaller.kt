package org.shomer.protection

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.content.FileProvider
import org.shomer.android.AppUpdateEvaluator
import java.io.File
import java.io.FileInputStream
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
    const val ACTION_INSTALL_SESSION_STATUS = "org.shomer.protection.ACTION_INSTALL_SESSION_STATUS"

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
        if (apkUrl.isBlank()) {
            throw IllegalStateException("Update APK URL is empty")
        }
        val updatesDir = File(context.cacheDir, "updates").apply { mkdirs() }
        val targetFile = File(updatesDir, "shomer-update.apk")
        val tmpFile = File(updatesDir, "shomer-update.apk.tmp")

        var currentUrl = apkUrl.trim()
        var redirects = 0
        var conn: HttpURLConnection? = null

        while (redirects < MAX_REDIRECTS) {
            val parsedUrl = URL(currentUrl)
            if (!parsedUrl.protocol.equals("https", ignoreCase = true)) {
                throw IllegalStateException("Refusing insecure non-HTTPS APK update URL")
            }
            conn = (parsedUrl.openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                instanceFollowRedirects = false
                useCaches = false
                setRequestProperty("Accept-Encoding", "identity")
                connectTimeout = 15_000
                readTimeout = 25_000
            }
            val code = conn.responseCode
            if (code in 300..399) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrBlank()) {
                    throw IllegalStateException("Redirect without Location header")
                }
                currentUrl = AppUpdateEvaluator.resolveRedirectUrl(currentUrl, location)
                redirects++
            } else {
                break
            }
        }

        if (redirects >= MAX_REDIRECTS) {
            conn?.disconnect()
            throw IllegalStateException("Too many redirects while downloading update APK")
        }

        val activeConn = conn ?: throw IllegalStateException("Failed to open connection")
        try {
            if (activeConn.responseCode !in 200..299) {
                throw IllegalStateException("Download failed with HTTP ${activeConn.responseCode}")
            }
            val totalBytes = activeConn.contentLengthLong
            if (totalBytes > 0 && updatesDir.usableSpace < totalBytes + (5L * 1024L * 1024L)) {
                throw IllegalStateException("Insufficient storage space to download update APK")
            }
            var downloaded = 0L
            var lastPercent = -1

            activeConn.inputStream.use { input ->
                FileOutputStream(tmpFile).use { output ->
                    val buffer = ByteArray(64 * 1024)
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
                        } else {
                            // Unknown Content-Length (chunked CDN): report smooth estimated % (assuming ~12MB APK)
                            val approxPct = ((downloaded * 100L) / (12L * 1024L * 1024L)).toInt().coerceIn(1, 95)
                            if (approxPct != lastPercent) {
                                lastPercent = approxPct
                                onProgressPercent(approxPct)
                            }
                        }
                    }
                    output.flush()
                }
            }
            if (totalBytes > 0 && downloaded != totalBytes) {
                throw IllegalStateException("Incomplete APK download ($downloaded of $totalBytes bytes)")
            }
        } catch (e: Exception) {
            tmpFile.delete()
            throw e
        } finally {
            activeConn.disconnect()
        }

        val actualSize = tmpFile.length()
        val header = ByteArray(4)
        val headerRead = try {
            FileInputStream(tmpFile).use { it.read(header) }
        } catch (_: Exception) {
            0
        }
        if (headerRead < 4 || !AppUpdateEvaluator.isValidApkHeader(header, actualSize)) {
            tmpFile.delete()
            throw IllegalStateException("Downloaded APK appears invalid or incomplete ($actualSize bytes)")
        }

        if (targetFile.exists()) targetFile.delete()
        if (!tmpFile.renameTo(targetFile)) {
            tmpFile.copyTo(targetFile, overwrite = true)
            tmpFile.delete()
        }
        return targetFile
    }

    /**
     * Stages the downloaded APK directly into Android's OS PackageInstaller.Session
     * (identical to F-Droid / Obtainium) so the OS never depends on our own FileProvider
     * staying alive during self-replacement — eliminates MIUI/Poco update hangs!
     */
    fun launchApkInstaller(context: Context, apkFile: File) {
        try {
            val pkgInstaller = context.packageManager.packageInstaller
            val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
                setAppPackageName(context.packageName)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
                }
            }
            val sessionId = pkgInstaller.createSession(params)
            val session = pkgInstaller.openSession(sessionId)
            try {
                FileInputStream(apkFile).use { input ->
                    session.openWrite("shomer_update.apk", 0, apkFile.length()).use { output ->
                        val buf = ByteArray(64 * 1024)
                        while (true) {
                            val read = input.read(buf)
                            if (read <= 0) break
                            output.write(buf, 0, read)
                        }
                        session.fsync(output)
                    }
                }
                // Deliver PackageInstaller callback directly to foreground MainActivity so Android 14/15
                // & Xiaomi HyperOS BAL restrictions NEVER silently block STATUS_PENDING_USER_ACTION!
                val callbackIntent = Intent(context, MainActivity::class.java).apply {
                    action = ACTION_INSTALL_SESSION_STATUS
                    addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
                } else {
                    PendingIntent.FLAG_UPDATE_CURRENT
                }
                val pendingIntent = PendingIntent.getActivity(context, sessionId, callbackIntent, flags)
                session.commit(pendingIntent.intentSender)
            } catch (e: Exception) {
                try {
                    session.abandon()
                } catch (_: Exception) {
                }
                throw e
            } finally {
                try {
                    session.close()
                } catch (_: Exception) {
                }
            }
        } catch (_: Exception) {
            // Safe fallback to FileProvider ACTION_VIEW if OEM restricts Session API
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
                if (isMandatory) "נדרש עדכון לאפליקציית שומר+"
                else "עדכון חדש זמין לשומר+"
            } else {
                if (isMandatory) "Shomer+ Update Required"
                else "Shomer+ Update Available"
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
