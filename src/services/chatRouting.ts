import { ChatParseResult, PendingOperation } from "../types/operations";
import { mergePendingOperation } from "./pendingOperationService";

export type ChatRoute = "local" | "economy" | "premium";

export function chooseChatRoute(text:string,parsed:ChatParseResult,pending:PendingOperation|null):ChatRoute{
  const normalized=text.toLocaleLowerCase("ru-RU");
  const clauseCount=text.split(/\s*;\s*|\s*,\s*(?=(?:затем\s+)?(?:получ|потрат|куп|прод|перев|заплат|оплат|внес|снял))|\s+затем\s+|\s+потом\s+|\s+и после этого\s+/i).filter(Boolean).length;
  const complexIntent=["transfer","currency_buy","investment_buy","investment_sell","crypto_buy","crypto_sell","loan_repayment","deposit_contribution","adjustment"].includes(parsed.intent??pending?.intent??"");
  const complexTerms=/(комисс|курс|частичн|процент|дивиденд|купон|налог|вернул|возврат|кредит|вклад|акци|облигац|крипт|биткоин|btc|доллар|евро)/.test(normalized);
  if(clauseCount>1||text.length>220||(complexIntent&&complexTerms))return "premium";
  const candidate=mergePendingOperation(pending,parsed);
  if(candidate.status==="awaiting_confirmation"&&!complexIntent)return "local";
  return "economy";
}
