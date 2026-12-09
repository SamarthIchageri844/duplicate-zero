import Foundation
import CryptoKit

/// Authenticated URLSession client communicating with the shared DuplicateZero FastAPI PC backend.
final class ApiClient: NSObject {
    struct PairingResponse: Decodable {
        let token: String
        let pairing_code: String?
        let device_id: String
        let device_name: String
        let lan_ip: String
        let expires_in_seconds: Int
    }

    struct DuplicateCheckResponse: Decodable {
        let already_uploaded_hashes: [String]
        let tombstoned_hashes: [String]
        let skip_hashes: [String]
        let upload_needed_hashes: [String]
    }

    struct UploadStatusResponse: Decodable {
        let photo_count: Int
        let newly_added_count: Int?
        let skipped_already_synced: Int?
        let skipped_tombstoned_now: Int?
    }

    struct PendingDeletion: Decodable {
        let queue_id: Int
        let source_asset_id: String?
        let filename: String
    }

    private struct QueueResponse: Decodable {
        let queue: [PendingDeletion]
    }

    private let baseURL: URL
    private let pairingToken: String
    private lazy var session: URLSession = {
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 30
        config.timeoutIntervalForResource = 180
        config.waitsForConnectivity = true
        return URLSession(configuration: config)
    }()

    init(baseURL: URL, pairingToken: String = "") {
        self.baseURL = baseURL
        self.pairingToken = pairingToken
        super.init()
    }

    static func sha256Hex(for data: Data) -> String {
        let digest = SHA256.hash(data: data)
        return digest.map { String(format: "%02x", $0) }.joined()
    }

    func verifyPairingCode(
        pairingCode: String,
        deviceId: String,
        deviceName: String,
        permissionGranted: Bool
    ) async throws -> PairingResponse {
        let endpoint = baseURL.appendingPathComponent("api/devices/pair/verify")
        var request = URLRequest(url: endpoint)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")

        let payload: [String: Any] = [
            "pairing_code": pairingCode.trimmingCharacters(in: .whitespacesAndNewlines),
            "device_id": deviceId,
            "device_name": deviceName,
            "device_type": "iphone",
            "connection_mode": "companion_api",
            "supports_remote_delete": true,
            "permission_status": permissionGranted ? "granted" : "denied"
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: payload)

        let (data, response) = try await session.data(for: request)
        try validateHTTP(response, data: data)
        return try JSONDecoder().decode(PairingResponse.self, from: data)
    }

    func checkDuplicates(deviceId: String, sha256List: [String]) async throws -> Set<String> {
        guard !sha256List.isEmpty else { return [] }
        let endpoint = baseURL.appendingPathComponent("api/phone/pair/\(pairingToken)/check-duplicates")
        var request = authorizedRequest(url: endpoint, method: "POST")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: [
            "device_id": deviceId,
            "sha256_list": sha256List
        ])

        let (data, response) = try await session.data(for: request)
        try validateHTTP(response, data: data)
        let decoded = try JSONDecoder().decode(DuplicateCheckResponse.self, from: data)
        return Set(decoded.skip_hashes)
    }

    func uploadPhoto(
        data fileData: Data,
        filename: String,
        mimeType: String,
        deviceId: String,
        deviceName: String,
        sourceAssetId: String?,
        sourcePath: String?
    ) async throws -> UploadStatusResponse {
        let boundary = "Boundary-\(UUID().uuidString)"
        let endpoint = baseURL.appendingPathComponent("api/phone/pair/\(pairingToken)/upload")
        var request = authorizedRequest(url: endpoint, method: "POST")
        request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")

        var body = Data()
        appendFormField("device_id", value: deviceId, boundary: boundary, to: &body)
        appendFormField("device_name", value: deviceName, boundary: boundary, to: &body)

        let assetJSON = (try? JSONSerialization.data(withJSONObject: [sourceAssetId ?? ""]))
            .flatMap { String(data: $0, encoding: .utf8) } ?? "[]"
        let pathJSON = (try? JSONSerialization.data(withJSONObject: [sourcePath ?? filename]))
            .flatMap { String(data: $0, encoding: .utf8) } ?? "[]"

        appendFormField("source_asset_ids", value: assetJSON, boundary: boundary, to: &body)
        appendFormField("source_paths", value: pathJSON, boundary: boundary, to: &body)

        body.append("--\(boundary)\r\n".data(using: .utf8)!)
        body.append("Content-Disposition: form-data; name=\"files\"; filename=\"\(filename)\"\r\n".data(using: .utf8)!)
        body.append("Content-Type: \(mimeType)\r\n\r\n".data(using: .utf8)!)
        body.append(fileData)
        body.append("\r\n--\(boundary)--\r\n".data(using: .utf8)!)

        request.httpBody = body
        let (respData, response) = try await session.data(for: request)
        try validateHTTP(response, data: respData)
        return try JSONDecoder().decode(UploadStatusResponse.self, from: respData)
    }

    func triggerSmartScan() async throws -> String {
        let endpoint = baseURL.appendingPathComponent("api/phone/pair/\(pairingToken)/scan")
        var request = authorizedRequest(url: endpoint, method: "POST")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: [
            "blur_threshold": 100.0,
            "similarity_threshold": 10
        ])
        let (data, response) = try await session.data(for: request)
        try validateHTTP(response, data: data)
        if let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
           let sid = json["session_id"] as? String {
            return sid
        }
        return ""
    }

    func fetchDeletionQueue(deviceId: String) async throws -> [PendingDeletion] {
        let endpoint = baseURL.appendingPathComponent("api/devices/\(deviceId)/deletion-queue")
        let request = authorizedRequest(url: endpoint, method: "GET")
        let (data, response) = try await session.data(for: request)
        try validateHTTP(response, data: data)
        return try JSONDecoder().decode(QueueResponse.self, from: data).queue
    }

    func acknowledgeDeletions(deviceId: String, results: [[String: Any]]) async throws {
        let endpoint = baseURL.appendingPathComponent("api/devices/\(deviceId)/deletion-ack")
        var request = authorizedRequest(url: endpoint, method: "POST")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["results": results])
        let (data, response) = try await session.data(for: request)
        try validateHTTP(response, data: data)
    }

    private func authorizedRequest(url: URL, method: String) -> URLRequest {
        var req = URLRequest(url: url)
        req.httpMethod = method
        if !pairingToken.isEmpty {
            req.setValue("Bearer \(pairingToken)", forHTTPHeaderField: "Authorization")
            req.setValue(pairingToken, forHTTPHeaderField: "X-Pairing-Token")
        }
        return req
    }

    private func appendFormField(_ name: String, value: String, boundary: String, to body: inout Data) {
        body.append("--\(boundary)\r\n".data(using: .utf8)!)
        body.append("Content-Disposition: form-data; name=\"\(name)\"\r\n\r\n".data(using: .utf8)!)
        body.append("\(value)\r\n".data(using: .utf8)!)
    }

    private func validateHTTP(_ response: URLResponse, data: Data) throws {
        guard let http = response as? HTTPURLResponse else {
            throw URLError(.badServerResponse)
        }
        guard (200..<300).contains(http.statusCode) else {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["detail"] as? String
                ?? "Server returned status \(http.statusCode)"
            throw NSError(domain: "DuplicateZeroAPI", code: http.statusCode, userInfo: [NSLocalizedDescriptionKey: msg])
        }
    }
}
