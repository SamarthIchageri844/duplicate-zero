import SwiftUI
import PhotosUI
import UIKit

private let dzCream = Color(red: 0.969, green: 0.961, blue: 0.925)   // #F7F5EC
private let dzOlive = Color(red: 0.208, green: 0.271, blue: 0.176)   // #35452D
private let dzSand = Color(red: 0.914, green: 0.894, blue: 0.835)    // #E9E4D5

struct ContentView: View {
    @ObservedObject var photoManager: PhotoLibraryManager

    @State private var serverUrlText: String = "http://192.168.1.10:8000"
    @State private var pairingCodeText: String = ""
    @State private var activeToken: String = ""
    @State private var selectedPickerItems: [PhotosPickerItem] = []
    @State private var backgroundRefreshEnabled: Bool = false

    private let deviceId: String = "iphone_" + (UIDevice.current.identifierForVendor?.uuidString.prefix(12) ?? "ios")
    private let deviceName: String = UIDevice.current.name

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    // Header
                    VStack(alignment: .leading, spacing: 4) {
                        Text("DuplicateZero iOS Companion")
                            .font(.title2.bold())
                            .foregroundStyle(dzOlive)
                        Text("Securely pick & sync iPhone photos to your PC AI cleaner.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }

                    // Pairing Card
                    VStack(alignment: .leading, spacing: 10) {
                        Text("1. Connect to PC Backend")
                            .font(.headline)
                            .foregroundStyle(dzOlive)

                        TextField("PC URL (http(s)://LAN-IP:8000)", text: $serverUrlText)
                            .textFieldStyle(.roundedBorder)
                            .autocorrectionDisabled()
                            .textInputAutocapitalization(.never)

                        TextField("6-Char Pairing Code", text: $pairingCodeText)
                            .textFieldStyle(.roundedBorder)
                            .textInputAutocapitalization(.characters)
                            .onChange(of: pairingCodeText) { _, newVal in
                                pairingCodeText = newVal.uppercased()
                            }

                        HStack(spacing: 10) {
                            Button("Pair PC") {
                                Task { await pairWithPC() }
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(dzOlive)
                            .disabled(pairingCodeText.trimmingCharacters(in: .whitespaces).isEmpty)

                            Button(photoManager.isAuthorized ? "Photos Allowed" : "Grant Photos") {
                                Task { await photoManager.requestPermission() }
                            }
                            .buttonStyle(.bordered)
                            .tint(dzOlive)
                        }

                        Toggle("Background Refresh (iOS Wi-Fi Window)", isOn: $backgroundRefreshEnabled)
                            .tint(dzOlive)
                            .font(.subheadline.weight(.semibold))
                            .onChange(of: backgroundRefreshEnabled) { _, enabled in
                                if enabled {
                                    BackgroundSyncManager.shared.scheduleNextSync()
                                } else {
                                    BackgroundSyncManager.shared.cancelScheduledSync()
                                }
                            }
                    }
                    .padding()
                    .background(Color.white)
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                    .overlay(RoundedRectangle(cornerRadius: 16).stroke(dzSand, lineWidth: 1))

                    // Select & Upload Card
                    VStack(alignment: .leading, spacing: 12) {
                        Text("2. Select & Transfer Photos")
                            .font(.headline)
                            .foregroundStyle(dzOlive)

                        PhotosPicker(
                            selection: $selectedPickerItems,
                            maxSelectionCount: 200,
                            matching: .images
                        ) {
                            Label(
                                selectedPickerItems.isEmpty
                                    ? "Select Photos from iPhone Gallery"
                                    : "\(selectedPickerItems.count) Photo(s) Selected — Change",
                                systemImage: "photo.on.rectangle.angled"
                            )
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 12)
                            .background(dzSand.opacity(0.6))
                            .foregroundStyle(dzOlive)
                            .font(.subheadline.bold())
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                        }
                        .onChange(of: selectedPickerItems) { _, newItems in
                            Task { await photoManager.loadPickedPhotos(newItems) }
                        }

                        if let progress = photoManager.uploadProgress {
                            ProgressView(value: progress)
                                .tint(dzOlive)
                        }

                        HStack(spacing: 10) {
                            Button("Upload to PC") {
                                guard let url = URL(string: serverUrlText), !activeToken.isEmpty else { return }
                                Task {
                                    await photoManager.uploadSelectedPhotos(
                                        baseURL: url,
                                        pairingToken: activeToken,
                                        deviceId: String(deviceId),
                                        deviceName: deviceName
                                    )
                                }
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(dzOlive)
                            .disabled(photoManager.pickedItems.isEmpty || activeToken.isEmpty)

                            Button("Sync Deletes") {
                                guard let url = URL(string: serverUrlText), !activeToken.isEmpty else { return }
                                Task {
                                    await photoManager.syncPendingDeletions(
                                        baseURL: url,
                                        pairingToken: activeToken,
                                        deviceId: String(deviceId)
                                    )
                                }
                            }
                            .buttonStyle(.bordered)
                            .tint(dzOlive)
                            .disabled(activeToken.isEmpty)
                        }
                    }
                    .padding()
                    .background(Color.white)
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                    .overlay(RoundedRectangle(cornerRadius: 16).stroke(dzSand, lineWidth: 1))

                    // Status & Errors
                    VStack(alignment: .leading, spacing: 6) {
                        Text(photoManager.statusMessage)
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(dzOlive)
                        if let err = photoManager.errorMessage {
                            Text(err)
                                .font(.footnote)
                                .foregroundStyle(.red)
                        }
                    }
                    .padding()
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color.white)
                    .clipShape(RoundedRectangle(cornerRadius: 14))
                }
                .padding()
            }
            .background(dzCream.ignoresSafeArea())
        }
    }

    private func pairWithPC() async {
        guard let url = URL(string: serverUrlText) else {
            photoManager.errorMessage = "Enter a valid http(s)://LAN-IP:8000 URL."
            return
        }
        photoManager.errorMessage = nil
        photoManager.statusMessage = "Verifying pairing code with PC..."
        do {
            let api = ApiClient(baseURL: url)
            let res = try await api.verifyPairingCode(
                pairingCode: pairingCodeText,
                deviceId: String(deviceId),
                deviceName: deviceName,
                permissionGranted: photoManager.isAuthorized
            )
            activeToken = res.token
            BackgroundSyncManager.shared.savePairingSession(
                baseURL: serverUrlText,
                token: res.token,
                deviceId: res.device_id
            )
            photoManager.statusMessage = "Paired with PC (\(res.lan_ip)). Token valid ~\(max(1, res.expires_in_seconds / 60))m."
        } catch {
            photoManager.errorMessage = error.localizedDescription
        }
    }
}
