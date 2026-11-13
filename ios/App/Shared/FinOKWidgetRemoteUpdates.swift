import Foundation
import WidgetKit

enum FinOKWidgetRemoteUpdates {
    private static let apiBaseURLKey = "finok.widget.apiBaseURL"
    private static let accessTokenKey = "finok.widget.accessToken"
    private static let installationIDKey = "finok.widget.installationID"
    private static let pushTokenKey = "finok.widget.pushToken"

    private struct DeviceResponse: Decodable { let accessToken: String }
    private struct TokenPayload: Encodable { let token: String; let widgetKinds: [String] }

    private static var defaults: UserDefaults? {
        UserDefaults(suiteName: FinOKWidgetShared.appGroupIdentifier)
    }

    static func configure(syncKey: String, apiBaseURL: String) async throws {
        guard let baseURL = normalizedBaseURL(apiBaseURL), syncKey.count >= 8 else { throw URLError(.badURL) }
        let installationID = defaults?.string(forKey: installationIDKey) ?? UUID().uuidString.lowercased()
        var request = URLRequest(url: baseURL.appendingPathComponent("api/widgets/device"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(syncKey, forHTTPHeaderField: "X-FinOK-Sync-Key")
        request.httpBody = try JSONEncoder().encode(["installationId": installationID])
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else { throw URLError(.userAuthenticationRequired) }
        let device = try JSONDecoder().decode(DeviceResponse.self, from: data)
        guard device.accessToken.count >= 32 else { throw URLError(.userAuthenticationRequired) }
        defaults?.set(baseURL.absoluteString, forKey: apiBaseURLKey)
        defaults?.set(device.accessToken, forKey: accessTokenKey)
        defaults?.set(installationID, forKey: installationIDKey)
        if #available(iOS 26.0, *) { await registerCurrentPushToken() }
    }

    static func refreshSnapshot(now: Date = Date()) async -> FinOKWidgetSnapshot? {
        guard let baseURL = storedBaseURL(), let accessToken = defaults?.string(forKey: accessTokenKey), !accessToken.isEmpty else { return nil }
        var request = URLRequest(url: baseURL.appendingPathComponent("api/widgets/snapshot"))
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.setValue(FinOKWidgetSnapshotStore.localDate(now), forHTTPHeaderField: "X-FinOK-Widget-Local-Date")
        request.timeoutInterval = 12
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else { return nil }
            try FinOKWidgetSnapshotStore.write(data)
            return FinOKWidgetSnapshotStore.read()
        } catch { return nil }
    }

    @available(iOS 26.0, *)
    static func receivePushToken(_ token: Data) {
        // APNs addresses device tokens as a lowercase hexadecimal string.
        defaults?.set(token.map { String(format: "%02x", $0) }.joined(), forKey: pushTokenKey)
        Task { await registerStoredPushToken() }
    }

    @available(iOS 26.0, *)
    static func registerCurrentPushToken() async {
        if let pushInfo = await WidgetCenter.shared.currentPushInfo { receivePushToken(pushInfo.token) }
        await registerStoredPushToken()
    }

    @available(iOS 26.0, *)
    static func registerStoredPushToken() async {
        guard let baseURL = storedBaseURL(), let accessToken = defaults?.string(forKey: accessTokenKey), let pushToken = defaults?.string(forKey: pushTokenKey), !pushToken.isEmpty else { return }
        var request = URLRequest(url: baseURL.appendingPathComponent("api/widgets/push-token"))
        request.httpMethod = "PUT"
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONEncoder().encode(TokenPayload(token: pushToken, widgetKinds: [FinOKWidgetShared.todayWidgetKind, FinOKWidgetShared.accountsWidgetKind]))
        _ = try? await URLSession.shared.data(for: request)
    }

    private static func storedBaseURL() -> URL? { defaults?.string(forKey: apiBaseURLKey).flatMap(normalizedBaseURL) }

    private static func normalizedBaseURL(_ value: String) -> URL? {
        guard var components = URLComponents(string: value), components.scheme == "https", components.host != nil else { return nil }
        // Widget endpoints are rooted at the deployed FinOK origin. Preserve no
        // user-controlled path component so appendingPathComponent is stable.
        components.path = ""
        components.query = nil
        components.fragment = nil
        return components.url
    }
}

@available(iOS 26.0, *)
struct FinOKWidgetPushHandler: WidgetPushHandler {
    init() {}

    func pushTokenDidChange(_ pushInfo: WidgetPushInfo, widgets: [WidgetInfo]) {
        FinOKWidgetRemoteUpdates.receivePushToken(pushInfo.token)
    }
}
