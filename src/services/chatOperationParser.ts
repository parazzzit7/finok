import { ChatContext, ChatParseResult, OperationIntent, PendingOperation } from "../types/operations";
import { resolveAccount } from "./accountResolver";
import { resolveAsset } from "./assetResolver";
import { resolveOperationDate } from "./dateResolver";
import { normalizeCurrency, normalizeText, parseNumberLike } from "./textUtils";
import { isCancellationText, isConfirmationText } from "./pendingOperationService";

const NUMBER_WORD = String.raw`(?:ноль|один|одна|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|одиннадцать|двенадцать|тринадцать|четырнадцать|пятнадцать|шестнадцать|семнадцать|восемнадцать|девятнадцать|двадцать|тридцать|сорок|пятьдесят|шестьдесят|семьдесят|восемьдесят|девяносто|сто|двести|триста|четыреста|пятьсот|шестьсот|семьсот|восемьсот|девятьсот|тысяч(?:а|и)?|миллион(?:а|ов)?)`;
const NUMBER_TOKEN = String.raw`(?:\d[\d\s]*(?:[,.]\d+)?|${NUMBER_WORD}(?:\s+${NUMBER_WORD}){0,5})`;

export function parseChatOperationMessage(text: string, pending: PendingOperation | null, context: ChatContext): ChatParseResult {
  const normalized = normalizeText(text);
  if (isCancellationText(normalized)) return emptyResult("cancel_operation");
  if (isConfirmationText(normalized)) return emptyResult("confirm_operation");

  const startsNew = /\b(новая операция|начать заново|другая операция)\b/.test(normalized);
  const intent = pending && !startsNew ? pending.intent : detectIntent(normalized);
  const fields = extractFields(normalized, intent, context);
  const correctedFields = {
    ...resolveExtractedIds(fields.extractedFields, context),
    ...extractCorrections(normalized, context),
    ...explicitDefaultOverrides(fields),
    ...defaultResolvedIds(fields.extractedFields, context)
  };

  return {
    action: startsNew || !pending ? "create_pending_operation" : "update_pending_operation",
    intent,
    extractedFields: fields.extractedFields,
    correctedFields,
    explicitlyMentionedFields: fields.explicitlyMentionedFields,
    confidence: fields.confidence
  };
}

function detectIntent(text: string): OperationIntent {
  if(/(возврат|вернули|кэшбэк)/.test(text))return "refund";
  if(/дивиденд/.test(text))return "dividend";
  if(/купон/.test(text))return "coupon";
  if(/(налог|ндфл)/.test(text))return "tax";
  if(/(погасил|платеж|платёж).*(кредит)/.test(text))return "loan_repayment";
  if(/(пополнил|пополнение).*(вклад|депозит)/.test(text))return "deposit_contribution";
  if(/(корректировк|скорректировал)/.test(text))return "adjustment";
  if (/(купил|купила|покупка|приобрел|приобрела).*(крипт|биткоин|bitcoin|btc|эфир|ethereum|eth|ton|тон)/.test(text)) return "crypto_buy";
  if (/(продал|продала).*(крипт|биткоин|bitcoin|btc|эфир|ethereum|eth|ton|тон)/.test(text)) return "crypto_sell";
  if (/(купил|купила|покупка|приобрел|приобрела).*(акци|облигац|фонд)/.test(text)) return "investment_buy";
  if (/(продал|продала).*(акци|облигац|фонд)/.test(text)) return "investment_sell";
  if (/(купил|купила|обменял|обменяла).*(\$|usd|доллар|€|eur|евро|юан|cny|тенге|kzt)/.test(text)) return "currency_buy";
  if (/(перевел|перевела|перевод|перекинул|перекинула)/.test(text)) return "transfer";
  if (/(снял|сняла|снятие).*(налич|банкомат)/.test(text)) return "cash_withdrawal";
  if (/(внес|внесла|положил|положила).*(налич|карт|счет|счёт)/.test(text)) return "cash_deposit";
  if (/(получил|получила|заработал|заработала|пришло|зачислили|доход|зарплат|аванс|пополн)/.test(text)) return "income";
  if (/(долг|одолжил|одолжила|занял|заняла)/.test(text)) return "debt";
  return "expense";
}

