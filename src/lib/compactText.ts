export function compactText(value: string, maxLength: number): string {
  const normalized = value.trim().replace(/\s+/g, " ");
  if (maxLength < 1 || normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength).trimEnd()}…`;
}
