package com.duplicatezero.companion

import android.content.ContentResolver
import android.content.ContentUris
import android.content.IntentSender
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import androidx.annotation.RequiresApi
import java.security.MessageDigest

/**
 * Queries Android MediaStore gallery images, computes SHA-256 fingerprints for duplicate
 * pre-filtering, and launches Android OS-confirmed gallery deletion dialogs when authorized.
 */
object MediaStoreRepo {

    data class GalleryPhoto(
        val id: Long,
        val contentUri: Uri,
        val displayName: String,
        val sizeBytes: Long,
        val mimeType: String,
        val relativePath: String?,
        val dateTakenMs: Long,
        var sha256: String? = null
    )

    private val SUPPORTED_MIME_TYPES = setOf(
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
        "image/heic",
        "image/heif"
    )

    fun queryGalleryPhotos(resolver: ContentResolver, limit: Int = 500): List<GalleryPhoto> {
        val photos = mutableListOf<GalleryPhoto>()
        val projection = buildList {
            add(MediaStore.Images.Media._ID)
            add(MediaStore.Images.Media.DISPLAY_NAME)
            add(MediaStore.Images.Media.SIZE)
            add(MediaStore.Images.Media.MIME_TYPE)
            add(MediaStore.Images.Media.DATE_TAKEN)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                add(MediaStore.Images.Media.RELATIVE_PATH)
            }
        }.toTypedArray()

        val sortOrder = "${MediaStore.Images.Media.DATE_TAKEN} DESC"
        resolver.query(
            MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
            projection,
            null,
            null,
            sortOrder
        )?.use { cursor ->
            val idCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media._ID)
            val nameCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.DISPLAY_NAME)
            val sizeCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.SIZE)
            val mimeCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.MIME_TYPE)
            val dateCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.DATE_TAKEN)
            val relCol = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                cursor.getColumnIndex(MediaStore.Images.Media.RELATIVE_PATH)
            } else {
                -1
            }

            while (cursor.moveToNext() && photos.size < limit) {
                val id = cursor.getLong(idCol)
                val name = cursor.getString(nameCol) ?: "photo_$id.jpg"
                val size = cursor.getLong(sizeCol)
                val mime = (cursor.getString(mimeCol) ?: "image/jpeg").lowercase()
                if (mime !in SUPPORTED_MIME_TYPES && !name.lowercase().endsWith(".heic")) {
                    continue
                }
                val dateTaken = cursor.getLong(dateCol)
                val relPath = if (relCol >= 0) cursor.getString(relCol) else null
                val contentUri = ContentUris.withAppendedId(
                    MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                    id
                )

                photos.add(
                    GalleryPhoto(
                        id = id,
                        contentUri = contentUri,
                        displayName = name,
                        sizeBytes = size,
                        mimeType = mime,
                        relativePath = if (relPath != null) "$relPath$name" else name,
                        dateTakenMs = dateTaken
                    )
                )
            }
        }
        return photos
    }

    fun computeSha256(resolver: ContentResolver, uri: Uri): String? {
        return try {
            val digest = MessageDigest.getInstance("SHA-256")
            val buffer = ByteArray(16 * 1024)
            resolver.openInputStream(uri)?.use { stream ->
                while (true) {
                    val read = stream.read(buffer)
                    if (read <= 0) break
                    digest.update(buffer, 0, read)
                }
            } ?: return null
            digest.digest().joinToString("") { "%02x".format(it) }
        } catch (_: Exception) {
            null
        }
    }

    /**
     * Android 11+ (API 30+) presents an explicit system confirmation sheet before deleting
     * gallery photos owned by other apps. Never deletes photos silently.
     */
    @RequiresApi(Build.VERSION_CODES.R)
    fun buildDeleteIntentSender(
        resolver: ContentResolver,
        assetIds: List<String>
    ): IntentSender? {
        val uris = assetIds.mapNotNull { id ->
            runCatching {
                if (id.startsWith("content://")) {
                    Uri.parse(id)
                } else {
                    ContentUris.withAppendedId(
                        MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                        id.toLong()
                    )
                }
            }.getOrNull()
        }
        if (uris.isEmpty()) return null
        return MediaStore.createDeleteRequest(resolver, uris).intentSender
    }
}
