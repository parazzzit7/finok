import { buildAiParseRequest, normalizeAiOperations } from "../lib/aiOperation";
import { ChatContext, ChatParseResult } from "../types/operations";
import { finokApiUrl } from "../lib/apiUrl";

export async function parseWithAi(text: string, context: ChatContext, tier:"economy"|"premium"="economy"): Promise<{ operations: ChatParseResult[]; model?: string }> {
  const response = await fetch(finokApiUrl("/api/ai/parse"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(buildAiParseRequest(text, context, tier)) });
  const data = await response.json() as { ok?: boolean; operations?: unknown[]; model?: string; error?: string };
  if (!response.ok || !data.ok) throw new Error(data.error || "AI недоступен");
  return { operations: normalizeAiOperations({ operations: data.operations }), model: data.model };
}
