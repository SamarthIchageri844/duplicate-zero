import Foundation
import Photos

/// DuplicateZero iOS PhotoKit Two-Way Sync Bridge
///
/// Connects an authorized iOS companion app to the DuplicateZero FastAPI backend:
///  1. Requests PHPhotoLibrary.requestAuthorization(for: .readWrite)
///  2. Registers with POST /api/devices/register (connection_mode = "companion_api")
///  3. Sends PHAsset.localIdentifier values as source_asset_ids during upload
///  4. Polls GET /api/devices/{deviceId}/deletion-queue
///  5. Executes PHAssetChangeRequest.deleteAssets(...) which triggers the iOS system confirmation prompt
///  6. Reports real outcomes ("deleted", "already_deleted", "permission_denied", "failed")
///     to POST /api/devices/{deviceId}/deletion-ack
final class DuplicateZeroPhotoKitBridge {
    private let laptopBaseURL: URL
    private let deviceId: String
    private let deviceName: String

    struct PendingDeletion: Decodable {
        let queue_id: Int
        let source_asset_id: String?
        let filename: String
    }

    private struct QueueResponse: Decodable {
        let queue: [PendingDeletion]
    }

    init(laptopBaseURL: URL, deviceId: String, deviceName: String) {
        self.laptopBaseURL = laptopBaseURL
        self.deviceId = deviceId
        self.deviceName = deviceName
    }

    func requestPhotoPermissionAndRegister() async throws {
        let status = await PHPhotoLibrary.requestAuthorization(for: .readWrite)
        let granted = (status == .authorized || status == .limited)
        let payload: [String: Any] = [
            "device_id": deviceId,
            "device_name": deviceName,
            "device_type": "iphone",
            "connection_mode": "companion_api",
            "supports_remote_delete": true,
            "permission_status": granted ? "granted" : "denied"
        ]
        try await postJSON(path: "/api/devices/register", body: payload)
    }

    func processPendingDeletions() async throws {
        let url = laptopBaseURL.appendingPathComponent("/api/devices/\(deviceId)/deletion-queue")
        let (data, _) = try await URLSession.shared.data(from: url)
        let decoded = try JSONDecoder().decode(QueueResponse.self, from: data)
        guard !decoded.queue.isEmpty else { return }

        let ids = decoded.queue.compactMap { $0.source_asset_id }
        let fetchResult = PHAsset.fetchAssets(withLocalIdentifiers: ids, options: nil)
        var existingAssets: [PHAsset] = []
        var foundIds = Set<String>()
        fetchResult.enumerateObjects { asset, _, _ in
            existingAssets.append(asset)
            foundIds.insert(asset.localIdentifier)
        }

        // Report items already removed on iPhone directly as already_deleted
        var ackItems: [[String: Any]] = []
        for item in decoded.queue {
            if let aid = item.source_asset_id, !foundIds.contains(aid) {
                ackItems.append([
                    "queue_id": item.queue_id,
                    "outcome": "already_deleted"
                ])
            }
        }

        if !existingAssets.isEmpty {
            do {
                // Triggers iOS system confirmation: "Allow app to delete X photos?"
                try await PHPhotoLibrary.shared().performChanges {
                    PHAssetChangeRequest.deleteAssets(existingAssets as NSFastEnumeration)
                }
                for item in decoded.queue {
                    if let aid = item.source_asset_id, foundIds.contains(aid) {
                        ackItems.append([
                            "queue_id": item.queue_id,
                            "outcome": "deleted"
                        ])
                    }
                }
            } catch {
                let nsErr = error as NSError
                let outcome = (nsErr.code == 3311 || nsErr.code == -1) ? "permission_denied" : "failed"
                for item in decoded.queue {
                    if let aid = item.source_asset_id, foundIds.contains(aid) {
                        ackItems.append([
                            "queue_id": item.queue_id,
                            "outcome": outcome,
                            "error_message": error.localizedDescription
                        ])
                    }
                }
            }
        }

        if !ackItems.isEmpty {
            try await postJSON(
                path: "/api/devices/\(deviceId)/deletion-ack",
                body: ["results": ackItems]
            )
        }
    }

    private func postJSON(path: String, body: [String: Any]) async throws {
        var req = URLRequest(url: laptopBaseURL.appendingPathComponent(path))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        _ = try await URLSession.shared.data(for: req)
    }
}
