package com.duplicatezero.companion

import android.app.Activity
import android.content.ContentResolver
import android.content.ContentUris
import android.content.IntentSender
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import androidx.annotation.RequiresApi
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * DuplicateZero Android MediaStore Two-Way Sync Bridge
 *
 * Connects an authorized Android app to the DuplicateZero FastAPI backend over Wi-Fi:
 *  1. Registers this device via POST /api/devices/register (connection_mode = "companion_api")
 *  2. Uploads photos with stable MediaStore content URIs (source_asset_ids)
 *  3. Polls GET /api/devices/{deviceId}/deletion-queue
 *  4. Prompts the Android system delete dialog via MediaStore.createDeleteRequest (Android 11+)
 *  5. Reports real user-approved or denied outcomes to POST /api/devices/{deviceId}/deletion-ack
 */
class DuplicateZeroSyncHelper(
    private val laptopBaseUrl: String,
    private val deviceId: String,
    private val deviceName: String
) {
    data class PendingDeleteItem(
        val queueId: Int,
        val mediaUri: Uri,
        val filename: String
    )

    fun registerDevice(permissionGranted: Boolean) {
        val payload = JSONObject().apply {
            put("device_id", deviceId)
            put("device_name", deviceName)
            put("device_type", "android")
            put("connection_mode", "companion_api")
            put("supports_remote_delete", true)
            put("permission_status", if (permissionGranted) "granted" else "denied")
        }
        postJson("$laptopBaseUrl/api/devices/register", payload)
    }

    fun fetchPendingDeletions(): List<PendingDeleteItem> {
        val url = URL("$laptopBaseUrl/api/devices/$deviceId/deletion-queue")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 5000
            readTimeout = 5000
        }
        val body = conn.inputStream.bufferedReader().readText()
        val json = JSONObject(body)
        val queue = json.getJSONArray("queue")
        val items = mutableListOf<PendingDeleteItem>()
        for (i in 0 until queue.length()) {
            val row = queue.getJSONObject(i)
            val assetId = row.optString("source_asset_id", "")
            if (assetId.isNotEmpty()) {
                val uri = if (assetId.startsWith("content://")) {
                    Uri.parse(assetId)
                } else {
                    ContentUris.withAppendedId(
                        MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                        assetId.toLong()
                    )
                }
                items.add(
                    PendingDeleteItem(
                        queueId = row.getInt("queue_id"),
                        mediaUri = uri,
                        filename = row.getString("filename")
                    )
                )
            }
        }
        return items
    }

    /**
     * Android 11+ (API 30+) requires MediaStore.createDeleteRequest, which shows
     * the system confirmation sheet to the user before deleting photos owned by other apps.
     */
    @RequiresApi(Build.VERSION_CODES.R)
    fun launchSystemDeleteConfirmation(
        activity: Activity,
        resolver: ContentResolver,
        items: List<PendingDeleteItem>,
        requestCode: Int
    ) {
        val uris = items.map { it.mediaUri }
        val pendingIntent = MediaStore.createDeleteRequest(resolver, uris)
        activity.startIntentSenderForResult(
            pendingIntent.intentSender,
            requestCode,
            null,
            0,
            0,
            0
        )
    }

    fun acknowledgeResults(items: List<PendingDeleteItem>, outcome: String, errorMsg: String? = null) {
        val arr = JSONArray()
        items.forEach { item ->
            arr.put(JSONObject().apply {
                put("queue_id", item.queueId)
                put("outcome", outcome) // "deleted", "already_deleted", "permission_denied", "failed"
                if (errorMsg != null) put("error_message", errorMsg)
            })
        }
        postJson(
            "$laptopBaseUrl/api/devices/$deviceId/deletion-ack",
            JSONObject().apply { put("results", arr) }
        )
    }

    private fun postJson(endpoint: String, payload: JSONObject) {
        val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            setRequestProperty("Content-Type", "application/json")
            doOutput = true
        }
        conn.outputStream.use { it.write(payload.toString().toByteArray()) }
        conn.responseCode
    }
}
