import Foundation
import Photos
import SwiftUI
import PhotosUI
import UIKit

/// Manages Apple PhotoKit permissions, PhotosPicker transfers, SHA-256 deduplication checks,
/// and user-confirmed PHAsset deletion on iOS.
@MainActor
final class PhotoLibraryManager: ObservableObject {
    struct PickedPhotoItem: Identifiable {
        let id: String
        let assetIdentifier: String?
        let filename: String
        let mimeType: String
        let data: Data
        let sha256: String
    }

    @Published var authStatus: PHAuthorizationStatus = PHPhotoLibrary.authorizationStatus(for: .readWrite)
    @Published var pickedItems: [PickedPhotoItem] = []
    @Published var uploadProgress: Double? = nil
    @Published var statusMessage: String = "Grant Photo access & enter PC pairing code to begin."
    @Published var errorMessage: String? = nil

    var isAuthorized: Bool {
        authStatus == .authorized || authStatus == .limited
    }

    func requestPermission() async {
        let status = await PHPhotoLibrary.requestAuthorization(for: .readWrite)
        authStatus = status
        switch status {
        case .authorized:
            statusMessage = "Full Photo Library permission granted."
        case .limited:
            statusMessage = "Limited Photo selection permission granted."
        default:
            errorMessage = "Photo permission denied. Enable Photos access in iOS Settings."
        }
    }

    func loadPickedPhotos(_ pickerItems: [PhotosPickerItem]) async {
        errorMessage = nil
        var loaded: [PickedPhotoItem] = []

        for (idx, item) in pickerItems.enumerated() {
            do {
                guard let data = try await item.loadTransferable(type: Data.self) else { continue }
                let contentType = item.supportedContentTypes.first
                let ext = contentType?.preferredFilenameExtension ?? "jpg"
                let mime = contentType?.preferredMIMEType ?? "image/jpeg"
                let filename = "iphone_photo_\(idx + 1).\(ext)"
                let digest = ApiClient.sha256Hex(for: data)

                loaded.append(
                    PickedPhotoItem(
                        id: item.itemIdentifier ?? UUID().uuidString,
                        assetIdentifier: item.itemIdentifier,
                        filename: filename,
                        mimeType: mime,
                        data: data,
                        sha256: digest
                    )
                )
            } catch {
                errorMessage = "Could not load one selected photo: \(error.localizedDescription)"
            }
        }

        pickedItems = loaded
        statusMessage = "Selected \(loaded.count) photo(s) ready to sync."
    }

    func uploadSelectedPhotos(
        baseURL: URL,
        pairingToken: String,
        deviceId: String,
        deviceName: String
    ) async {
        guard !pickedItems.isEmpty else { return }
        errorMessage = nil
        uploadProgress = 0.05
        statusMessage = "Checking SHA-256 checksums on PC to avoid duplicate uploads..."

        do {
            let api = ApiClient(baseURL: baseURL, pairingToken: pairingToken)
            let hashes = pickedItems.map { $0.sha256 }
            let skipHashes = try await api.checkDuplicates(deviceId: deviceId, sha256List: hashes)
            let pending = pickedItems.filter { !skipHashes.contains($0.sha256) }

            if pending.isEmpty {
                uploadProgress = nil
                statusMessage = "All \(pickedItems.count) photo(s) were already synced or skipped."
                return
            }

            var uploadedCount = 0
            for (index, photo) in pending.enumerated() {
                statusMessage = "Uploading \(index + 1) of \(pending.count): \(photo.filename)..."
                _ = try await api.uploadPhoto(
                    data: photo.data,
                    filename: photo.filename,
                    mimeType: photo.mimeType,
                    deviceId: deviceId,
                    deviceName: deviceName,
                    sourceAssetId: photo.assetIdentifier,
                    sourcePath: "ApplePhotos/\(photo.filename)"
                )
                uploadedCount += 1
                uploadProgress = Double(index + 1) / Double(max(1, pending.count))
            }

            uploadProgress = nil
            let skipped = pickedItems.count - pending.count
            statusMessage = "Uploaded \(uploadedCount) photo(s) to PC (\(skipped) skipped as duplicate/tombstoned)."
        } catch {
            uploadProgress = nil
            errorMessage = error.localizedDescription
        }
    }

    /// Processes remote deletion requests using Apple's PHAssetChangeRequest system dialog.
    /// iOS always prompts the user to approve gallery deletion before removing original assets.
    func syncPendingDeletions(baseURL: URL, pairingToken: String, deviceId: String) async {
        do {
            let api = ApiClient(baseURL: baseURL, pairingToken: pairingToken)
            let queue = try await api.fetchDeletionQueue(deviceId: deviceId)
            guard !queue.isEmpty else {
                statusMessage = "No pending PC delete requests."
                return
            }

            let ids = queue.compactMap { $0.source_asset_id }
            let fetch = PHAsset.fetchAssets(withLocalIdentifiers: ids, options: nil)
            var assets: [PHAsset] = []
            var foundIds = Set<String>()
            fetch.enumerateObjects { asset, _, _ in
                assets.append(asset)
                foundIds.insert(asset.localIdentifier)
            }

            var ackResults: [[String: Any]] = []
            for item in queue {
                if let aid = item.source_asset_id, !foundIds.contains(aid) {
                    ackResults.append(["queue_id": item.queue_id, "outcome": "already_deleted"])
                }
            }

            if !assets.isEmpty {
                do {
                    try await PHPhotoLibrary.shared().performChanges {
                        PHAssetChangeRequest.deleteAssets(assets as NSFastEnumeration)
                    }
                    for item in queue {
                        if let aid = item.source_asset_id, foundIds.contains(aid) {
                            ackResults.append(["queue_id": item.queue_id, "outcome": "deleted"])
                        }
                    }
                    statusMessage = "Confirmed deletion of \(assets.count) iPhone photo(s)."
                } catch {
                    let nsErr = error as NSError
                    let outcome = (nsErr.code == 3311 || nsErr.code == -1) ? "permission_denied" : "failed"
                    for item in queue {
                        if let aid = item.source_asset_id, foundIds.contains(aid) {
                            ackResults.append([
                                "queue_id": item.queue_id,
                                "outcome": outcome,
                                "error_message": error.localizedDescription
                            ])
                        }
                    }
                    errorMessage = "iPhone deletion did not complete: \(error.localizedDescription)"
                }
            }

            if !ackResults.isEmpty {
                try await api.acknowledgeDeletions(deviceId: deviceId, results: ackResults)
            }
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
