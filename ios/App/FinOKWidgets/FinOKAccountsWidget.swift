import AppIntents
import Foundation
import SwiftUI
import WidgetKit

struct FinOKAccountEntity: AppEntity, Identifiable {
    static let typeDisplayRepresentation = TypeDisplayRepresentation(name: "Счёт FinOK")
    static let defaultQuery = FinOKAccountQuery()

    let id: String
    let name: String
    let icon: String

    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(name)", subtitle: "\(icon)")
    }

    init(account: FinOKWidgetAccount) {
        id = account.id
        name = account.name
        icon = account.icon
    }
}

struct FinOKAccountQuery: EntityQuery {
    private var entities: [FinOKAccountEntity] {
        (FinOKWidgetSnapshotStore.read()?.accounts ?? [])
            .filter(\.active)
            .sorted { $0.sortOrder < $1.sortOrder }
            .map(FinOKAccountEntity.init)
    }

    func entities(for identifiers: [String]) async throws -> [FinOKAccountEntity] {
        let identifiers = Set(identifiers)
        return entities.filter { identifiers.contains($0.id) }
    }

    func suggestedEntities() async throws -> [FinOKAccountEntity] { entities }
}

struct FinOKAccountsIntent: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Счета FinOK"
    static let description = IntentDescription("Выберите до трёх счетов для виджета.")

    @Parameter(title: "Счёт 1") var account1: FinOKAccountEntity?
    @Parameter(title: "Счёт 2") var account2: FinOKAccountEntity?
    @Parameter(title: "Счёт 3") var account3: FinOKAccountEntity?

    init() {}
}

struct FinOKAccountsEntry: TimelineEntry {
    let date: Date
    let snapshot: FinOKWidgetSnapshot
    let accountIDs: [String]
}

struct FinOKAccountsProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> FinOKAccountsEntry {
        FinOKAccountsEntry(date: Date(), snapshot: .previewAccounts, accountIDs: ["cash", "card", "save"])
    }

    func snapshot(for configuration: FinOKAccountsIntent, in context: Context) async -> FinOKAccountsEntry {
        entry(for: configuration, snapshot: context.isPreview ? .previewAccounts : FinOKWidgetSupport.currentSnapshot())
    }

    func timeline(for configuration: FinOKAccountsIntent, in context: Context) async -> Timeline<FinOKAccountsEntry> {
        let now = Date()
        let snapshot = await FinOKWidgetRemoteUpdates.refreshSnapshot(now: now) ?? FinOKWidgetSupport.currentSnapshot(now: now)
        return Timeline(entries: [entry(for: configuration, snapshot: snapshot, now: now)], policy: .after(FinOKWidgetSupport.nextRefresh(after: now)))
    }

    private func entry(for configuration: FinOKAccountsIntent, snapshot: FinOKWidgetSnapshot, now: Date = Date()) -> FinOKAccountsEntry {
        let active = snapshot.accounts.filter(\.active).sorted { $0.sortOrder < $1.sortOrder }
        var ids: [String] = []
        for id in [configuration.account1?.id, configuration.account2?.id, configuration.account3?.id].compactMap({ $0 }) where active.contains(where: { $0.id == id }) && !ids.contains(id) {
            ids.append(id)
        }
        return FinOKAccountsEntry(date: now, snapshot: snapshot, accountIDs: Array(ids.prefix(3)))
    }
}

struct FinOKAccountsWidgetView: View {
    let entry: FinOKAccountsEntry

    private var accounts: [FinOKWidgetAccount] {
        entry.accountIDs.compactMap { id in entry.snapshot.accounts.first(where: { $0.id == id && $0.active }) }
    }

    var body: some View {
        VStack(spacing: 6) {
            if accounts.isEmpty {
                Spacer(minLength: 0)
                Text(LocalizedStringKey("accounts_empty"))
                    .font(.system(size: 12, weight: .medium, design: .rounded))
                    .foregroundStyle(FinOKWidgetSupport.secondary)
                Spacer(minLength: 0)
            } else {
                ForEach(accounts) { account in
                    Link(destination: accountURL(account.id)) {
                        HStack(alignment: .firstTextBaseline, spacing: 5) {
                            Text(FinOKWidgetSupport.icon(account.icon, fallback: "💳"))
                                .font(.system(size: 11))
                                .frame(width: 15)
                            Text(account.name)
                                .font(.system(size: 11, weight: .medium, design: .rounded))
                                .foregroundStyle(.white)
                                .lineLimit(1)
                                .truncationMode(.tail)
                            Spacer(minLength: 4)
                            FinOKMoneyValue(amount: account.displayBalance, currency: account.currency, color: FinOKWidgetSupport.accent)
                                .fixedSize(horizontal: true, vertical: false)
                                .layoutPriority(1)
                        }
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 15)
        .modifier(FinOKWidgetBackground())
        .widgetURL(URL(string: "finok://accounts"))
    }

    private func accountURL(_ id: String) -> URL {
        let escaped = id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? id
        return URL(string: "finok://account/\(escaped)") ?? URL(string: "finok://accounts")!
    }
}

struct FinOKAccountsWidget: Widget {
    let kind = FinOKWidgetShared.accountsWidgetKind

    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: kind, intent: FinOKAccountsIntent.self, provider: FinOKAccountsProvider()) { entry in
            FinOKAccountsWidgetView(entry: entry)
        }
        .configurationDisplayName(Text("accounts_widget_name"))
        .description(Text("accounts_widget_description"))
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
    }
}

@available(iOS 26.0, *)
struct FinOKAccountsRemoteWidget: Widget {
    let kind = FinOKWidgetShared.accountsWidgetKind

    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: kind, intent: FinOKAccountsIntent.self, provider: FinOKAccountsProvider()) { entry in
            FinOKAccountsWidgetView(entry: entry)
        }
        .configurationDisplayName(Text("accounts_widget_name"))
        .description(Text("accounts_widget_description"))
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
        .pushHandler(FinOKWidgetPushHandler.self)
    }
}

struct FinOKAccountsWidgetPreviews: PreviewProvider {
    static var previews: some View {
        Group {
            FinOKAccountsWidgetView(entry: FinOKAccountsEntry(date: Date(), snapshot: .previewAccounts, accountIDs: ["cash", "card", "save"]))
                .previewContext(WidgetPreviewContext(family: .systemSmall))
                .previewDisplayName("3 счёта")
            FinOKAccountsWidgetView(entry: FinOKAccountsEntry(date: Date(), snapshot: .empty(), accountIDs: []))
                .previewContext(WidgetPreviewContext(family: .systemSmall))
                .previewDisplayName("Пусто")
            FinOKAccountsWidgetView(entry: FinOKAccountsEntry(date: Date(), snapshot: .previewLongAccounts, accountIDs: ["long", "negative", "foreign"]))
                .previewContext(WidgetPreviewContext(family: .systemSmall))
                .previewDisplayName("Крайние значения")
        }
    }
}
