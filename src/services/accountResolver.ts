import { Account } from "../lib/types";
import { normalizeText } from "./textUtils";
import { canonicalAccountType } from "../lib/accountTypes";

export type AccountResolveResult =
  | { status: "resolved"; account: Account }
  | { status: "ambiguous"; accounts: Account[] }
  | { status: "not_found"; query?: string };

const ACCOUNT_ALIASES: Record<string, string[]> = {
  debit_card: ["банковская карта", "банковской карты", "основная карта", "основной карты", "карта", "карты", "дебетовая карта", "дебетовой карты", "тинькофф", "tinkoff", "т банк", "т-банк"],
  cash: ["наличные", "наличка", "кэш", "cash"],
  credit_card: ["кредитка", "кредитная карта"],
  savings_account: ["накопительный", "сбережения"],
  deposit: ["вклад", "депозит"]
};

export function resolveAccount(query: string | undefined, accounts: Account[]): AccountResolveResult {
  if (!query?.trim()) return { status: "not_found" };
  const text = normalizeText(query);

  const exactName = accounts.filter(account => normalizeText(account.name) === text);
  if (exactName.length === 1) return { status: "resolved", account: exactName[0] };
  if (exactName.length > 1) return { status: "ambiguous", accounts: exactName };

  const nameIncludes = accounts.filter(account => text.includes(normalizeText(account.name)) || normalizeText(account.name).includes(text));
  if (nameIncludes.length === 1) return { status: "resolved", account: nameIncludes[0] };
  if (nameIncludes.length > 1) return { status: "ambiguous", accounts: nameIncludes };

  const aliasTypes = Object.entries(ACCOUNT_ALIASES)
    .filter(([, aliases]) => aliases.some(alias => text.includes(alias)))
    .map(([type]) => type);
  const aliasMatches = accounts.filter(account => aliasTypes.includes(canonicalAccountType(account.type)));
  if (aliasMatches.length === 1) return { status: "resolved", account: aliasMatches[0] };
  if (aliasMatches.length > 1) return { status: "ambiguous", accounts: aliasMatches };

  const fuzzyMatches = accounts.filter(account => fuzzyIncludes(normalizeText(account.name), text));
  if (fuzzyMatches.length === 1) return { status: "resolved", account: fuzzyMatches[0] };
  if (fuzzyMatches.length > 1) return { status: "ambiguous", accounts: fuzzyMatches };

  return { status: "not_found", query };
}

function fuzzyIncludes(name: string, query: string) {
  const parts = query.split(" ").filter(part => part.length > 2);
  return parts.some(part => name.includes(part) || levenshtein(name, part) <= 2);
}

function levenshtein(a: string, b: string) {
  const matrix = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j += 1) matrix[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      matrix[i][j] = a[i - 1] === b[j - 1]
        ? matrix[i - 1][j - 1]
        : Math.min(matrix[i - 1][j - 1], matrix[i][j - 1], matrix[i - 1][j]) + 1;
    }
  }
  return matrix[a.length][b.length];
}
