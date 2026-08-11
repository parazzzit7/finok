import { FinanceState } from "./types";
import { migrateAccount } from "./accountTypes";

export const BACKUP_VERSION = 1;
export type BackupMode = "replace" | "merge";
export type FinanceBackup = {
  version: 1;
  exportedAt: string;
  accounts: FinanceState["accounts"];
  operations: FinanceState["transactions"];
  investments: FinanceState["portfolio"];
  budgets: FinanceState["budgets"];
  goals: FinanceState["goals"];
  forecasts: FinanceState["forecasts"];
  products: FinanceState["products"];
  categories: FinanceState["categories"];
  exchangeRates: FinanceState["exchangeRates"];
  auditEvents?: FinanceState["auditEvents"];
  adjustments?: FinanceState["adjustments"];
  reconciliations?: FinanceState["reconciliations"];
  categorizationRules?: FinanceState["categorizationRules"];
  scenarios?: FinanceState["scenarios"];
  chatMessages?: NonNullable<FinanceState["chatMessages"]>;
  events?: NonNullable<FinanceState["events"]>;
  importBatches?: NonNullable<FinanceState["importBatches"]>;
  localPatterns?: NonNullable<FinanceState["localPatterns"]>;
  categoryLearning?: NonNullable<FinanceState["categoryLearning"]>;
  operationDrafts?: NonNullable<FinanceState["operationDrafts"]>;
  settings: Pick<FinanceState, "hiddenDashboardWidgets" | "showArchivedData" | "baseCurrency" | "reserveAccountIds" | "chatDefaults"|"eventAccountingMode"|"dashboardSections"|"calendarSettings"|"aiSettings"> & Partial<Pick<FinanceState,"dataMode"|"onboardingCompleted"|"accountTypeDefinitions"|"simplifiedAccountTypes"|"draftReminderDays"|"lastDigestViewedAt"|"lastActiveAt"|"seenDigestItemIds"|"changeDigestPreferences">>;
};

type ValidationResult = { ok: true; backup: FinanceBackup } | { ok: false; errors: string[] };
const collections = ["accounts", "operations", "investments", "budgets", "goals", "forecasts", "products", "categories", "exchangeRates"] as const;

export function createBackup(state: FinanceState): FinanceBackup {
  return { version: 1, exportedAt: new Date().toISOString(), accounts: state.accounts, operations: state.transactions, investments: state.portfolio, budgets: state.budgets, goals: state.goals, forecasts: state.forecasts, products: state.products, categories: state.categories, exchangeRates: state.exchangeRates, auditEvents: state.auditEvents, adjustments:state.adjustments, reconciliations:state.reconciliations,categorizationRules:state.categorizationRules,scenarios:state.scenarios,chatMessages:state.chatMessages??[],events:state.events??[],importBatches:state.importBatches??[],localPatterns:state.localPatterns??[],categoryLearning:state.categoryLearning??[],operationDrafts:state.operationDrafts??[], settings: { hiddenDashboardWidgets: state.hiddenDashboardWidgets, showArchivedData: state.showArchivedData, baseCurrency: state.baseCurrency, reserveAccountIds: state.reserveAccountIds, chatDefaults: state.chatDefaults,eventAccountingMode:state.eventAccountingMode??"by_operations",dashboardSections:state.dashboardSections,calendarSettings:state.calendarSettings,aiSettings:state.aiSettings,dataMode:state.dataMode,onboardingCompleted:state.onboardingCompleted,accountTypeDefinitions:state.accountTypeDefinitions,simplifiedAccountTypes:state.simplifiedAccountTypes,draftReminderDays:state.draftReminderDays,lastDigestViewedAt:state.lastDigestViewedAt,lastActiveAt:state.lastActiveAt,seenDigestItemIds:state.seenDigestItemIds,changeDigestPreferences:state.changeDigestPreferences } };
}

