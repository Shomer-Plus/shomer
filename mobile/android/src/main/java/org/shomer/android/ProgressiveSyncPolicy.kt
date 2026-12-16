package org.shomer.android

/**
 * Pure domain rules for Shomer+'s 15-minute progressive background sync & auto-update cadence.
 * Kept 100% Android-framework-free so every edge case is unit-tested on the JVM.
 */
object ProgressiveSyncPolicy {
    /** Android WorkManager minimum periodic interval: 15 minutes. */
    const val PERIODIC_SYNC_INTERVAL_MINUTES: Long = 15L

    /** Progressive app-update check cadence inside background services: 15 minutes. */
    const val UPDATE_CHECK_INTERVAL_MS: Long = 15L * 60L * 1000L

    /**
     * Returns true when enough time has elapsed since the previous update check
     * (or on first run / clock rollback).
     */
    fun shouldRunUpdateCheck(lastCheckedMs: Long, nowMs: Long): Boolean {
        if (lastCheckedMs <= 0L) return true
        if (nowMs < lastCheckedMs) return true
        return (nowMs - lastCheckedMs) >= UPDATE_CHECK_INTERVAL_MS
    }

    /**
     * Detects whether a server sync payload changed anything compared to the last applied state,
     * even if `policyVersion` was not incremented (e.g., manual toggle or app package list edit).
     */
    fun hasPolicyChanged(
        prevVersion: Int,
        newVersion: Int,
        prevSignature: String,
        newSignature: String,
    ): Boolean {
        return prevVersion != newVersion || prevSignature != newSignature
    }
}
