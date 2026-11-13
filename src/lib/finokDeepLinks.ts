export type FinOKDeepLinkTarget =
  | { kind: "operationsToday" }
  | { kind: "operation"; id: string }
  | { kind: "accounts" }
  | { kind: "account"; id: string };

export function parseFinOKDeepLink(value: string): FinOKDeepLinkTarget | undefined {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  if (url.protocol !== "finok:") return undefined;
  const route = url.hostname;
  const id = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  if (route === "operations" && url.searchParams.get("date") === "today") return { kind: "operationsToday" };
  if (route === "operation" && id) return { kind: "operation", id };
  if (route === "accounts") return { kind: "accounts" };
  if (route === "account" && id) return { kind: "account", id };
  return undefined;
}
