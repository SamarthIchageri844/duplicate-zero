package com.duplicatezero.companion

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.ServiceInfo
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.ForegroundInfo
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.TimeUnit

/**
 * WorkManager background synchronization worker supporting Android Unmetered Wi-Fi constraints,
 * pre-upload SHA-256 duplicate avoidance, and progress notifications.
 */
class SyncService(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val baseUrl = prefs.getString(KEY_BASE_URL, "").orEmpty()
        val token = prefs.getString(KEY_PAIR_TOKEN, "").orEmpty()
        val deviceId = prefs.getString(KEY_DEVICE_ID, "").orEmpty()
        val deviceName = prefs.getString(KEY_DEVICE_NAME, "Android Phone") ?: "Android Phone"

        if (baseUrl.isBlank() || token.isBlank() || deviceId.isBlank()) {
            return@withContext Result.failure(
                workDataOf(KEY_STATUS to "Pair device before starting background sync.")
            )
        }

        ensureNotificationChannel()
        setForeground(createForegroundInfo("Checking Android gallery for unsynced photos...", 0, 0))

        return@withContext try {
            val resolver = applicationContext.contentResolver
            val photos = MediaStoreRepo.queryGalleryPhotos(resolver, limit = 100)
            if (photos.isEmpty()) {
                return@withContext Result.success(workDataOf(KEY_STATUS to "No photos found in gallery."))
            }

            photos.forEach { photo ->
                photo.sha256 = MediaStoreRepo.computeSha256(resolver, photo.contentUri)
            }

            val api = ApiClient(baseUrl = baseUrl, pairingToken = token)
            val hashes = photos.mapNotNull { it.sha256 }
            val skipHashes = api.checkDuplicates(deviceId = deviceId, sha256List = hashes)
            val pending = photos.filter { it.sha256 == null || it.sha256 !in skipHashes }

            if (pending.isEmpty()) {
                return@withContext Result.success(
                    workDataOf(KEY_STATUS to "All ${photos.size} photos are already synchronized.")
                )
            }

            val summary = api.uploadPhotos(
                resolver = resolver,
                deviceId = deviceId,
                deviceName = deviceName,
                photos = pending
            ) { done, total ->
                setProgressAsync(
                    workDataOf(
                        KEY_PROGRESS_DONE to done,
                        KEY_PROGRESS_TOTAL to total
                    )
                )
                setForegroundAsync(createForegroundInfo("Syncing photo $done of $total", done, total))
            }

            Result.success(
                workDataOf(
                    KEY_STATUS to "Synced ${summary.newlyAddedCount} new photo(s) (${summary.skippedAlreadySynced} skipped)."
                )
            )
        } catch (exc: Exception) {
            Result.retry()
        }
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "DuplicateZero Gallery Sync",
                NotificationManager.IMPORTANCE_LOW
            )
            val nm = applicationContext.getSystemService(NotificationManager::class.java)
            nm?.createNotificationChannel(channel)
        }
    }

    private fun createForegroundInfo(message: String, done: Int, total: Int): ForegroundInfo {
        val notification = NotificationCompat.Builder(applicationContext, CHANNEL_ID)
            .setContentTitle("DuplicateZero Sync")
            .setContentText(message)
            .setSmallIcon(android.R.drawable.stat_sys_upload)
            .setOngoing(true)
            .setProgress(total, done, total == 0)
            .build()

        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ForegroundInfo(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        } else {
            ForegroundInfo(NOTIF_ID, notification)
        }
    }

    companion object {
        const val PREFS_NAME = "duplicatezero_prefs"
        const val KEY_BASE_URL = "base_url"
        const val KEY_PAIR_TOKEN = "pair_token"
        const val KEY_DEVICE_ID = "device_id"
        const val KEY_DEVICE_NAME = "device_name"
        const val KEY_STATUS = "sync_status"
        const val KEY_PROGRESS_DONE = "progress_done"
        const val KEY_PROGRESS_TOTAL = "progress_total"

        private const val CHANNEL_ID = "duplicatezero_sync_channel"
        private const val NOTIF_ID = 4102
        private const val WORK_ONE_TIME = "duplicatezero_manual_sync"
        private const val WORK_PERIODIC = "duplicatezero_periodic_sync"

        fun saveSessionConfig(
            context: Context,
            baseUrl: String,
            token: String,
            deviceId: String,
            deviceName: String
        ) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
                .putString(KEY_BASE_URL, baseUrl)
                .putString(KEY_PAIR_TOKEN, token)
                .putString(KEY_DEVICE_ID, deviceId)
                .putString(KEY_DEVICE_NAME, deviceName)
                .apply()
        }

        fun scheduleOneTimeSync(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val req = OneTimeWorkRequestBuilder<SyncService>()
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork(
                WORK_ONE_TIME,
                ExistingWorkPolicy.REPLACE,
                req
            )
        }

        fun schedulePeriodicBackgroundSync(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.UNMETERED)
                .setRequiresBatteryNotLow(true)
                .build()
            val req = PeriodicWorkRequestBuilder<SyncService>(6, TimeUnit.HOURS)
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_PERIODIC,
                ExistingPeriodicWorkPolicy.UPDATE,
                req
            )
        }

        fun cancelBackgroundSync(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(WORK_PERIODIC)
        }
    }
}
