import type { Category, CategoryLearningRule, DecisionConfidence } from "../lib/types";
import { confidenceDecision, confidenceFactor, weightedConfidence } from "./confidence";

export type CategoryMatchInput = {
  name: string;
  parentName?: string;
  type: Category["type"];
};

export type CategoryIconSuggestion = {
  icon: string;
  confidence: number;
  concept?: string;
  reason: string;
  explanation: DecisionConfidence;
};

export type CategoryMatchCandidate = {
  category: Category;
  confidence: number;
  reason: string;
  explanation: DecisionConfidence;
};

export type CategoryMatchResult = {
  input: CategoryMatchInput;
  icon: CategoryIconSuggestion;
  match?: Category;
  matchConfidence: number;
  matchReason?: string;
  shouldMerge: boolean;
  alternatives: CategoryMatchCandidate[];
  explanation: DecisionConfidence;
  learned: boolean;
};

type CategoryConcept = {
  id: string;
  group: string;
  icon: string;
  types?: Category["type"][];
  aliases: string[];
};

export const CATEGORY_MATCH_THRESHOLD = 0.9;
export const CATEGORY_ICON_CONFIDENCE_THRESHOLD = 0.68;
export const NEUTRAL_CATEGORY_ICON = "❓";

const CONCEPTS: CategoryConcept[] = [
  concept("grocery", "food", "🛒", ["продукты", "продуктовый", "продовольствие", "супермаркет", "гипермаркет", "магазин продуктов", "еда", "еду", "питание", "пятерочка", "пятёрочка", "магнит", "лента", "перекресток", "перекрёсток", "ашан", "вкусвилл", "grocery", "groceries", "supermarket"]),
  concept("restaurant", "food_out", "🍽️", ["ресторан", "рестораны", "обед вне дома", "ужин вне дома", "столовая", "общепит", "dining", "restaurant"]),
  concept("cafe", "food_out", "☕", ["кафе", "кофе", "кофейня", "coffee", "cafe"]),
  concept("delivery", "food_out", "🍔", ["доставка еды", "фастфуд", "бургер", "пицца", "fast food", "food delivery"]),
  concept("taxi", "transport", "🚕", ["такси", "яндекс такси", "uber", "citymobil", "ситимобил", "такси транспорт"]),
  concept("transport", "transport", "🚌", ["транспорт", "метро", "автобус", "электричка", "проезд", "общественный транспорт", "transport"]),
  concept("fuel", "car", "⛽", ["бензин", "топливо", "азс", "заправка", "газпромнефть", "лукойл", "fuel", "petrol", "gas station"]),
  concept("car", "car", "🚗", ["автомобиль", "машина", "авто", "парковка", "шиномонтаж", "автосервис", "мойка", "car", "vehicle"]),
  concept("pharmacy", "health", "💊", ["аптека", "аптеки", "лекарства", "медикаменты", "таблетки", "pharmacy", "medicine"]),
  concept("health", "health", "🩺", ["здоровье", "медицина", "врач", "клиника", "анализы", "стоматология", "лечение", "health", "medical"]),
  concept("internet", "communications", "🌐", ["интернет", "домашний интернет", "провайдер", "wifi", "wi fi", "internet"]),
  concept("mobile", "communications", "📱", ["связь", "мобильная связь", "телефон", "сим карта", "мтс", "мегафон", "билайн", "теле2", "tele2", "mobile", "phone"]),
  concept("salary", "work_income", "💰", ["зарплата", "заработная плата", "аванс", "оклад", "salary", "payroll"], ["income"]),
  concept("freelance", "work_income", "💻", ["подработка", "фриланс", "фрилэнс", "гонорар", "заказ", "freelance", "side job"], ["income"]),
  concept("investment", "investment", "📈", ["инвестиции", "акции", "облигации", "дивиденды", "купон", "биржа", "брокер", "investment", "stocks", "bonds"]),
  concept("crypto", "investment", "₿", ["криптовалюта", "крипта", "биткоин", "bitcoin", "btc", "ethereum", "eth", "usdt", "binance", "bybit", "crypto"]),
  concept("deposit_income", "investment", "🏦", ["проценты по вкладу", "процент по вкладу", "% по вкладу", "доход по вкладу", "deposit interest"], ["income"]),
  concept("home", "home", "🏠", ["дом", "для дома", "жилье", "жильё", "аренда", "квартира", "ремонт", "мебель", "home", "housing", "rent"]),
  concept("utilities", "home", "💡", ["коммунальные", "коммуналка", "жку", "жкх", "электричество", "вода", "газ", "квартплата", "utilities", "utility bills"]),
  concept("entertainment", "leisure", "🎮", ["развлечения", "досуг", "игры", "кино", "театр", "концерт", "хобби", "entertainment", "leisure"]),
  concept("travel", "travel", "✈️", ["путешествия", "путешествие", "отпуск", "авиабилеты", "отель", "гостиница", "туризм", "travel", "vacation", "hotel"]),
  concept("education", "education", "🎓", ["образование", "обучение", "курсы", "школа", "университет", "книги", "education", "courses"]),
  concept("clothes", "shopping", "👕", ["одежда", "обувь", "гардероб", "fashion", "clothes", "shoes"]),
  concept("gifts", "gifts", "🎁", ["подарки", "подарок", "gifts", "gift"]),
  concept("beauty", "personal_care", "💅", ["уход", "красота", "косметика", "парикмахер", "салон красоты", "маникюр", "beauty", "personal care"]),
  concept("subscriptions", "subscriptions", "🔁", ["подписки", "подписка", "сервисы", "онлайн сервисы", "subscription", "subscriptions"]),
  concept("pets", "pets", "🐾", ["животные", "питомцы", "ветеринар", "зоомагазин", "pets", "veterinary"]),
  concept("loan", "debt", "💳", ["кредит", "кредиты", "займ", "ипотека", "рассрочка", "долг", "loan", "credit", "mortgage"]),
  concept("cashback", "rewards", "🪙", ["кэшбэк", "кешбэк", "cashback", "cash back", "бонусы"], ["income"]),
  concept("pension", "benefits", "🏦", ["пенсия", "соц пенсия", "пособие", "социальная выплата", "pension", "benefit"], ["income"]),
  concept("taxes", "mandatory", "🧾", ["налоги", "налог", "штраф", "пошлина", "tax", "taxes", "fine"]),
  concept("other_income", "other", "💰", ["прочее", "прочий", "прочий доход", "прочие доходы", "другой доход", "other income"], ["income"]),
  concept("other_expense", "other", "🧾", ["прочее", "прочий", "прочие расходы", "прочий расход", "другие расходы", "other expense"], ["expense"]),
];

