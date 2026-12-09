package com.duplicatezero.companion

import android.content.ContentResolver
import android.net.Uri
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okio.BufferedSink
import okio.source
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

/**
 * Authenticated HTTP/HTTPS client connecting Android to the DuplicateZero FastAPI PC backend.
 */
class ApiClient(
    private val baseUrl: String,
    private val pairingToken: String = ""
) {
    private val cleanBase = baseUrl.trimEnd('/')
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .writeTimeout(120, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .build()

    data class PairingResult(
        val token: String,
        val deviceId: String,
        val deviceName: String,
        val lanIp: String,
        val expiresInSeconds: Int
    )

    data class UploadSummary(
        val newlyAddedCount: Int,
        val skippedAlreadySynced: Int,
        val skippedTombstoned: Int,
        val totalSyncedOnPc: Int
    )

    data class PendingDeleteItem(
        val queueId: Int,
        val sourceAssetId: String,
        val filename: String
    )

    fun verifyPairingCode(
        pairingCode: String,
        deviceId: String,
        deviceName: String,
        permissionGranted: Boolean
    ): PairingResult {
        val payload = JSONObject().apply {
            put("pairing_code", pairingCode.trim())
            put("device_id", deviceId)
            put("device_name", deviceName)
            put("device_type", "android")
            put("connection_mode", "companion_api")
            put("supports_remote_delete", true)
            put("permission_status", if (permissionGranted) "granted" else "denied")
        }

        val request = Request.Builder()
            .url("$cleanBase/api/devices/pair/verify")
            .post(payload.toString().toRequestBody(jsonMediaType))
            .build()

        client.newCall(request).execute().use { response ->
            val bodyStr = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                throw IOException(extractError(bodyStr, "Pairing verification failed (${response.code})"))
            }
            val json = JSONObject(bodyStr)
            return PairingResult(
                token = json.getString("token"),
                deviceId = json.getString("device_id"),
                deviceName = json.optString("device_name", deviceName),
                lanIp = json.optString("lan_ip", ""),
                expiresInSeconds = json.optInt("expires_in_seconds", 900)
            )
        }
    }

    /**
     * Query the PC backend before transferring photo bytes so already-synced or deleted
     * photos are skipped without redundant Wi-Fi uploads.
     */
    fun checkDuplicates(deviceId: String, sha256List: List<String>): Set<String> {
        if (sha256List.isEmpty()) return emptySet()
        val payload = JSONObject().apply {
            put("device_id", deviceId)
            put("sha256_list", JSONArray(sha256List))
        }
        val request = authorizedBuilder("$cleanBase/api/phone/pair/$pairingToken/check-duplicates")
            .post(payload.toString().toRequestBody(jsonMediaType))
            .build()

        client.newCall(request).execute().use { response ->
            val bodyStr = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                throw IOException(extractError(bodyStr, "Duplicate pre-check failed"))
            }
            val json = JSONObject(bodyStr)
            val skipArr = json.optJSONArray("skip_hashes") ?: JSONArray()
            val skips = mutableSetOf<String>()
            for (i in 0 until skipArr.length()) {
                skips.add(skipArr.getString(i))
            }
            return skips
        }
    }

    fun uploadPhotos(
        resolver: ContentResolver,
        deviceId: String,
        deviceName: String,
        photos: List<MediaStoreRepo.GalleryPhoto>,
        onProgress: (uploadedCount: Int, totalCount: Int) -> Unit
    ): UploadSummary {
        var added = 0
        var skippedSynced = 0
        var skippedTombstoned = 0
        var totalOnPc = 0

        val total = photos.size
        photos.forEachIndexed { index, photo ->
            val assetArray = JSONArray().apply { put(photo.contentUri.toString()) }
            val pathArray = JSONArray().apply { put(photo.relativePath ?: photo.displayName) }

            val fileBody = object : RequestBody() {
                override fun contentType() = photo.mimeType.toMediaType()
                override fun contentLength(): Long = if (photo.sizeBytes > 0) photo.sizeBytes else -1L
                override fun writeTo(sink: BufferedSink) {
                    resolver.openInputStream(photo.contentUri)?.use { input ->
                        sink.writeAll(input.source())
                    } ?: throw IOException("Unable to read ${photo.displayName} from MediaStore")
                }
            }

            val multipart = MultipartBody.Builder()
                .setType(MultipartBody.FORM)
                .addFormDataPart("device_id", deviceId)
                .addFormDataPart("device_name", deviceName)
                .addFormDataPart("source_asset_ids", assetArray.toString())
                .addFormDataPart("source_paths", pathArray.toString())
                .addFormDataPart("files", photo.displayName, fileBody)
                .build()

            val request = authorizedBuilder("$cleanBase/api/phone/pair/$pairingToken/upload")
                .post(multipart)
                .build()

            client.newCall(request).execute().use { response ->
                val bodyStr = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    throw IOException(extractError(bodyStr, "Upload failed for ${photo.displayName}"))
                }
                val json = JSONObject(bodyStr)
                added += json.optInt("newly_added_count", 0)
                skippedSynced += json.optInt("skipped_already_synced", 0)
                skippedTombstoned += json.optInt("skipped_tombstoned_now", 0)
                totalOnPc = json.optInt("photo_count", totalOnPc)
            }
            onProgress(index + 1, total)
        }

        return UploadSummary(
            newlyAddedCount = added,
            skippedAlreadySynced = skippedSynced,
            skippedTombstoned = skippedTombstoned,
            totalSyncedOnPc = totalOnPc
        )
    }

    fun triggerSmartScan(blurThreshold: Double = 100.0, similarityThreshold: Int = 10): String {
        val payload = JSONObject().apply {
            put("blur_threshold", blurThreshold)
            put("similarity_threshold", similarityThreshold)
        }
        val request = authorizedBuilder("$cleanBase/api/phone/pair/$pairingToken/scan")
            .post(payload.toString().toRequestBody(jsonMediaType))
            .build()

        client.newCall(request).execute().use { response ->
            val bodyStr = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                throw IOException(extractError(bodyStr, "Could not start PC Smart Scan"))
            }
            return JSONObject(bodyStr).getString("session_id")
        }
    }

    fun fetchDeletionQueue(deviceId: String): List<PendingDeleteItem> {
        val request = authorizedBuilder("$cleanBase/api/devices/$deviceId/deletion-queue")
            .get()
            .build()

        client.newCall(request).execute().use { response ->
            val bodyStr = response.body?.string().orEmpty()
            if (!response.isSuccessful) return emptyList()
            val arr = JSONObject(bodyStr).optJSONArray("queue") ?: JSONArray()
            val out = mutableListOf<PendingDeleteItem>()
            for (i in 0 until arr.length()) {
                val item = arr.getJSONObject(i)
                val assetId = item.optString("source_asset_id", "")
                if (assetId.isNotEmpty()) {
                    out.add(
                        PendingDeleteItem(
                            queueId = item.getInt("queue_id"),
                            sourceAssetId = assetId,
                            filename = item.getString("filename")
                        )
                    )
                }
            }
            return out
        }
    }

    fun acknowledgeDeletions(
        deviceId: String,
        items: List<PendingDeleteItem>,
        outcome: String,
        errorMessage: String? = null
    ) {
        val arr = JSONArray()
        items.forEach { item ->
            arr.put(
                JSONObject().apply {
                    put("queue_id", item.queueId)
                    put("outcome", outcome)
                    if (errorMessage != null) put("error_message", errorMessage)
                }
            )
        }
        val payload = JSONObject().apply { put("results", arr) }
        val request = authorizedBuilder("$cleanBase/api/devices/$deviceId/deletion-ack")
            .post(payload.toString().toRequestBody(jsonMediaType))
            .build()
        client.newCall(request).execute().close()
    }

    private fun authorizedBuilder(url: String): Request.Builder {
        val builder = Request.Builder().url(url)
        if (pairingToken.isNotBlank()) {
            builder.header("Authorization", "Bearer $pairingToken")
            builder.header("X-Pairing-Token", pairingToken)
        }
        return builder
    }

    private fun extractError(rawBody: String, fallback: String): String {
        return try {
            val detail = JSONObject(rawBody).opt("detail")
            when (detail) {
                is String -> detail
                is JSONObject -> detail.optString("message", fallback)
                else -> fallback
            }
        } catch (_: Exception) {
            fallback
        }
    }
}
