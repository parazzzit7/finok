import SwiftUI
import WidgetKit

struct FinOKTodayProvider: TimelineProvider {
    func placeholder(in context: Context) -> FinOKWidgetEntry {
        FinOKWidgetEntry(date: Date(), snapshot: .previewExpenses)
    }

    func getSnapshot(in context: Context, completion: @escaping (FinOKWidgetEntry) -> Void) {
        completion(FinOKWidgetEntry(date: Date(), snapshot: context.isPreview ? .previewExpenses : FinOKWidgetSupport.currentSnapshot()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<FinOKWidgetEntry>) -> Void) {
        Task {
            let snapshot = await FinOKWidgetRemoteUpdates.refreshSnapshot() ?? FinOKWidgetSupport.currentSnapshot()
            completion(FinOKWidgetSupport.timeline(for: snapshot))
        }
    }
}

struct FinOKTodayWidgetView: View {
    let entry: FinOKWidgetEntry

    var body: some View {
        VStack(spacing: 5) {
            Text(LocalizedStringKey("today_title"))
                .font(.system(size: 13, weight: .semibold, design: .rounded))
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity, alignment: .center)
            Divider().overlay(Color.white.opacity(0.13))
            if entry.snapshot.todayExpenses.isEmpty {
                Spacer(minLength: 0)
                Text(LocalizedStringKey("today_empty"))
                    .font(.system(size: 12, weight: .medium, design: .rounded))
                    .foregroundStyle(FinOKWidgetSupport.secondary)
                    .multilineTextAlignment(.center)
                Spacer(minLength: 0)
            } else {
                ForEach(entry.snapshot.todayExpenses.prefix(3)) { expense in
                    HStack(spacing: 7) {
                        Text(FinOKWidgetSupport.icon(expense.categoryIcon, fallback: "🧾"))
                            .font(.system(size: 13))
                            .frame(width: 24, height: 24)
                            .background(FinOKWidgetSupport.color(hex: expense.categoryColor), in: Circle())
                        Text(expense.categoryName)
                            .font(.system(size: 11, weight: .medium, design: .rounded))
                            .foregroundStyle(.white)
                            .lineLimit(1)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        FinOKMoneyValue(amount: expense.amount, currency: expense.currency, color: FinOKWidgetSupport.expense, expense: true)
                    }
                    .frame(maxHeight: .infinity)
                }
            }
        }
        .padding(.horizontal, 15)
        .padding(.vertical, 14)
        .modifier(FinOKWidgetBackground())
        .widgetURL(URL(string: "finok://operations?date=today"))
    }
}

struct FinOKTodayWidget: Widget {
    let kind = FinOKWidgetShared.todayWidgetKind

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: FinOKTodayProvider()) { entry in
            FinOKTodayWidgetView(entry: entry)
        }
        .configurationDisplayName(Text("today_widget_name"))
        .description(Text("today_widget_description"))
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
    }
}

@available(iOS 26.0, *)
struct FinOKTodayRemoteWidget: Widget {
    let kind = FinOKWidgetShared.todayWidgetKind

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: FinOKTodayProvider()) { entry in
            FinOKTodayWidgetView(entry: entry)
        }
        .configurationDisplayName(Text("today_widget_name"))
        .description(Text("today_widget_description"))
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
        .pushHandler(FinOKWidgetPushHandler.self)
    }
}

struct FinOKTodayWidgetPreviews: PreviewProvider {
    static var previews: some View {
        Group {
            FinOKTodayWidgetView(entry: FinOKWidgetEntry(date: Date(), snapshot: .previewExpenses))
                .previewContext(WidgetPreviewContext(family: .systemSmall))
                .previewDisplayName("3 расхода")
            FinOKTodayWidgetView(entry: FinOKWidgetEntry(date: Date(), snapshot: .empty()))
                .previewContext(WidgetPreviewContext(family: .systemSmall))
                .previewDisplayName("Пусто")
            FinOKTodayWidgetView(entry: FinOKWidgetEntry(date: Date(), snapshot: .previewLongExpense))
                .previewContext(WidgetPreviewContext(family: .systemSmall))
                .previewDisplayName("Длинные значения")
        }
    }
}