function extractFields(text: string, intent: OperationIntent, context: ChatContext) {
  const extractedFields: ChatParseResult["extractedFields"] = { comment: text };
  const explicitlyMentionedFields: string[] = ["comment"];
  const confidence: Record<string, number> = { comment: 0.6 };

  const date = resolveOperationDate(text, context.currentDate, true);
  if (date.status === "resolved") {
    extractedFields.operationDate = date.date;
    explicitlyMentionedFields.push("operationDate");
    confidence.operationDate = 0.95;
  } else {
    extractedFields.operationDate = formatLocalDate(context.currentDate);
    confidence.operationDate = 0.7;
  }

  const category = resolveCategory(text, context.categories, intent);
  if (category) {
    extractedFields.categoryName = category.name;
    explicitlyMentionedFields.push("categoryName");
    confidence.categoryName = 0.85;
  }

  const accountQuery = extractAccountQuery(text);
  const account = resolveAccount(accountQuery ?? text, context.accounts);
  if (account.status === "resolved") {
    extractedFields.accountName = account.account.name;
    explicitlyMentionedFields.push("accountName");
    confidence.accountName = 0.9;
  } else if(context.defaultAccountId) {
    const fallback=context.accounts.find(item=>item.id===context.defaultAccountId&&!item.archived);
    if(fallback){extractedFields.accountName=fallback.name;confidence.accountName=0.7}
  }

  const destinationQuery = extractDestinationAccountQuery(text);
  if (destinationQuery) {
    const destination = resolveAccount(destinationQuery, context.accounts);
    if (destination.status === "resolved") {
      extractedFields.destinationAccountName = destination.account.name;
      explicitlyMentionedFields.push("destinationAccountName");
      confidence.destinationAccountName = 0.9;
    }
  }

  if (isAssetIntent(intent)) {
    const assetQuery = extractAssetQuery(text, intent);
    const assetType = detectAssetType(text, intent);
    const asset = resolveAsset(assetQuery, context.knownAssets, assetType);
    if (asset.status === "resolved") {
      extractedFields.assetName = asset.asset.name;
      extractedFields.assetSymbol = asset.asset.symbol;
      extractedFields.assetType = asset.asset.assetType;
      explicitlyMentionedFields.push("assetName", "assetSymbol", "assetType");
      confidence.assetSymbol = 0.95;
    } else if (assetQuery) {
      extractedFields.assetName = assetQuery.toUpperCase();
      extractedFields.assetType = assetType;
      explicitlyMentionedFields.push("assetName", "assetType");
      confidence.assetName = 0.55;
    }

    const total = extractTotalAmount(text);
    if (total.amount !== undefined) {
      extractedFields.totalAmount = total.amount;
      explicitlyMentionedFields.push("totalAmount");
      confidence.totalAmount = 0.9;
    }
    if (total.currency) {
      extractedFields.currency = total.currency;
      explicitlyMentionedFields.push("currency");
      confidence.currency = 0.9;
    }
    const mentionedCurrency = detectCurrencyMention(text);
    if (!total.currency && mentionedCurrency) {
      extractedFields.currency = mentionedCurrency;
      explicitlyMentionedFields.push("currency");
      confidence.currency = 0.8;
    } else if(!total.currency&&!mentionedCurrency&&context.defaultCurrency) {
      extractedFields.currency=context.defaultCurrency;
      confidence.currency=0.7;
    }
    const quantity = extractQuantity(text);
    if (quantity !== undefined) {
      extractedFields.quantity = quantity;
      explicitlyMentionedFields.push("quantity");
      confidence.quantity = 0.85;
    }
    const fee = extractFee(text);
    if (fee.amount !== undefined) {
      extractedFields.feeAmount = fee.amount;
      extractedFields.feeCurrency = fee.currency ?? total.currency ?? context.defaultCurrency;
      explicitlyMentionedFields.push("feeAmount");
      confidence.feeAmount = 0.9;
    }
  } else {
    const amount = extractPlainAmount(text);
    if (amount.amount !== undefined) {
      extractedFields.amount = amount.amount;
      explicitlyMentionedFields.push("amount");
      confidence.amount = 0.9;
    }
    if (amount.currency) {
      extractedFields.currency = amount.currency;
      explicitlyMentionedFields.push("currency");
      confidence.currency = 0.9;
    }
    const mentionedCurrency = detectCurrencyMention(text);
    if (!amount.currency && mentionedCurrency) {
      extractedFields.currency = mentionedCurrency;
      explicitlyMentionedFields.push("currency");
      confidence.currency = 0.8;
    } else if(!amount.currency&&!mentionedCurrency&&context.defaultCurrency) {
      extractedFields.currency=context.defaultCurrency;
      confidence.currency=0.7;
    }
  }

  return { extractedFields, explicitlyMentionedFields: [...new Set(explicitlyMentionedFields)], confidence };
}

