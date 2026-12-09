import Foundation
import BackgroundTasks
import Photos

/// Manages opportunistic iOS background synchronization within Apple's BGTaskScheduler limits.
///
/// NOTE ON IOS BACKGROUND EXECUTION:
/// Apple's iOS does NOT allow unrestricted 24/7 background uploads or unprompted scanning
/// of the entire photo library. BGAppRefreshTask / BGProcessingTask run only when scheduled
/// by the OS (typically on Wi-Fi/charging) and only touch user-approved asset identifiers.
final class BackgroundSyncManager {
    static let shared = BackgroundSyncManager()
    static let taskIdentifier = "com.duplicatezero.ios.sync"

    private let defaultsKeyBaseURL = "dz_pc_base_url"
    private let defaultsKeyToken = "dz_pair_token"
    private let defaultsKeyDeviceId = "dz_device_id"

    private init() {}

    func savePairingSession(baseURL: String, token: String, deviceId: String) {
        let ud = UserDefaults.standard
        ud.set(baseURL, forKey: defaultsKeyBaseURL)
        ud.set(token, forKey: defaultsKeyToken)
        ud.set(deviceId, forKey: defaultsKeyDeviceId)
    }

    func registerBackgroundTasks() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: Self.taskIdentifier, using: nil) { task in
            guard let refreshTask = task as? BGAppRefreshTask else {
                task.setTaskCompleted(success: false)
                return
            }
            self.handleAppRefresh(task: refreshTask)
        }
    }

    func scheduleNextSync() {
        let request = BGAppRefreshTaskRequest(identifier: Self.taskIdentifier)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 60 * 60) // 1 hour earliest
        try? BGTaskScheduler.shared.submit(request)
    }

    func cancelScheduledSync() {
        BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: Self.taskIdentifier)
    }

    private func handleAppRefresh(task: BGAppRefreshTask) {
        scheduleNextSync()

        let ud = UserDefaults.standard
        guard
            let baseStr = ud.string(forKey: defaultsKeyBaseURL),
            let baseURL = URL(string: baseStr),
            let token = ud.string(forKey: defaultsKeyToken),
            let deviceId = ud.string(forKey: defaultsKeyDeviceId),
            !token.isEmpty
        else {
            task.setTaskCompleted(success: false)
            return
        }

        let workTask = Task {
            let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
            guard status == .authorized || status == .limited else {
                task.setTaskCompleted(success: false)
                return
            }
            // During background wake, acknowledge device connectivity / check deletion queue safely.
            let api = ApiClient(baseURL: baseURL, pairingToken: token)
            _ = try? await api.fetchDeletionQueue(deviceId: deviceId)
            task.setTaskCompleted(success: true)
        }

        task.expirationHandler = {
            workTask.cancel()
        }
    }
}
