package org.shomer.protection

import android.content.Context
import android.content.Intent
import android.net.VpnService
import android.util.Log
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.shomer.android.AppUpdateEvaluator
import org.shomer.android.DeviceOwnerHardening
import org.shomer.android.ProgressiveSyncPolicy
import org.shomer.android.ShomerVpnService
import java.util.concurrent.TimeUnit

/**
 * Unattended 15-minute WorkManager job (ADR-0029):
 * Runs even when the user never opens the phone or when OEM battery managers pause background tasks.
 * 1. Fetches latest device policy from Shomer+ server & reloads Local VPN / App Guard immediately.
 * 2. Checks for progressive app updates and posts a system notification if a newer APK is available.
 */
class ProgressiveSyncWorker(
    appContext: Context,
    workerParams: WorkerParameters,
) : Worker(appContext, workerParams) {

    companion object {
        private const val TAG = "ProgressiveSyncWorker"
    }

    override fun doWork(): Result {
        val prefs = ShomerPrefs(applicationContext)
        if (!prefs.isPaired) return Result.success()

        return try {
            // 1. Fetch & persist latest policy from server
            val synced = ShomerApiClient.fetchPolicy(prefs.serverUrl, prefs.deviceToken)
            prefs.savePolicySync(synced)

            DeviceOwnerHardening.applyHardening(
                context = applicationContext,
                lockFactoryReset = prefs.lockMode != "unlocked",
            )
            DeviceOwnerHardening.applyAppPolicy(
                context = applicationContext,
                level = synced.policy.level,
                hideAppStore = synced.policy.hideAppStore,
                blockedAppPackages = synced.blockedAppPackages.toSet(),
                allowedAppPackages = synced.allowedAppPackages.toSet(),
            )
            DeviceOwnerHardening.applyChromeManagedPolicy(
                context = applicationContext,
                level = synced.policy.level,
                enforceSafeSearch = synced.policy.enforceSafeSearch,
                blockImages = synced.policy.blockGoogleImages,
                blockVideos = synced.blockGoogleVideos,
                blockShopping = synced.blockGoogleShopping,
                blockAiMode = synced.blockGoogleAiMode,
            )

            // 2. Reload (or revive) ShomerVpnService if user already granted VPN consent
            if (VpnService.prepare(applicationContext) == null) {
                try {
                    val isLive = ShomerVpnService.isVpnActive
                    val svcIntent = Intent(applicationContext, ShomerVpnService::class.java).apply {
                        this.action = if (isLive) ShomerVpnService.ACTION_RELOAD_POLICY else ShomerVpnService.ACTION_START
                    }
                    if (isLive) {
                        applicationContext.startService(svcIntent)
                    } else {
                        ContextCompat.startForegroundService(applicationContext, svcIntent)
                    }
                } catch (e: Exception) {
                    Log.w(TAG, "Could not notify ShomerVpnService: ${e.message}")
                    if (!ShomerVpnService.isVpnActive) {
                        ShomerVpnService.showProtectionStoppedAlert(applicationContext)
                    }
                }
            } else {
                ShomerVpnService.showProtectionStoppedAlert(applicationContext)
            }

            // 3. Progressive App Update Check (notify even if user never opens MainActivity)
            try {
                val manifest = ShomerApiClient.fetchAndroidUpdateManifest(prefs.serverUrl)
                if (manifest != null) {
                    val decision = AppUpdateEvaluator.evaluate(
                        currentVersionCode = BuildConfig.VERSION_CODE,
                        isEnterpriseFlavor = BuildConfig.HAS_CHANNEL_GUARD,
                        manifest = manifest,
                    )
                    InAppUpdateInstaller.notifyUpdateAvailableIfNew(
                        context = applicationContext,
                        prefs = prefs,
                        decision = decision,
                        isHe = prefs.isHebrew,
                    )
                }
            } catch (e: Exception) {
                Log.w(TAG, "Progressive update check skipped: ${e.message}")
            }

            Log.i(TAG, "15-min progressive sync complete (v${synced.policyVersion}, level=${synced.policy.level})")
            Result.success()
        } catch (e: Exception) {
            Log.w(TAG, "15-min progressive sync failed, will retry: ${e.message}")
            Result.retry()
        }
    }
}

object ProgressiveSyncScheduler {
    private const val UNIQUE_WORK_NAME = "shomer_progressive_15m_sync"

    fun schedule(context: Context) {
        try {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val request = PeriodicWorkRequestBuilder<ProgressiveSyncWorker>(
                ProgressiveSyncPolicy.PERIODIC_SYNC_INTERVAL_MINUTES,
                TimeUnit.MINUTES,
            )
                .setConstraints(constraints)
                .build()

            WorkManager.getInstance(context.applicationContext).enqueueUniquePeriodicWork(
                UNIQUE_WORK_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                request,
            )
        } catch (_: Exception) {
        }
    }

    fun cancel(context: Context) {
        try {
            WorkManager.getInstance(context.applicationContext).cancelUniqueWork(UNIQUE_WORK_NAME)
        } catch (_: Exception) {
        }
    }
}
