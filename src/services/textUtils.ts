export function normalizeText(text: string) {
  return text
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[!?;:()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseNumberLike(value: string) {
  const normalized = normalizeText(value).replace(",", ".");
  const words: Record<string, number> = {
    ноль: 0,
    рубли: 0,
    рублей: 0,
    один: 1,
    одна: 1,
    два: 2,
    две: 2,
    три: 3,
    четыре: 4,
    пять: 5,
    шесть: 6,
    семь: 7,
    восемь: 8,
    девять: 9,
    десять: 10,
    одиннадцать: 11,
    двенадцать: 12,
    тринадцать: 13,
    четырнадцать: 14,
    пятнадцать: 15,
    двадцать: 20,
    тридцать: 30,
    сорок: 40,
    пятьдесят: 50,
    сто: 100
  };

  if (words[normalized] !== undefined) return words[normalized];
  const numeric = Number(normalized.replace(/\s+/g, ""));
  return Number.isFinite(numeric) ? numeric : undefined;
}

export function normalizeCurrency(value?: string) {
  const text = normalizeText(value ?? "");
  if (/(usd|\$|доллар|бакс)/.test(text)) return "USD";
  if (/(eur|€|евро)/.test(text)) return "EUR";
  if (/(cny|юан)/.test(text)) return "CNY";
  if (/(kzt|тенге)/.test(text)) return "KZT";
  if (/(rub|руб|₽|\bр\b|рубл)/.test(text)) return "RUB";
  return undefined;
}

export function compactDefined<T extends Record<string, unknown>>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined && entry !== null)) as Partial<T>;
}
