import { FinanceState } from "./types";
import { defaultDashboardSections } from "./dashboardSections";
import { DEFAULT_CALENDAR_SETTINGS } from "./calendarSettings";
import { DEFAULT_ACCOUNT_TYPE_DEFINITIONS } from "./accountTypes";
import { todayDateOnly } from "./dateOnly";

const today = todayDateOnly();
const month = today.slice(0, 7);

export const defaultCategories: FinanceState["categories"] = [
  { id: "salary", name: "Зарплата", type: "income", icon: "💼", color: "#00A884" },
  { id: "food", name: "Еда", type: "expense", icon: "🍔", color: "#6D5DFC" },
  { id: "transport", name: "Транспорт", type: "expense", icon: "🚕", color: "#4C9AFF" },
  { id: "home", name: "Дом", type: "expense", icon: "🏠", color: "#FF9F43" },
  { id: "fun", name: "Развлечения", type: "expense", icon: "🎮", color: "#9B59B6" }
];

export const emptyState: FinanceState = {
  stateSchemaVersion: 13,
  dataMode: "uninitialized",
  onboardingCompleted: false,
  accounts: [],
  accountTypeDefinitions: DEFAULT_ACCOUNT_TYPE_DEFINITIONS,
  simplifiedAccountTypes: false,
  categories: defaultCategories,
  transactions: [],
  budgets: [],
  forecasts: [],
  products: [],
  portfolio: [],
  goals: [],
  hiddenDashboardWidgets: [],
  showArchivedData: true,
  accountRecentOperationsLimit: 3,
  baseCurrency: "RUB",
  exchangeRates: [],
  reserveAccountIds: [],
  auditEvents: [],
  adjustments: [],
  reconciliations: [],
  categorizationRules: [],
  scenarios: [],
  financialScenarios: [],
  chatMessages: [],
  chatDefaults: { currency: "RUB", mode: "auto" },
  events: [],
  eventAccountingMode: "by_operations",
  dashboardSections: defaultDashboardSections(),
  calendarSettings: DEFAULT_CALENDAR_SETTINGS,
  importBatches: [],
  localPatterns: [],
  aiSettings: { plan: "free", localPatternLearning: true, cloudProcessingConsent: false }
  ,reviewItems: []
  ,notificationPreferences: {enabled:true,daysBefore:[1,3],onDueDate:true,onOverdue:true,onRateChange:true,onGraceEnd:true,onLimitThreshold:true,onInsufficientFunds:true}
  ,productNotificationPreferences: {}
  ,operationDrafts: []
  ,draftReminderDays: 1
  ,seenDigestItemIds: []
  ,changeDigestPreferences: {minimumAmount:5000,showRegularOperations:true,importantOnly:false,hiddenAccountIds:[]}
};

/** Isolated sample workspace. It is never merged into user data. */
export const seedState: FinanceState = {
  stateSchemaVersion: 13,
  dataMode: "demo",
  onboardingCompleted: true,
  accounts: [
    { id: "cash", name: "Наличные", type: "cash", currency: "RUB", initialBalance: 12000, icon: "💵" },
    { id: "card", name: "Основная карта", type: "debit_card", purpose:"everyday", currency: "RUB", initialBalance: 68000, icon: "💳" }
  ],
  accountTypeDefinitions: DEFAULT_ACCOUNT_TYPE_DEFINITIONS,
  simplifiedAccountTypes: false,
  categories: defaultCategories,
  transactions: [
    {
      id: "seed-1",
      type: "income",
      amount: 45000,
      accountId: "card",
      categoryId: "salary",
      date: today,
      comment: "Аванс"
    },
    {
      id: "seed-2",
      type: "expense",
      amount: 1250,
      accountId: "card",
      categoryId: "food",
      date: today,
      comment: "Продукты"
    }
  ],
  budgets: [{ id: "budget-food", categoryId: "food", limit: 18000, month }],
  forecasts: [
    {
      id: "forecast-salary",
      type: "income",
      repeat: "monthly",
      amount: 90000,
      accountId: "card",
      categoryId: "salary",
      startDate: `${month}-25`,
      comment: "Зарплата"
    },
    {
      id: "forecast-rent",
      type: "expense",
      repeat: "monthly",
      amount: 32000,
      accountId: "card",
      categoryId: "home",
      startDate: `${month}-05`,
      comment: "Аренда"
    }
  ],
  products: [],
  portfolio: [],
  goals: [],
  hiddenDashboardWidgets: [],
  showArchivedData: true,
  accountRecentOperationsLimit: 3,
  baseCurrency: "RUB",
  exchangeRates: [],
  reserveAccountIds: [],
  auditEvents: []
  ,adjustments: []
  ,reconciliations: []
  ,categorizationRules: []
  ,scenarios: []
  ,financialScenarios: []
  ,chatMessages: [{id:"hello",author:"system",text:"Напишите операцию одной фразой. Например: потратил 500 руб. с банковской карты на еду 20 июля",createdAt:new Date().toISOString()}]
  ,chatDefaults: { accountId: "card", currency: "RUB", mode:"auto" }
  ,events: []
  ,eventAccountingMode: "by_operations"
  ,dashboardSections:defaultDashboardSections()
  ,calendarSettings:DEFAULT_CALENDAR_SETTINGS
  ,importBatches:[]
  ,localPatterns:[]
  ,aiSettings:{plan:"free",localPatternLearning:true,cloudProcessingConsent:false}
  ,operationDrafts: []
  ,draftReminderDays: 1
  ,seenDigestItemIds: []
  ,changeDigestPreferences: {minimumAmount:5000,showRegularOperations:true,importantOnly:false,hiddenAccountIds:[]}
};