export function validateBackup(input: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isRecord(input)) return { ok: false, errors: ["Корень файла должен быть JSON-объектом."] };
  if (input.version !== BACKUP_VERSION) errors.push(`Неподдерживаемая версия: ${String(input.version)}. Ожидается версия ${BACKUP_VERSION}.`);
  if (typeof input.exportedAt !== "string" || Number.isNaN(Date.parse(input.exportedAt))) errors.push("Поле exportedAt содержит некорректную дату.");
  for (const key of collections) if (!Array.isArray(input[key])) errors.push(`Поле ${key} должно быть массивом.`);
  if (!isRecord(input.settings)) errors.push("Поле settings должно быть объектом.");
  if (errors.length) return { ok: false, errors };
  const backup = input as unknown as FinanceBackup;
  validateEntities(backup.accounts, "accounts", ["id", "name", "currency", "type", "icon"], errors, ["initialBalance"]);
  validateEntities(backup.operations, "operations", ["id", "type", "accountId", "date"], errors, ["amount"]);
  validateEntities(backup.investments, "investments", ["id", "name", "assetType", "purchaseAccountId", "purchaseDate"], errors, ["purchaseAmount", "purchaseCommission"]);
  validateEntities(backup.budgets, "budgets", ["id", "categoryId", "month"], errors, ["limit"]);
  validateEntities(backup.goals, "goals", ["id", "name", "accountId"], errors, ["targetAmount"]);
  validateEntities(backup.forecasts, "forecasts", ["id", "type", "accountId", "startDate"], errors, ["amount"]);
  validateEntities(backup.products, "products", ["id", "name", "type", "currency", "startDate"], errors, ["principal", "annualRate"]);
  validateEntities(backup.categories, "categories", ["id", "name", "type"], errors);
  validateEntities(backup.exchangeRates, "exchangeRates", ["id", "currency", "date"], errors, ["rateToRub"]);
  if (backup.auditEvents !== undefined) validateEntities(backup.auditEvents, "auditEvents", ["id", "entityType", "entityId", "action", "createdAt"], errors);
  if(backup.adjustments!==undefined)validateEntities(backup.adjustments,"adjustments",["id","accountId","currency","date","createdAt"],errors,["actualBalance","calculatedBalance","amount","exchangeRate","baseAmount"]);
  if(backup.reconciliations!==undefined)validateEntities(backup.reconciliations,"reconciliations",["id","accountId","date","status","createdAt"],errors,["actualBalance","calculatedBalance","difference"]);
  if(backup.categorizationRules!==undefined)validateEntities(backup.categorizationRules,"categorizationRules",["id","name","categoryId"],errors,["priority"]);
  if(backup.scenarios!==undefined)validateEntities(backup.scenarios,"scenarios",["id","name","kind","createdAt"],errors);
  if(backup.events!==undefined)validateEntities(backup.events,"events",["id","name","date","status","createdAt"],errors);
  if(backup.importBatches!==undefined)validateEntities(backup.importBatches,"importBatches",["id","fileName","fileHash","createdAt","status","backupKey"],errors,["duplicateCount","errorCount"]);
  if(backup.localPatterns!==undefined)validateEntities(backup.localPatterns,"localPatterns",["id","kind","key","value","updatedAt"],errors,["uses"]);
  if(backup.categoryLearning!==undefined)validateEntities(backup.categoryLearning,"categoryLearning",["id","sourceText","normalizedSource","type","targetCategoryId","updatedAt"],errors,["uses"]);
  if(backup.operationDrafts!==undefined)validateEntities(backup.operationDrafts,"operationDrafts",["id","source","status","createdAt","updatedAt"],errors);
  if (!Array.isArray(backup.settings.hiddenDashboardWidgets) || typeof backup.settings.showArchivedData !== "boolean" || typeof backup.settings.baseCurrency !== "string" || !Array.isArray(backup.settings.reserveAccountIds)) errors.push("Настройки имеют некорректную структуру.");
  if (backup.settings.chatDefaults !== undefined && (typeof backup.settings.chatDefaults.currency !== "string" || (backup.settings.chatDefaults.accountId !== undefined && typeof backup.settings.chatDefaults.accountId !== "string") || (backup.settings.chatDefaults.mode!==undefined&&!(["auto","local","economy","premium"] as string[]).includes(backup.settings.chatDefaults.mode)))) errors.push("Настройки чата имеют некорректную структуру.");
  if(backup.settings.aiSettings!==undefined&&(!(["free","plus"] as string[]).includes(backup.settings.aiSettings.plan)||typeof backup.settings.aiSettings.localPatternLearning!=="boolean"||typeof backup.settings.aiSettings.cloudProcessingConsent!=="boolean"))errors.push("Настройки AI имеют некорректную структуру.");
  if(backup.settings.eventAccountingMode!==undefined&&!(["as_event","by_operations"] as string[]).includes(backup.settings.eventAccountingMode))errors.push("Некорректный режим учёта событий.");
  const accountIds = new Set(backup.accounts.map(item => item.id));
  const categoryIds = new Set(backup.categories.map(item=>item.id));
  backup.operations.forEach((item, index) => { if (!accountIds.has(item.accountId)) errors.push(`operations[${index}] ссылается на отсутствующий счёт ${item.accountId}.`);if(item.destinationAccountId&&!accountIds.has(item.destinationAccountId))errors.push(`operations[${index}] содержит отсутствующий счёт назначения.`);if(item.categoryId&&!categoryIds.has(item.categoryId))errors.push(`operations[${index}] содержит отсутствующую категорию.`);if(item.parts!==undefined){if(!Array.isArray(item.parts))errors.push(`operations[${index}].parts должен быть массивом.`);else{validateEntities(item.parts,`operations[${index}].parts`,["id","accountId","currency","direction"],errors,["amount","exchangeRate","baseAmount"]);item.parts.forEach(part=>{if(!accountIds.has(part.accountId))errors.push(`operations[${index}].parts содержит отсутствующий счёт.`)})}}if(item.allocations!==undefined){if(!Array.isArray(item.allocations))errors.push(`operations[${index}].allocations должен быть массивом.`);else{validateEntities(item.allocations,`operations[${index}].allocations`,["id","categoryId","currency"],errors,["amount","exchangeRate","baseAmount"]);item.allocations.forEach(allocation=>{if(!categoryIds.has(allocation.categoryId))errors.push(`operations[${index}].allocations содержит отсутствующую категорию.`)});const total=item.allocations.reduce((sum,allocation)=>sum+allocation.amount,0);if(Math.abs(total-item.amount)>.000001)errors.push(`operations[${index}].allocations не совпадает с суммой операции.`)}} });
  const expenses=new Map(backup.operations.filter(item=>item.type==="expense").map(item=>[item.id,item]));
  const reimbursementTotals=new Map<string,number>();
  backup.operations.forEach((item,index)=>{if(item.type!=="reimbursement")return;if(!item.linkedExpenseId||!expenses.has(item.linkedExpenseId))errors.push(`operations[${index}] содержит возмещение без исходного расхода.`);else if(item.recordStatus!=="cancelled")reimbursementTotals.set(item.linkedExpenseId,(reimbursementTotals.get(item.linkedExpenseId)??0)+(item.baseAmount??item.amount))});
  reimbursementTotals.forEach((amount,id)=>{const expense=expenses.get(id);if(expense&&amount>(expense.baseAmount??expense.amount)+0.000001)errors.push(`Возмещения по расходу ${id} превышают исходную сумму.`)});
  const eventIds=new Set((backup.events??[]).map(item=>item.id));backup.operations.forEach((item,index)=>{if(item.eventId&&!eventIds.has(item.eventId))errors.push(`operations[${index}] ссылается на отсутствующее событие.`);if(item.eventId&&item.type!=="income"&&item.type!=="expense")errors.push(`operations[${index}] имеет недопустимый тип для события.`)});
  backup.goals.forEach((item, index) => { if (!accountIds.has(item.accountId)) errors.push(`goals[${index}] ссылается на отсутствующий счёт ${item.accountId}.`); });
  backup.forecasts.forEach((item,index)=>{if(!accountIds.has(item.accountId))errors.push(`forecasts[${index}] ссылается на отсутствующий счёт.`);if(item.categoryId&&!categoryIds.has(item.categoryId))errors.push(`forecasts[${index}] содержит отсутствующую категорию.`)});
  backup.budgets.forEach((item,index)=>{if(!categoryIds.has(item.categoryId))errors.push(`budgets[${index}] содержит отсутствующую категорию.`)});
  backup.investments.forEach((item,index)=>{if(!accountIds.has(item.purchaseAccountId))errors.push(`investments[${index}] содержит отсутствующий счёт покупки.`);if(item.exchangeId&&!(["MOEX","SPB","NYSE","NASDAQ","LSE","EURONEXT","XETRA","HKEX","SSE","SZSE","TSE_JPX"] as string[]).includes(item.exchangeId))errors.push(`investments[${index}] содержит неизвестную биржу.`);if(item.quoteProvider&&!(["auto","t-invest","moex"] as string[]).includes(item.quoteProvider))errors.push(`investments[${index}] содержит неизвестный источник котировок.`);if(item.sales!==undefined){if(!Array.isArray(item.sales))errors.push(`investments[${index}].sales должен быть массивом.`);else{validateEntities(item.sales,`investments[${index}].sales`,["id","currency","commissionCurrency","accountId","date"],errors,["amount","commission","exchangeRate","commissionExchangeRate","accountExchangeRate","accountAmount","baseAmount"]);item.sales.forEach(sale=>{if(!accountIds.has(sale.accountId))errors.push(`investments[${index}].sales содержит отсутствующий счёт.`)})}}});
  backup.products.forEach((item,index)=>{if(item.accountId&&!accountIds.has(item.accountId))errors.push(`products[${index}] содержит отсутствующий связанный счёт.`);if(item.events!==undefined){if(!Array.isArray(item.events))errors.push(`products[${index}].events должен быть массивом.`);else validateEntities(item.events,`products[${index}].events`,["id","type","date"],errors,["amount","principalAmount","interestAmount"])}});
  backup.adjustments?.forEach((item,index)=>{if(!accountIds.has(item.accountId))errors.push(`adjustments[${index}] ссылается на отсутствующий счёт.`)});
  backup.reconciliations?.forEach((item,index)=>{if(!accountIds.has(item.accountId))errors.push(`reconciliations[${index}] ссылается на отсутствующий счёт.`)});
  return errors.length ? { ok: false, errors } : { ok: true, backup };
}