const GROUP_LABELS:Record<string,string>={food:"продукты и питание",food_out:"кафе и рестораны",transport:"транспорт",car:"автомобиль",health:"здоровье",communications:"связь",work_income:"доход от работы",investment:"инвестиции",home:"дом и жильё",leisure:"досуг",travel:"путешествия",education:"образование",shopping:"покупки",gifts:"подарки",personal_care:"уход",subscriptions:"подписки",pets:"питомцы",debt:"кредиты",rewards:"вознаграждения",benefits:"социальные выплаты",mandatory:"обязательные платежи",other:"прочее"};

export class CategoryMatcher {
  constructor(private readonly categories: Category[],private readonly options:{learning?:CategoryLearningRule[]}={}) {}

  suggestIcon(input: CategoryMatchInput): CategoryIconSuggestion {
    const learned=this.learnedRule(input);const learnedCategory=learned?this.categories.find(item=>item.id===learned.targetCategoryId&&!item.archived):undefined;
    if(learned&&(learned.icon||learnedCategory?.icon)){
      const factor=confidenceFactor("history","История пользователя",1,1,`Ранее «${learned.sourceText}» было подтверждено пользователем.`);
      return{icon:learned.icon??learnedCategory!.icon,confidence:1,reason:"Иконка взята из персонального словаря пользователя.",explanation:weightedConfidence("personal_dictionary",[factor],CATEGORY_ICON_CONFIDENCE_THRESHOLD)};
    }
    const direct = rankedConcepts(input.name, input.type);
    const parent = input.parentName ? rankedConcepts(input.parentName, input.type) : [];
    let best = direct[0];
    let confidence = best?.score ?? 0;
    let fromParent = false;

    if ((!best || confidence < CATEGORY_ICON_CONFIDENCE_THRESHOLD) && parent[0]) {
      best = parent[0];
      confidence = Math.min(0.82, parent[0].score * 0.82);
      fromParent = true;
    } else if (best && parent[0]?.concept.group === best.concept.group) {
      confidence = Math.min(1, confidence + 0.04);
    }

    if (!best || confidence < CATEGORY_ICON_CONFIDENCE_THRESHOLD) {
      const factor=confidenceFactor("dictionary","Семантический словарь",confidence,1,"Подходящего понятия выше порога не найдено.");
      return { icon: NEUTRAL_CATEGORY_ICON, confidence, reason: "Недостаточно семантических признаков для безопасного выбора иконки.",explanation:weightedConfidence("semantic_dictionary",[factor],CATEGORY_ICON_CONFIDENCE_THRESHOLD) };
    }
    const factors=[confidenceFactor("dictionary","Семантический словарь",best.score,.82,`Найдена группа «${groupLabel(best.concept.group)}».`)];
    if(input.parentName)factors.push(confidenceFactor("parent","Родительская категория",fromParent?parent[0]?.score??0:parent[0]?.concept.group===best.concept.group?1:0,.18,fromParent?`Решение унаследовано от «${input.parentName}».`:"Родитель подтверждает или не усиливает выбранную группу."));
    return {
      icon: best.concept.icon,
      confidence,
      concept: best.concept.id,
      reason: fromParent
        ? `Иконка определена по родительской категории «${input.parentName}».`
        : `Иконка определена по смысловой группе «${groupLabel(best.concept.group)}».`,
      explanation:confidenceDecision({score:confidence,threshold:CATEGORY_ICON_CONFIDENCE_THRESHOLD,method:"semantic_dictionary",factors}),
    };
  }

