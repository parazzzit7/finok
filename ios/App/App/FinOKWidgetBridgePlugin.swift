import Capacitor
import Foundation
import WidgetKit

extension Notification.Name {
    static let finOKDeepLink = Notification.Name("FinOKDeepLink")
}

final class FinOKDeepLinkRouter {
    static let shared = FinOKDeepLinkRouter()
    private let pendingKey = "finok.pendingDeepLink"

    private init() {}

    func handle(_ url: URL) {
        guard url.scheme?.lowercased() == "finok" else { return }
        UserDefaults.standard.set(url.absoluteString, forKey: pendingKey)
        NotificationCenter.default.post(name: .finOKDeepLink, object: url)
    }

    func takePendingURL() -> String? {
        let value = UserDefaults.standard.string(forKey: pendingKey)
        UserDefaults.standard.removeObject(forKey: pendingKey)
        return value
    }
}

@objc(FinOKWidgetBridge)
public final class FinOKWidgetBridgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FinOKWidgetBridgePlugin"
    public let jsName = "FinOKWidgetBridge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "writeSnapshot", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "configureRemoteUpdates", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getPendingDeepLink", returnType: CAPPluginReturnPromise),
    ]
    private var deepLinkObserver: NSObjectProtocol?

    public override func load() {
        deepLinkObserver = NotificationCenter.default.addObserver(
            forName: .finOKDeepLink,
            object: nil,
            queue: .main
        ) { [weak self] notification in
            guard let url = notification.object as? URL else { return }
            UserDefaults.standard.removeObject(forKey: "finok.pendingDeepLink")
            self?.notifyListeners("deepLink", data: ["url": url.absoluteString])
        }
    }

    deinit {
        if let deepLinkObserver { NotificationCenter.default.removeObserver(deepLinkObserver) }
    }

    @objc public func writeSnapshot(_ call: CAPPluginCall) {
        guard let rawSnapshot = call.getString("snapshot"), let data = rawSnapshot.data(using: .utf8) else {
            call.reject("Missing widget snapshot")
            return
        }
        do {
            try FinOKWidgetSnapshotStore.write(data)
            WidgetCenter.shared.reloadTimelines(ofKind: FinOKWidgetShared.todayWidgetKind)
            WidgetCenter.shared.reloadTimelines(ofKind: FinOKWidgetShared.accountsWidgetKind)
            call.resolve(["written": true])
        } catch {
            call.reject("Widget snapshot could not be saved")
        }
    }

    @objc public func configureRemoteUpdates(_ call: CAPPluginCall) {
        guard let syncKey = call.getString("syncKey"), let apiBaseURL = call.getString("apiBaseURL") else {
            call.reject("Missing widget update configuration")
            return
        }
        Task {
            do {
                try await FinOKWidgetRemoteUpdates.configure(syncKey: syncKey, apiBaseURL: apiBaseURL)
                call.resolve(["configured": true])
            } catch {
                call.reject("Widget remote updates could not be configured")
            }
        }
    }

    @objc public func getPendingDeepLink(_ call: CAPPluginCall) {
        if let url = FinOKDeepLinkRouter.shared.takePendingURL() {
            call.resolve(["url": url])
        } else {
            call.resolve()
        }
    }
}
