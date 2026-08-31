import Foundation
import SwiftUI
import WidgetKit

struct FinOKWidgetEntry: TimelineEntry {
    let date: Date
    let snapshot: FinOKWidgetSnapshot
}

enum FinOKWidgetSupport {
    static let background = Color(red: 28 / 255, green: 28 / 255, blue: 30 / 255)
    static let accent = Color(red: 139 / 255, green: 92 / 255, blue: 246 / 255)
    static let expense = Color(red: 1, green: 69 / 255, blue: 58 / 255)
    static let secondary = Color.white.opacity(0.55)

    static func currentSnapshot(now: Date = Date()) -> FinOKWidgetSnapshot {
        guard let snapshot = FinOKWidgetSnapshotStore.read() else { return .empty(now: now) }
        if snapshot.localDate == FinOKWidgetSnapshotStore.localDate(now) { return snapshot }
        return FinOKWidgetSnapshot(
            version: snapshot.version,
            generatedAt: snapshot.generatedAt,
            localDate: FinOKWidgetSnapshotStore.localDate(now),
            todayExpenses: [],
            accounts: snapshot.accounts
        )
    }

    static func timeline(for snapshot: FinOKWidgetSnapshot, now: Date = Date()) -> Timeline<FinOKWidgetEntry> {
        Timeline(entries: [FinOKWidgetEntry(date: now, snapshot: snapshot)], policy: .after(nextRefresh(after: now)))
    }

    /// WidgetKit may defer timeline work. Hourly is deliberately only a fallback
    /// for iOS versions without WidgetKit push; midnight always wins so "Сегодня"
    /// never preserves yesterday's expenses.
    static func nextRefresh(after now: Date) -> Date {
        min(now.addingTimeInterval(60 * 60), FinOKWidgetSnapshotStore.nextLocalMidnight(after: now))
    }

    static func amount(_ amount: Double) -> String {
        let formatter = NumberFormatter()
        formatter.locale = Locale(identifier: "ru_RU")
        formatter.numberStyle = .decimal
        formatter.usesGroupingSeparator = true
        formatter.minimumFractionDigits = 0
        formatter.maximumFractionDigits = 2
        return formatter.string(from: NSNumber(value: amount)) ?? String(format: "%.2f", amount)
    }

    static func currencySymbol(_ currency: String) -> String {
        let formatter = NumberFormatter()
        formatter.locale = Locale(identifier: "ru_RU")
        formatter.numberStyle = .currency
        formatter.currencyCode = currency
        return formatter.currencySymbol.isEmpty ? currency : formatter.currencySymbol
    }

    static func icon(_ value: String, fallback: String) -> String {
        let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? fallback : String(trimmed.prefix(4))
    }

    static func color(hex: String?) -> Color {
        guard let hex else { return accent.opacity(0.22) }
        let normalized = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        guard normalized.count == 6, let value = UInt64(normalized, radix: 16) else { return accent.opacity(0.22) }
        return Color(
            red: Double((value >> 16) & 0xff) / 255,
            green: Double((value >> 8) & 0xff) / 255,
            blue: Double(value & 0xff) / 255
        ).opacity(0.24)
    }
}

struct FinOKMoneyValue: View {
    let amount: Double
    let currency: String
    let color: Color
    var expense = false

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 3) {
            Text("\(expense || amount < 0 ? "−" : "")\(FinOKWidgetSupport.amount(abs(amount)))")
                .font(.system(size: 12, weight: .semibold, design: .rounded))
                .foregroundStyle(color)
                .lineLimit(1)
                .minimumScaleFactor(0.68)
            Text(FinOKWidgetSupport.currencySymbol(currency))
                .font(.system(size: 9, weight: .medium, design: .rounded))
                .foregroundStyle(FinOKWidgetSupport.secondary)
                .lineLimit(1)
        }
        .privacySensitive()
    }
}

struct FinOKWidgetBackground: ViewModifier {
    func body(content: Content) -> some View {
        content.containerBackground(FinOKWidgetSupport.background, for: .widget)
    }
}