  match(input: CategoryMatchInput): CategoryMatchResult {
    const icon = this.suggestIcon(input);
    const learned=this.learnedRule(input);const learnedCategory=learned?this.categories.find(item=>item.id===learned.targetCategoryId&&item.type===input.type&&!item.archived):undefined;
    if(learnedCategory){const explanation=weightedConfidence("personal_dictionary",[confidenceFactor("history","История пользователя",1,1,`Пользователь уже сопоставлял «${learned!.sourceText}» с «${learnedCategory.name}».`)],CATEGORY_MATCH_THRESHOLD);const candidate={category:learnedCategory,confidence:1,reason:"Совпадение с персональным словарём пользователя.",explanation};return{input,icon,match:learnedCategory,matchConfidence:1,matchReason:candidate.reason,shouldMerge:true,alternatives:[candidate],explanation,learned:true}}
    const candidates = this.categories
      .filter(category => category.type === input.type && !category.archived)
      .map(category => scoreExisting(input, category, this.categories))
      .filter(candidate => candidate.confidence >= 0.42)
      .sort((left, right) => right.confidence - left.confidence || left.category.name.localeCompare(right.category.name, "ru"));
    const first = candidates[0];
    const second = candidates[1];
    const separated = !second || first.confidence - second.confidence >= 0.025 || first.confidence >= 0.985;
    const shouldMerge = Boolean(first && first.confidence >= CATEGORY_MATCH_THRESHOLD && separated);
    const explanation=first?.explanation??confidenceDecision({score:0,threshold:CATEGORY_MATCH_THRESHOLD,method:"category_match",factors:[confidenceFactor("name","Название",0,1,"Совпадений не найдено.")]});
    return {
      input,
      icon,
      match: first?.category,
      matchConfidence: first?.confidence ?? 0,
      matchReason: first?.reason,
      shouldMerge,
      alternatives: candidates.slice(0, 5),
      explanation,
      learned:false,
    };
  }

  private learnedRule(input:CategoryMatchInput){const source=normalizeCategoryText(input.name),parent=normalizeCategoryText(input.parentName??"");return[...(this.options.learning??[])].sort((left,right)=>right.updatedAt.localeCompare(left.updatedAt)).find(item=>item.type===input.type&&item.normalizedSource===source&&normalizeCategoryText(item.parentText??"")===parent)}
}

export function categorySourceKey(input: CategoryMatchInput) {
  return [input.type, normalizeCategoryText(input.parentName ?? ""), normalizeCategoryText(input.name)].join("|");
}