function defaultResolvedIds(fields:ChatParseResult["extractedFields"],context:ChatContext){const resolved:Record<string,unknown>={};if(!fields.accountName&&context.defaultAccountId&&context.accounts.some(item=>item.id===context.defaultAccountId&&!item.archived))resolved.accountId=context.defaultAccountId;return resolved}
function formatLocalDate(date:Date){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`}
function explicitDefaultOverrides(fields:ReturnType<typeof extractFields>){const corrected:Record<string,unknown>={};if(fields.explicitlyMentionedFields.includes("operationDate"))corrected.operationDate=fields.extractedFields.operationDate;if(fields.explicitlyMentionedFields.includes("currency")){corrected.currency=fields.extractedFields.currency;corrected.paymentCurrency=fields.extractedFields.currency}return corrected}

function extractCorrections(text: string, context: ChatContext) {
  const correctedFields: Record<string, unknown> = {};
  if (/(дата|число)/.test(text)) {
    const date = resolveOperationDate(text, context.currentDate, true);
    if (date.status === "resolved") correctedFields.operationDate = date.date;
  }
  if (/(счет|счёт|карта|наличные).*(не|а|на)/.test(text)) {
    const account = resolveAccount(text, context.accounts);
    if (account.status === "resolved") {
      correctedFields.accountName = account.account.name;
      correctedFields.accountId = account.account.id;
    }
  }
  return correctedFields;
}

function resolveExtractedIds(fields: ChatParseResult["extractedFields"], context: ChatContext) {
  const resolved: Record<string, unknown> = {};
  const account = resolveAccount(fields.accountName, context.accounts);
  if (account.status === "resolved") resolved.accountId = account.account.id;

  const destination = resolveAccount(fields.destinationAccountName, context.accounts);
  if (destination.status === "resolved") resolved.destinationAccountId = destination.account.id;

  const categoryName = fields.categoryName;
  const category = categoryName
    ? context.categories.find(item => normalizeText(item.name) === normalizeText(categoryName))
    : undefined;
  if (category) resolved.categoryId = category.id;

  return resolved;
}

function emptyResult(action: ChatParseResult["action"]): ChatParseResult {
  return {
    action,
    extractedFields: {},
    explicitlyMentionedFields: [],
    confidence: {}
  };
}

function isAssetIntent(intent: OperationIntent) {
  return intent === "crypto_buy" || intent === "crypto_sell" || intent === "investment_buy" || intent === "investment_sell";
}

function detectAssetType(text: string, intent: OperationIntent): ChatParseResult["extractedFields"]["assetType"] {
  if (intent === "crypto_buy" || intent === "crypto_sell" || /(крипт|биткоин|bitcoin|btc|эфир|ethereum|eth|ton|тон)/.test(text)) return "cryptocurrency";
  if (/акци/.test(text)) return "stock";
  if (/облигац/.test(text)) return "bond";
  if (/фонд/.test(text)) return "fund";
  return "other";
}

function extractAssetQuery(text: string, intent: OperationIntent) {
  const typed = text.match(/(?:криптовалюту|крипту|монету|акции|акцию|облигации|облигацию|фонд)\s+([a-zа-я0-9-]+)/i);
  if (typed?.[1]) return typed[1];
  if (intent === "crypto_buy" || intent === "crypto_sell") {
    const aliases = ["toncoin", "bitcoin", "ethereum", "ton", "тон", "биткоин", "btc", "эфир", "eth"];
    return aliases.find(alias => text.includes(alias));
  }
  return undefined;
}

function extractPlainAmount(text: string) {
  const scaled=text.match(/(?:^|\s)(\d[\d\s]*(?:[,.]\d+)?)\s*(тыс(?:яч[аиу]?)?\.?|миллион(?:а|ов)?)(?:\s|$)/);if(scaled){const value=parseNumberLike(scaled[1]);return{amount:value===undefined?undefined:value*(scaled[2].startsWith("миллион")?1_000_000:1_000),currency:detectCurrencyMention(text)}}
  const withCurrency = text.match(new RegExp(`(?:^|\\s)(\\d[\\d\\s]*(?:[,.]\\d+)?)\\s*(руб(?:ля|лей|ль|\\.?)?|₽|р|rub|\\$|usd|доллар(?:ов|а)?|€|eur|евро)(?:\\s|\\.|$)`));
  const fallback = text.match(new RegExp(`(?:^|\\s)(${NUMBER_TOKEN})(?:\\s|$)`));
  const match = withCurrency ?? fallback;
  return { amount: match ? parseNumberLike(match[1]) : undefined, currency: normalizeCurrency(match?.[2]) };
}

function extractTotalAmount(text: string) {
  const match = text.match(new RegExp(`(?:за|на)\\s+(\\d[\\d\\s]*(?:[,.]\\d+)?|[а-я]+)\\s*(руб(?:ля|лей|ль|\\.?)?|₽|р|rub|\\$|usd|доллар(?:ов|а)?|€|eur|евро)?(?:\\s|\\.|$)`));
  if (match) return { amount: parseNumberLike(match[1]), currency: normalizeCurrency(match[2]) };
  return extractPlainAmount(text);
}

function extractFee(text: string) {
  const match = text.match(new RegExp(`комисс\\w*\\s+(${NUMBER_TOKEN})\\s*(руб(?:ля|лей|ль|\\.?)?|₽|р|rub|\\$|usd|доллар(?:ов|а)?|€|eur|евро)?`));
  return { amount: match ? parseNumberLike(match[1]) : undefined, currency: normalizeCurrency(match?.[2]) };
}

function extractQuantity(text: string) {
  const match = text.match(new RegExp(`(?:за\\s+)?(${NUMBER_TOKEN})\\s*(?:штук|штуки|штука|шт|акци[йюи]?|монет[ыу]?)`));
  return match ? parseNumberLike(match[1]) : undefined;
}

function detectCurrencyMention(text: string) {
  return normalizeCurrency(text);
}

function extractAccountQuery(text: string) {
  const match = text.match(/(?:с|со|из|счет|счёт)\s+(.+?)(?:\s+на\s+|\s+за\s+|\s+\d|\s+сегодня|\s+вчера|\s+позавчера|$)/);
  return match?.[1]?.trim();
}

function extractDestinationAccountQuery(text: string) {
  const match = text.match(/\sна\s+(.+?)(?:\s+\d|\s+сегодня|\s+вчера|\s+позавчера|$)/);
  return match?.[1]?.trim();
}

function resolveCategory(text: string, categories: ChatContext["categories"], intent: OperationIntent) {
  const type = intent === "income" ? "income" : "expense";
  const available = categories.filter(category => category.type === type);
  const byName = available.find(category => text.includes(normalizeText(category.name)));
  if (byName) return byName;

  const groups: Array<{names:string[];words:string[]}>= [
    {names:["еда","продукты","кафе","рестораны"],words:["еда","еду","продукт","пятероч","перекрест","магнит","лавка","самокат","кафе","кофе","ресторан","обед","ужин","доставк"]},
    {names:["транспорт","такси","автомобиль"],words:["транспорт","такси","яндекс go","метро","автобус","бензин","заправк","парковк"]},
    {names:["дом","жилье","аренда","жкх"],words:["дом","квартир","аренд","жкх","коммунал","электрич","вода"]},
    {names:["развлечения","досуг"],words:["развлеч","кино","игр","театр","концерт"]},
    {names:["подписки"],words:["spotify","netflix","youtube","chatgpt","подписк"]},
    {names:["зарплата","доход"],words:["зарплат","аванс","работ","преми"]}
  ];
  for(const group of groups){if(!group.words.some(word=>text.includes(word)))continue;const match=available.find(category=>group.names.some(name=>normalizeText(category.name).includes(name)));if(match)return match}
  return undefined;
}
