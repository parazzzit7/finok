import { AccountType, ForecastRepeat } from "../lib/types";
import { normalizeDate, parseAmount } from "../lib/transactionImport";

export type ChatEntityCommand=
 |{kind:"account";name:string;currency:string;accountType:AccountType}
 |{kind:"category";name:string;categoryType:"income"|"expense"}
 |{kind:"event";name:string;date:string}
 |{kind:"subscription";name:string;amount:number;accountId:string;startDate:string;repeat:ForecastRepeat};
export type ConfirmationStage={id:string;summary:string;status:"pending"|"confirmed"|"rejected"};
export type ConfirmationFlow={stages:ConfirmationStage[];index:number;status:"confirming"|"completed"|"cancelled"};
export function createConfirmationFlow(summaries:string[]):ConfirmationFlow{return{stages:summaries.map((summary,index)=>({id:`stage-${index}`,summary,status:"pending"})),index:0,status:summaries.length?"confirming":"completed"}}
export function answerConfirmation(flow:ConfirmationFlow,accepted:boolean):ConfirmationFlow{if(flow.status!=="confirming")return flow;const stages=flow.stages.map((item,index)=>index===flow.index?{...item,status:accepted?"confirmed" as const:"rejected" as const}:item);if(!accepted)return{...flow,stages,status:"cancelled"};const index=flow.index+1;return{stages,index,status:index>=stages.length?"completed":"confirming"}}
export function parseEntityCommand(text:string,defaults:{currency:string;accountId?:string;today:string}):ChatEntityCommand|null{const clean=text.trim();let match=clean.match(/^(?:создай|добавь|открой)\s+(?:новый\s+)?сч[её]т\s+(.+?)(?:\s+(?:в|валюта)\s+(RUB|USD|EUR|CNY|KZT|руб(?:лях)?|долларах?|евро))?$/i);if(match){const currency=currencyCode(match[2])||defaults.currency;return{kind:"account",name:match[1].trim(),currency,accountType:/налич/i.test(match[1])?"cash":"debit_card"}}
 match=clean.match(/^(?:создай|добавь)\s+категори(?:ю|я)\s+(.+?)(?:\s+для\s+(доходов|расходов))?$/i);if(match)return{kind:"category",name:match[1].trim(),categoryType:/доход/i.test(match[2]??"")?"income":"expense"};
 match=clean.match(/^(?:создай|добавь)\s+событие\s+(.+?)(?:\s+(\d{1,4}[./-]\d{1,2}[./-]\d{1,4}))?$/i);if(match)return{kind:"event",name:match[1].trim(),date:normalizeDate(match[2]??"")||defaults.today};
 match=clean.match(/^(?:создай|добавь)\s+подпис(?:ку|ка|ки)\s+(.+?)\s+(?:на\s+)?([\d\s.,]+?)(?:\s*(?:₽|руб|RUB))?(?:\s+(?:ежемесячно|каждый месяц))?$/i);if(match&&defaults.accountId){const amount=parseAmount(match[2]);if(amount>0)return{kind:"subscription",name:match[1].trim(),amount,accountId:defaults.accountId,startDate:defaults.today,repeat:"monthly"}}
 return null}
export function commandSummary(command:ChatEntityCommand){if(command.kind==="account")return`Создать счёт «${command.name}» · ${command.currency}`;if(command.kind==="category")return`Создать категорию «${command.name}» · ${command.categoryType==="income"?"доходы":"расходы"}`;if(command.kind==="event")return`Создать событие «${command.name}» · ${command.date}`;return`Создать подписку «${command.name}» · ${command.amount} · ежемесячно`}
function currencyCode(value?:string){if(!value)return"";if(/дол|USD/i.test(value))return"USD";if(/евро|EUR/i.test(value))return"EUR";if(/CNY/i.test(value))return"CNY";if(/KZT/i.test(value))return"KZT";return"RUB"}