export function backupToState(backup: FinanceBackup): FinanceState {
  return { stateSchemaVersion:9,dataMode:backup.settings.dataMode??"user",onboardingCompleted:backup.settings.onboardingCompleted??true,accounts: backup.accounts.map(migrateAccount), transactions: backup.operations, portfolio: backup.investments, budgets: backup.budgets, goals: backup.goals, forecasts: backup.forecasts, products: backup.products, categories: backup.categories, exchangeRates: backup.exchangeRates, auditEvents: backup.auditEvents ?? [], adjustments:backup.adjustments??[],reconciliations:backup.reconciliations??[],categorizationRules:backup.categorizationRules??[],scenarios:backup.scenarios??[],chatMessages:backup.chatMessages??[],events:backup.events??[],importBatches:backup.importBatches??[],localPatterns:backup.localPatterns??[],categoryLearning:backup.categoryLearning??[],operationDrafts:backup.operationDrafts??[], ...backup.settings };
}

export function mergeBackup(current: FinanceState, backup: FinanceBackup): FinanceState {
  const incoming=backupToState(backup);
  return { ...current, accounts: mergeById(current.accounts,incoming.accounts), transactions: mergeById(current.transactions,incoming.transactions), portfolio: mergeById(current.portfolio,incoming.portfolio), budgets: mergeById(current.budgets,incoming.budgets), goals: mergeById(current.goals,incoming.goals), forecasts: mergeById(current.forecasts,incoming.forecasts), products: mergeById(current.products,incoming.products), categories: mergeById(current.categories,incoming.categories), exchangeRates: mergeById(current.exchangeRates,incoming.exchangeRates), auditEvents: mergeById(current.auditEvents??[],incoming.auditEvents??[]),adjustments:mergeById(current.adjustments??[],incoming.adjustments??[]),reconciliations:mergeById(current.reconciliations??[],incoming.reconciliations??[]),categorizationRules:mergeById(current.categorizationRules??[],incoming.categorizationRules??[]),scenarios:mergeById(current.scenarios??[],incoming.scenarios??[]),chatMessages:mergeById(current.chatMessages??[],incoming.chatMessages??[]),events:mergeById(current.events??[],incoming.events??[]),importBatches:mergeById(current.importBatches??[],incoming.importBatches??[]),localPatterns:mergeById(current.localPatterns??[],incoming.localPatterns??[]),categoryLearning:mergeById(current.categoryLearning??[],incoming.categoryLearning??[]),operationDrafts:mergeById(current.operationDrafts??[],incoming.operationDrafts??[]) };
}

