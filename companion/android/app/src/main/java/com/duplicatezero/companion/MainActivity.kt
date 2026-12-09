package com.duplicatezero.companion

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import coil.compose.AsyncImage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private val CreamBg = Color(0xFFF7F5EC)
private val OlivePrimary = Color(0xFF35452D)
private val SoftSand = Color(0xFFE9E4D5)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                DuplicateZeroAndroidScreen()
            }
        }
    }
}

@Composable
fun DuplicateZeroAndroidScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val requiredReadPerm = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        Manifest.permission.READ_MEDIA_IMAGES
    } else {
        Manifest.permission.READ_EXTERNAL_STORAGE
    }

    var hasGalleryPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, requiredReadPerm) ==
                PackageManager.PERMISSION_GRANTED
        )
    }

    val photos = remember { mutableStateListOf<MediaStoreRepo.GalleryPhoto>() }
    val selectedIds = remember { mutableStateListOf<Long>() }

    var serverUrl by remember { mutableStateOf("http://192.168.1.10:8000") }
    var pairingCode by remember { mutableStateOf("") }
    var activeToken by remember { mutableStateOf("") }
    var statusText by remember { mutableStateOf("Grant gallery access & enter PC pairing code.") }
    var progressRatio by remember { mutableStateOf<Float?>(null) }
    var backgroundSyncEnabled by remember { mutableStateOf(false) }
    var pendingDeleteBatch by remember { mutableStateOf<List<ApiClient.PendingDeleteItem>>(emptyList()) }

    val androidDeviceId = remember {
        "android_" + (Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID) ?: "device")
    }
    val deviceName = remember { "${Build.MANUFACTURER} ${Build.MODEL}" }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        hasGalleryPermission = granted
        if (granted) {
            scope.launch {
                val loaded = withContext(Dispatchers.IO) {
                    MediaStoreRepo.queryGalleryPhotos(context.contentResolver)
                }
                photos.clear()
                photos.addAll(loaded)
                statusText = "Loaded ${loaded.size} gallery photos."
            }
        } else {
            statusText = "Gallery permission is required to select and sync photos."
        }
    }

    val deleteConfirmLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartIntentSenderForResult()
    ) { result ->
        val outcome = if (result.resultCode == Activity.RESULT_OK) "deleted" else "permission_denied"
        val items = pendingDeleteBatch
        if (items.isNotEmpty() && activeToken.isNotBlank()) {
            scope.launch(Dispatchers.IO) {
                ApiClient(serverUrl, activeToken).acknowledgeDeletions(androidDeviceId, items, outcome)
                withContext(Dispatchers.Main) {
                    statusText = if (outcome == "deleted") {
                        "Deleted ${items.size} confirmed photo(s) from Android Gallery."
                    } else {
                        "Deletion canceled on Android phone."
                    }
                    pendingDeleteBatch = emptyList()
                }
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(CreamBg)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(
            text = "DuplicateZero Android Companion",
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.ExtraBold,
            color = OlivePrimary
        )

        Card(
            colors = CardDefaults.cardColors(containerColor = Color.White),
            shape = RoundedCornerShape(16.dp)
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = serverUrl,
                    onValueChange = { serverUrl = it },
                    label = { Text("PC Backend URL (http(s)://LAN-IP:8000)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = pairingCode,
                    onValueChange = { pairingCode = it.uppercase() },
                    label = { Text("6-Char Pairing Code") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(
                        onClick = {
                            scope.launch {
                                try {
                                    statusText = "Verifying pairing code..."
                                    val res = withContext(Dispatchers.IO) {
                                        ApiClient(serverUrl).verifyPairingCode(
                                            pairingCode = pairingCode,
                                            deviceId = androidDeviceId,
                                            deviceName = deviceName,
                                            permissionGranted = hasGalleryPermission
                                        )
                                    }
                                    activeToken = res.token
                                    SyncService.saveSessionConfig(
                                        context, serverUrl, res.token, res.deviceId, res.deviceName
                                    )
                                    statusText = "Paired with PC (${res.lanIp}). Token expires in ${res.expiresInSeconds / 60}m."
                                } catch (e: Exception) {
                                    statusText = e.message ?: "Pairing error"
                                }
                            }
                        },
                        enabled = pairingCode.isNotBlank(),
                        colors = ButtonDefaults.buttonColors(containerColor = OlivePrimary),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Pair PC")
                    }

                    OutlinedButton(
                        onClick = {
                            if (!hasGalleryPermission) {
                                permissionLauncher.launch(requiredReadPerm)
                            } else {
                                scope.launch {
                                    val loaded = withContext(Dispatchers.IO) {
                                        MediaStoreRepo.queryGalleryPhotos(context.contentResolver)
                                    }
                                    photos.clear()
                                    photos.addAll(loaded)
                                    statusText = "Found ${loaded.size} gallery photos."
                                }
                            }
                        },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(if (hasGalleryPermission) "Load Photos" else "Grant Access")
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Wi-Fi Background Sync", fontWeight = FontWeight.SemiBold, color = OlivePrimary)
                    Switch(
                        checked = backgroundSyncEnabled,
                        onCheckedChange = { enabled ->
                            backgroundSyncEnabled = enabled
                            if (enabled) {
                                SyncService.schedulePeriodicBackgroundSync(context)
                                statusText = "Scheduled periodic Wi-Fi background sync."
                            } else {
                                SyncService.cancelBackgroundSync(context)
                                statusText = "Background sync disabled."
                            }
                        }
                    )
                }
            }
        }

        Text(text = statusText, color = OlivePrimary, fontWeight = FontWeight.SemiBold)

        if (progressRatio != null) {
            LinearProgressIndicator(
                progress = { progressRatio ?: 0f },
                color = OlivePrimary,
                modifier = Modifier.fillMaxWidth()
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Button(
                onClick = {
                    val chosen = photos.filter { it.id in selectedIds }
                    if (chosen.isEmpty() || activeToken.isBlank()) return@Button
                    scope.launch {
                        try {
                            progressRatio = 0.05f
                            statusText = "Checking SHA-256 duplicates before upload..."
                            val summary = withContext(Dispatchers.IO) {
                                chosen.forEach { p ->
                                    if (p.sha256 == null) {
                                        p.sha256 = MediaStoreRepo.computeSha256(context.contentResolver, p.contentUri)
                                    }
                                }
                                val api = ApiClient(serverUrl, activeToken)
                                val skips = api.checkDuplicates(
                                    androidDeviceId,
                                    chosen.mapNotNull { it.sha256 }
                                )
                                val toUpload = chosen.filter { it.sha256 == null || it.sha256 !in skips }
                                if (toUpload.isEmpty()) {
                                    ApiClient.UploadSummary(0, chosen.size, 0, chosen.size)
                                } else {
                                    api.uploadPhotos(
                                        context.contentResolver,
                                        androidDeviceId,
                                        deviceName,
                                        toUpload
                                    ) { done, total ->
                                        progressRatio = done.toFloat() / total.coerceAtLeast(1)
                                    }
                                }
                            }
                            progressRatio = null
                            statusText =
                                "Uploaded ${summary.newlyAddedCount} new • Skipped ${summary.skippedAlreadySynced} already-synced."
                        } catch (e: Exception) {
                            progressRatio = null
                            statusText = e.message ?: "Upload failed"
                        }
                    }
                },
                enabled = selectedIds.isNotEmpty() && activeToken.isNotBlank(),
                colors = ButtonDefaults.buttonColors(containerColor = OlivePrimary),
                modifier = Modifier.weight(1f)
            ) {
                Text("Upload (${selectedIds.size})")
            }

            OutlinedButton(
                onClick = {
                    if (selectedIds.size == photos.size) selectedIds.clear()
                    else {
                        selectedIds.clear()
                        selectedIds.addAll(photos.map { it.id })
                    }
                },
                enabled = photos.isNotEmpty()
            ) {
                Text(if (selectedIds.size == photos.size && photos.isNotEmpty()) "Clear" else "Select All")
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                OutlinedButton(
                    onClick = {
                        if (activeToken.isBlank()) return@OutlinedButton
                        scope.launch {
                            val queue = withContext(Dispatchers.IO) {
                                ApiClient(serverUrl, activeToken).fetchDeletionQueue(androidDeviceId)
                            }
                            if (queue.isEmpty()) {
                                statusText = "No pending PC delete requests."
                            } else {
                                pendingDeleteBatch = queue
                                val sender = MediaStoreRepo.buildDeleteIntentSender(
                                    context.contentResolver,
                                    queue.map { it.sourceAssetId }
                                )
                                if (sender != null) {
                                    deleteConfirmLauncher.launch(IntentSenderRequest.Builder(sender).build())
                                }
                            }
                        }
                    },
                    enabled = activeToken.isNotBlank()
                ) {
                    Text("Sync Deletes")
                }
            }
        }

        LazyVerticalGrid(
            columns = GridCells.Fixed(3),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.weight(1f)
        ) {
            items(photos, key = { it.id }) { photo ->
                val isSelected = photo.id in selectedIds
                Box(
                    modifier = Modifier
                        .aspectRatio(1f)
                        .clip(RoundedCornerShape(12.dp))
                        .background(SoftSand)
                        .border(
                            width = if (isSelected) 3.dp else 1.dp,
                            color = if (isSelected) OlivePrimary else SoftSand,
                            shape = RoundedCornerShape(12.dp)
                        )
                        .clickable {
                            if (isSelected) selectedIds.remove(photo.id)
                            else selectedIds.add(photo.id)
                        }
                ) {
                    AsyncImage(
                        model = photo.contentUri,
                        contentDescription = photo.displayName,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                    if (isSelected) {
                        Icon(
                            imageVector = Icons.Default.CheckCircle,
                            contentDescription = "Selected",
                            tint = OlivePrimary,
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .padding(6.dp)
                        )
                    }
                }
            }
        }
        Spacer(modifier = Modifier.height(4.dp))
    }
}
