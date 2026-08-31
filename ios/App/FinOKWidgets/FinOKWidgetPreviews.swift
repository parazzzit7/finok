import Foundation

extension FinOKWidgetSnapshot {
    static let previewExpenses = FinOKWidgetSnapshot(
        version: 1,
        generatedAt: "2026-08-29T12:00:00Z",
        localDate: FinOKWidgetSnapshotStore.localDate(),
        todayExpenses: [
            FinOKWidgetExpense(id: "1", categoryName: "Кафе", categoryIcon: "☕️", categoryColor: "#F97316", amount: 350, currency: "RUB"),
            FinOKWidgetExpense(id: "2", categoryName: "Транспорт", categoryIcon: "🚕", categoryColor: "#3B82F6", amount: 899, currency: "RUB"),
            FinOKWidgetExpense(id: "3", categoryName: "Еда", categoryIcon: "🛒", categoryColor: "#22C55E", amount: 2450.45, currency: "RUB"),
        ],
        accounts: []
    )

    static let previewLongExpense = FinOKWidgetSnapshot(
        version: 1,
        generatedAt: "2026-08-29T12:00:00Z",
        localDate: FinOKWidgetSnapshotStore.localDate(),
        todayExpenses: [
            FinOKWidgetExpense(id: "long", categoryName: "Очень длинная категория для крупной покупки", categoryIcon: "🛍️", categoryColor: "#A855F7", amount: 12345678.91, currency: "KZT")
        ],
        accounts: []
    )

    static let previewAccounts = FinOKWidgetSnapshot(
        version: 1,
        generatedAt: "2026-08-29T12:00:00Z",
        localDate: FinOKWidgetSnapshotStore.localDate(),
        todayExpenses: [],
        accounts: [
            FinOKWidgetAccount(id: "cash", name: "Наличные", icon: "💵", displayBalance: 12500, currency: "RUB", sortOrder: 0, active: true),
            FinOKWidgetAccount(id: "card", name: "Кредитка", icon: "💳", displayBalance: 8252, currency: "RUB", sortOrder: 1, active: true),
            FinOKWidgetAccount(id: "save", name: "Накопления", icon: "💰", displayBalance: 97000, currency: "RUB", sortOrder: 2, active: true),
        ]
    )

    static let previewLongAccounts = FinOKWidgetSnapshot(
        version: 1,
        generatedAt: "2026-08-29T12:00:00Z",
        localDate: FinOKWidgetSnapshotStore.localDate(),
        todayExpenses: [],
        accounts: [
            FinOKWidgetAccount(id: "long", name: "Очень длинное название счёта", icon: "🏦", displayBalance: 123456789.12, currency: "RUB", sortOrder: 0, active: true),
            FinOKWidgetAccount(id: "negative", name: "Минус", icon: "💳", displayBalance: -1250.5, currency: "USD", sortOrder: 1, active: true),
            FinOKWidgetAccount(id: "foreign", name: "Тенге", icon: "👛", displayBalance: 9876543, currency: "KZT", sortOrder: 2, active: true),
        ]
    )
}