export function backupPreview(current: FinanceState, backup: FinanceBackup) {
  const state=backupToState(backup);const keys:[keyof Pick<FinanceState,"accounts"|"transactions"|"portfolio"|"budgets"|"goals"|"forecasts"|"products"|"categories"|"exchangeRates">,string][]=[["accounts","Счета"],["transactions","Операции"],["portfolio","Инвестиции"],["budgets","Бюджеты"],["goals","Цели"],["forecasts","Прогнозы"],["products","Продукты"],["categories","Категории"],["exchangeRates","Курсы"]];
  const result:{key:string;label:string;count:number;conflicts:number}[]=keys.map(([key,label])=>{const existing=new Set((current[key] as Array<{id:string}>).map(item=>item.id));const items=state[key] as Array<{id:string}>;return{key,label,count:items.length,conflicts:items.filter(item=>existing.has(item.id)).length}});for(const [key,label] of [["adjustments","Корректировки"],["reconciliations","Сверки"]] as const){const existing=new Set((current[key]??[]).map(item=>item.id));const items=state[key]??[];result.push({key,label,count:items.length,conflicts:items.filter(item=>existing.has(item.id)).length})}return result;
}

function mergeById<T extends {id:string}>(current:T[],incoming:T[]){const map=new Map(current.map(item=>[item.id,item]));incoming.forEach(item=>map.set(item.id,item));return Array.from(map.values())}
function isRecord(value:unknown):value is Record<string,unknown>{return typeof value==="object"&&value!==null&&!Array.isArray(value)}
function validateEntities(items:unknown[],key:string,stringFields:string[],errors:string[],numberFields:string[]=[]){const ids=new Set<string>();items.forEach((item,index)=>{if(!isRecord(item)){errors.push(`${key}[${index}] должен быть объектом.`);return}for(const field of stringFields)if(typeof item[field]!=="string"||!item[field])errors.push(`${key}[${index}].${field} должно быть непустой строкой.`);for(const field of numberFields)if(typeof item[field]!=="number"||!Number.isFinite(item[field]))errors.push(`${key}[${index}].${field} должно быть конечным числом.`);if(typeof item.id==="string"){if(ids.has(item.id))errors.push(`${key} содержит повторяющийся id ${item.id}.`);ids.add(item.id)}})}
