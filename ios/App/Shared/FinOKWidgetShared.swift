import Foundation

enum FinOKWidgetShared {
    static let appGroupIdentifier = "group.app.finok.mobile.widgets"
    static let snapshotFileName = "finok-widget-snapshot.json"
    static let supportedVersion = 1
    static let todayWidgetKind = "FinOKTodayWidget"
    static let accountsWidgetKind = "FinOKAccountsWidget"
}

struct FinOKWidgetExpense: Codable, Hashable, Identifiable {
    let id: String
    let categoryName: String
    let categoryIcon: String
    let categoryColor: String?
    let amount: Double
    let currency: String
}

struct FinOKWidgetAccount: Codable, Hashable, Identifiable {
    let id: String
    let name: String
    let icon: String
    let displayBalance: Double
    let currency: String
    let sortOrder: Int
    let active: Bool
}

struct FinOKWidgetSnapshot: Codable, Hashable {
    let version: Int
    let generatedAt: String
    let localDate: String
    let todayExpenses: [FinOKWidgetExpense]
    let accounts: [FinOKWidgetAccount]

    static func empty(now: Date = Date()) -> FinOKWidgetSnapshot {
        FinOKWidgetSnapshot(
            version: FinOKWidgetShared.supportedVersion,
            generatedAt: ISO8601DateFormatter().string(from: now),
            localDate: FinOKWidgetSnapshotStore.localDate(now),
            todayExpenses: [],
            accounts: []
        )
    }
}

enum FinOKWidgetSnapshotStoreError: Error {
    case appGroupUnavailable
    case unsupportedVersion
}

enum FinOKWidgetSnapshotStore {
    static func containerURL() -> URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: FinOKWidgetShared.appGroupIdentifier)
    }

    static func snapshotURL() -> URL? {
        containerURL()?.appendingPathComponent(FinOKWidgetShared.snapshotFileName, isDirectory: false)
    }

    static func decode(_ data: Data) throws -> FinOKWidgetSnapshot {
        let snapshot = try JSONDecoder().decode(FinOKWidgetSnapshot.self, from: data)
        guard snapshot.version == FinOKWidgetShared.supportedVersion else {
            throw FinOKWidgetSnapshotStoreError.unsupportedVersion
        }
        return snapshot
    }

    static func write(_ data: Data) throws {
        _ = try decode(data)
        guard let url = snapshotURL() else { throw FinOKWidgetSnapshotStoreError.appGroupUnavailable }
        try data.write(to: url, options: [.atomic])
    }

    static func read() -> FinOKWidgetSnapshot? {
        guard let url = snapshotURL(), let data = try? Data(contentsOf: url) else { return nil }
        return try? decode(data)
    }

    static func localDate(_ date: Date = Date()) -> String {
        let formatter = DateFormatter()
        formatter.calendar = .autoupdatingCurrent
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = .autoupdatingCurrent
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: date)
    }

    static func nextLocalMidnight(after date: Date = Date()) -> Date {
        let calendar = Calendar.autoupdatingCurrent
        let start = calendar.startOfDay(for: date)
        return calendar.date(byAdding: .day, value: 1, to: start) ?? date.addingTimeInterval(60 * 60 * 24)
    }
}
