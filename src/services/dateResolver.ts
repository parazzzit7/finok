import { normalizeText } from "./textUtils";

export type DateResolveResult =
  | { status: "resolved"; date: string }
  | { status: "ambiguous"; reason: string; suggestedDate?: string }
  | { status: "not_found" };

const MONTHS: Record<string, number> = {
  января: 0,
  январь: 0,
  февраля: 1,
  февраль: 1,
  марта: 2,
  март: 2,
  апреля: 3,
  апрель: 3,
  мая: 4,
  май: 4,
  июня: 5,
  июнь: 5,
  июля: 6,
  июль: 6,
  августа: 7,
  август: 7,
  сентября: 8,
  сентябрь: 8,
  октября: 9,
  октябрь: 9,
  ноября: 10,
  ноябрь: 10,
  декабря: 11,
  декабрь: 11
};

const WEEKDAYS: Record<string, number> = {
  понедельник: 1,
  вторник: 2,
  среду: 3,
  среда: 3,
  четверг: 4,
  пятницу: 5,
  пятница: 5,
  субботу: 6,
  суббота: 6,
  воскресенье: 0
};

export function resolveOperationDate(text: string, currentDate: Date, describesPast = true): DateResolveResult {
  const normalized = normalizeText(text);
  const today = atLocalNoon(currentDate);

  if (normalized.includes("позавчера")) return { status: "resolved", date: formatIso(addDays(today, -2)) };
  if (normalized.includes("вчера")) return { status: "resolved", date: formatIso(addDays(today, -1)) };
  if (normalized.includes("сегодня")) return { status: "resolved", date: formatIso(today) };

  const iso = normalized.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return { status: "resolved", date: iso[0] };

  const numeric = normalized.match(/\b(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?\b/);
  if (numeric) {
    const day = Number(numeric[1]);
    const month = Number(numeric[2]) - 1;
    const year = numeric[3] ? normalizeYear(Number(numeric[3])) : today.getFullYear();
    return resolveYearlessDate(new Date(year, month, day), Boolean(numeric[3]), today, describesPast);
  }

  const monthNames = Object.keys(MONTHS).join("|");
  const wordDate = normalized.match(new RegExp(`(?:^|\\s)(\\d{1,2})\\s+(${monthNames})(?:\\s+(\\d{2,4}))?(?=\\s|$)`));
  if (wordDate) {
    const day = Number(wordDate[1]);
    const month = MONTHS[wordDate[2]];
    const year = wordDate[3] ? normalizeYear(Number(wordDate[3])) : today.getFullYear();
    return resolveYearlessDate(new Date(year, month, day), Boolean(wordDate[3]), today, describesPast);
  }

  const previousWeekday = normalized.match(new RegExp(`в прошл(?:ую|ый|ое)\\s+(${Object.keys(WEEKDAYS).join("|")})`));
  if (previousWeekday) {
    const target = WEEKDAYS[previousWeekday[1]];
    const daysBack = ((today.getDay() - target + 7) % 7) || 7;
    return { status: "resolved", date: formatIso(addDays(today, -daysBack)) };
  }

  return { status: "not_found" };
}

function resolveYearlessDate(date: Date, hasExplicitYear: boolean, today: Date, describesPast: boolean): DateResolveResult {
  if (!hasExplicitYear && describesPast && date.getTime() > today.getTime()) {
    const previousYearDate = new Date(date);
    previousYearDate.setFullYear(previousYearDate.getFullYear() - 1);
    return { status: "resolved", date: formatIso(previousYearDate) };
  }
  return { status: "resolved", date: formatIso(date) };
}

function atLocalNoon(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
}

function addDays(date: Date, days: number) {
  const value = new Date(date);
  value.setDate(value.getDate() + days);
  return value;
}

function formatIso(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizeYear(year: number) {
  return year < 100 ? 2000 + year : year;
}