export function normalizeCategoryText(value: string) {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("ru-RU")
    .replace(/ё/g, "е")
    .replace(/[%+&/\\()[\]{}.,:;!?_—–-]+/g, " ")
    .replace(/[^a-zа-я0-9₿\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function concept(id: string, group: string, icon: string, aliases: string[], types?: Category["type"][]): CategoryConcept {
  return { id, group, icon, aliases, types };
}

function rankedConcepts(value: string, type: Category["type"]) {
  return CONCEPTS
    .filter(item => !item.types || item.types.includes(type))
    .map(item => ({ concept: item, score: conceptScore(value, item) }))
    .filter(item => item.score > 0)
    .sort((left, right) => right.score - left.score || right.concept.aliases[0].length - left.concept.aliases[0].length);
}

function conceptScore(value: string, item: CategoryConcept) {
  const normalized = normalizeCategoryText(value);
  if (!normalized) return 0;
  let best = 0;
  for (const aliasValue of item.aliases) {
    const alias = normalizeCategoryText(aliasValue);
    if (normalized === alias) best = Math.max(best, 0.99);
    else if (containsPhrase(normalized, alias)) best = Math.max(best, 0.91 + Math.min(0.05, alias.length / 200));
    else {
      const overlap = tokenSimilarity(normalized, alias);
      if (overlap >= 0.5) best = Math.max(best, 0.55 + overlap * 0.32);
    }
  }
  return best;
}

function scoreExisting(input: CategoryMatchInput, category: Category, categories: Category[]): CategoryMatchCandidate {
  const source = normalizeCategoryText(input.name);
  const target = normalizeCategoryText(category.name);
  if (source === target) {const explanation=weightedConfidence("category_match",[confidenceFactor("name","Совпадение названия",1,.8,"Название и тип совпадают точно."),confidenceFactor("dictionary","Семантический словарь",1,.2,"Смысл категории не противоречит точному совпадению.")],CATEGORY_MATCH_THRESHOLD);return { category, confidence: 1, reason: "Точное совпадение названия и типа.",explanation };}

  let confidence = 0;
  let reason = "Частичное сходство названий.";
  if (containsPhrase(source, target) || containsPhrase(target, source)) confidence = 0.94;
  else confidence = tokenSimilarity(source, target) * 0.86;

  const sourceConcept = rankedConcepts(input.name, input.type)[0];
  const targetConcept = rankedConcepts(category.name, category.type)[0];
  if (sourceConcept?.score >= CATEGORY_ICON_CONFIDENCE_THRESHOLD && targetConcept?.score >= CATEGORY_ICON_CONFIDENCE_THRESHOLD) {
    if (sourceConcept.concept.id === targetConcept.concept.id) {
      confidence = Math.max(confidence, 0.94);
      reason = `Одинаковое семантическое понятие «${groupLabel(sourceConcept.concept.group)}».`;
    } else if (sourceConcept.concept.group === targetConcept.concept.group) {
      const safelyMergeableGroup=["health","transport"].includes(sourceConcept.concept.group);
      confidence = Math.max(confidence, safelyMergeableGroup?0.91:0.86);
      reason = `Связанные понятия одной смысловой группы «${groupLabel(sourceConcept.concept.group)}».`;
    } else if (relatedGroups(sourceConcept.concept.group,targetConcept.concept.group)) {
      confidence=Math.max(confidence,.86);
      reason=`Частная категория относится к более общей группе «${groupLabel(targetConcept.concept.group)}».`;
    }
  }

  if (input.parentName) {
    const parent = category.parentId ? categories.find(item => item.id === category.parentId) : undefined;
    if (parent) {
      const parentSource = normalizeCategoryText(input.parentName);
      const parentTarget = normalizeCategoryText(parent.name);
      if (parentSource === parentTarget) confidence = Math.min(1, confidence + 0.06);
      else {
        const left = rankedConcepts(input.parentName, input.type)[0];
        const right = rankedConcepts(parent.name, parent.type)[0];
        if (left && right && left.concept.group === right.concept.group) confidence = Math.min(1, confidence + 0.035);
      }
    } else if (normalizeCategoryText(category.name) === normalizeCategoryText(input.parentName)) {
      confidence = Math.max(confidence, 0.89);
    }
  }

  const nameScore=(containsPhrase(source,target)||containsPhrase(target,source)) ? 0.94 : tokenSimilarity(source,target);
  const dictionaryScore=sourceConcept&&targetConcept&&sourceConcept.concept.group===targetConcept.concept.group?1:0;
  const parentScore=input.parentName?(category.parentId?1:.35):1;
  const explanation=confidenceDecision({score:confidence,threshold:CATEGORY_MATCH_THRESHOLD,method:"category_match",factors:[confidenceFactor("name","Сходство названия",nameScore,.62,"Сравнение нормализованных названий и токенов."),confidenceFactor("dictionary","Семантический словарь",dictionaryScore,.28,dictionaryScore?"Категории относятся к одной смысловой группе.":"Общая смысловая группа не подтверждена."),confidenceFactor("parent","Родительская категория",parentScore,.1,input.parentName?"Учтено положение в дереве категорий.":"Родитель в источнике не указан.")]});
  return { category, confidence, reason,explanation };
}

function containsPhrase(value: string, phrase: string) {
  if (!value || !phrase) return false;
  return ` ${value} `.includes(` ${phrase} `);
}

function tokenSimilarity(leftValue: string, rightValue: string) {
  const left = new Set(normalizeCategoryText(leftValue).split(" ").map(stem).filter(token => token.length > 2));
  const right = new Set(normalizeCategoryText(rightValue).split(" ").map(stem).filter(token => token.length > 2));
  if (!left.size || !right.size) return 0;
  const shared = [...left].filter(token => right.has(token)).length;
  return (2 * shared) / (left.size + right.size);
}

function stem(value: string) {
  if (!/[а-я]/.test(value) || value.length < 6) return value;
  return value.replace(/(иями|ями|ами|ого|ему|ому|ыми|ими|иях|ах|ях|ов|ев|ей|ой|ий|ый|ая|ое|ые|ую|юю|ам|ям|ом|ем|ы|и|а|я|у|ю|е|о)$/u, "");
}

function groupLabel(group:string){return GROUP_LABELS[group]??group}
function relatedGroups(left:string,right:string){return new Set([left,right]).size===2&&([left,right].every(item=>["food","food_out"].includes(item))||[left,right].every(item=>["transport","car"].includes(item)))}
