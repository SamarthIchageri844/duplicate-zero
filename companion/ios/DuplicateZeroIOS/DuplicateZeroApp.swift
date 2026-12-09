import SwiftUI
import BackgroundTasks

@main
struct DuplicateZeroApp: App {
    @StateObject private var photoManager = PhotoLibraryManager()

    init() {
        BackgroundSyncManager.shared.registerBackgroundTasks()
    }

    var body: some Scene {
        WindowGroup {
            ContentView(photoManager: photoManager)
        }
    }
}
