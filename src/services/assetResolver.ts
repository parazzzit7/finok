import { InvestmentAsset } from "../lib/types";
import { ChatAssetType } from "../types/operations";
import { normalizeText } from "./textUtils";

export type ResolvedAsset = {
  id?: string;
  symbol: string;
  name: string;
  assetType: ChatAssetType;
};

export type AssetResolveResult =
  | { status: "resolved"; asset: ResolvedAsset }
  | { status: "ambiguous"; assets: ResolvedAsset[] }
  | { status: "not_found"; query?: string; suggested?: ResolvedAsset };

const DEFAULT_ASSETS: ResolvedAsset[] = [
  { symbol: "TON", name: "Toncoin", assetType: "cryptocurrency" },
  { symbol: "BTC", name: "Bitcoin", assetType: "cryptocurrency" },
  { symbol: "ETH", name: "Ethereum", assetType: "cryptocurrency" }
];

const ASSET_ALIASES: Record<string, string[]> = {
  TON: ["тон", "toncoin", "тонкоин"],
  BTC: ["биткоин", "bitcoin", "биток", "btc"],
  ETH: ["эфир", "ethereum", "этериум", "eth"]
};

export function resolveAsset(query: string | undefined, knownAssets: InvestmentAsset[], assetType?: ChatAssetType): AssetResolveResult {
  if (!query?.trim()) return { status: "not_found" };
  const text = normalizeText(query);
  const assets = [
    ...DEFAULT_ASSETS,
    ...knownAssets.map(asset => ({
      id: asset.id,
      symbol: normalizeSymbol(asset.name),
      name: asset.name,
      assetType: toChatAssetType(asset.assetType)
    }))
  ].filter(asset => !assetType || asset.assetType === assetType);

  const exact = assets.filter(asset => normalizeText(asset.symbol) === text);
  if (exact.length === 1) return { status: "resolved", asset: exact[0] };
  if (exact.length > 1) return { status: "ambiguous", assets: exact };

  const aliasSymbol = Object.entries(ASSET_ALIASES).find(([, aliases]) => aliases.some(alias => normalizeText(alias) === text || text.includes(normalizeText(alias))))?.[0];
  if (aliasSymbol) {
    const matches = assets.filter(asset => asset.symbol === aliasSymbol);
    if (matches.length === 1) return { status: "resolved", asset: matches[0] };
    if (matches.length > 1) return { status: "ambiguous", assets: matches };
    const suggested = DEFAULT_ASSETS.find(asset => asset.symbol === aliasSymbol);
    if (suggested) return { status: "resolved", asset: suggested };
  }

  const nameMatches = assets.filter(asset => normalizeText(asset.name) === text || normalizeText(asset.name).includes(text));
  if (nameMatches.length === 1) return { status: "resolved", asset: nameMatches[0] };
  if (nameMatches.length > 1) return { status: "ambiguous", assets: nameMatches };

  const fuzzy = assets.filter(asset => levenshtein(normalizeText(asset.symbol), text) <= 2 || levenshtein(normalizeText(asset.name), text) <= 3);
  if (fuzzy.length === 1) return { status: "resolved", asset: fuzzy[0] };
  if (fuzzy.length > 1) return { status: "ambiguous", assets: fuzzy };

  return { status: "not_found", query };
}

function normalizeSymbol(value: string) {
  return value.trim().toUpperCase().replace(/[^A-ZА-Я0-9]/g, "");
}

function toChatAssetType(type: InvestmentAsset["assetType"]): ChatAssetType {
  if (type === "crypto") return "cryptocurrency";
  if (type === "stock") return "stock";
  if (type === "bond") return "bond";
  return "other";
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
