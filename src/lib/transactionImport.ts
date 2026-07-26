import { Account, AccountType, Category, FinanceState, Transaction, TransactionType } from "./types";

export type ImportField="date"|"amount"|"account"|"category"|"type"|"currency"|"title"|"comment"|"event"|"ignore";
export type ImportMapping=Partial<Record<Exclude<ImportField,"ignore">,string>>;
export type UnknownCategoryMode="create"|"empty";
export type ImportIssue={row:number;reason:string;raw:Record<string,string>};
export type TransactionImportPlan={accounts:Account[];categories:Category[];transactions:Transaction[];issues:ImportIssue[];duplicates:number;sourceRows:number};

export function parseDelimited(text:string){
  const clean=text.replace(/^\uFEFF/,"");const first=clean.split(/\r?\n/,1)[0]??"";const delimiter=count(first,";")>=count(first,",")?";":",";
  const rows=clean.split(/\r?\n/).filter(line=>line.trim()).map(line=>splitLine(line,delimiter));const headers=rows.shift()?.map(value=>value.trim())??[];
  return{headers,rows:rows.map(values=>Object.fromEntries(headers.map((header,index)=>[header,values[index]?.trim()??""])))};
}

export function suggestImportMapping(headers:string[]):ImportMapping{const result:ImportMapping={};for(const header of headers){const key=normalize(header);if(/дата|date|time/.test(key)&&!result.date)result.date=header;else if(/сумм|amount|value/.test(key)&&!result.amount)result.amount=header;else if(/счет|счёт|account|card|кошел/.test(key)&&!result.account)result.account=header;else if(/катег|category/.test(key)&&!result.category)result.category=header;else if(/тип|type|операц/.test(key)&&!result.type)result.type=header;else if(/валют|currency|curr/.test(key)&&!result.currency)result.currency=header;else if(/назван|title|описан|description/.test(key)&&!result.title)result.title=header;else if(/коммент|comment|note/.test(key)&&!result.comment)result.comment=header;else if(/событ|event/.test(key)&&!result.event)result.event=header}return result}

export function prepareTransactionImport(rows:Record<string,string>[],mapping:ImportMapping,state:Pick<FinanceState,"accounts"|"categories"|"transactions">&Partial<Pick<FinanceState,"events">>,categoryMode:UnknownCategoryMode):TransactionImportPlan{
  const accounts=[...state.accounts],categories=[...state.categories],transactions:Transaction[]=[],issues:ImportIssue[]=[];let duplicates=0;
  const fingerprints=new Set(state.transactions.map(transactionFingerprint));
  rows.forEach((raw,index)=>{try{
    const amount=parseAmount(value(raw,mapping.amount));if(!(amount>0))throw new Error("не указана корректная сумма");
    const date=normalizeDate(value(raw,mapping.date));if(!date)throw new Error("не распознана дата");
    const accountName=value(raw,mapping.account).trim();if(!accountName)throw new Error("не указан счёт");
    const currency=normalizeCurrency(value(raw,mapping.currency))||"RUB";let account=accounts.find(item=>normalize(item.name)===normalize(accountName)&&item.currency===currency);
    if(!account){account={id:stableId("import-account",`${accountName}|${currency}`),name:accountName,type:inferAccountType(accountName),currency,initialBalance:0,icon:"💳"};accounts.push(account)}
    const type=normalizeType(value(raw,mapping.type),value(raw,mapping.amount));const categoryName=value(raw,mapping.category).trim();let category=categoryName?categories.find(item=>normalize(item.name)===normalize(categoryName)&&item.type===(type==="income"?"income":"expense")):undefined;
    if(categoryName&&!category&&categoryMode==="create"&&(type==="income"||type==="expense")){category={id:stableId("import-category",`${categoryName}|${type}`),name:categoryName,type,icon:type==="income"?"💰":"🧾",color:type==="income"?"#00A884":"#E85D75",order:categories.length};categories.push(category)}
    const eventName=value(raw,mapping.event).trim();const linkedEvent=eventName?(state.events??[]).find(item=>normalize(item.name)===normalize(eventName)):undefined;
    const transaction:Transaction={id:stableId("import-operation",[date,type,amount,account.name,currency,value(raw,mapping.title),value(raw,mapping.comment)].join("|")),type,amount,baseAmount:amount,accountId:account.id,categoryId:category?.id,eventId:linkedEvent?.id,date,title:optional(value(raw,mapping.title)),comment:optional(value(raw,mapping.comment))};
    const fingerprint=transactionFingerprint(transaction);if(fingerprints.has(fingerprint)){duplicates++;return}fingerprints.add(fingerprint);transactions.push(transaction);
  }catch(error){issues.push({row:index+2,reason:error instanceof Error?error.message:"некорректная строка",raw})}});
  return{accounts:accounts.filter(item=>!state.accounts.some(old=>old.id===item.id)),categories:categories.filter(item=>!state.categories.some(old=>old.id===item.id)),transactions,issues,duplicates,sourceRows:rows.length};
}

export function applyTransactionImport(state:FinanceState,plan:TransactionImportPlan):FinanceState{return{...state,accounts:[...state.accounts,...plan.accounts],categories:[...state.categories,...plan.categories],transactions:[...plan.transactions,...state.transactions]}}
export function transactionFingerprint(tx:Pick<Transaction,"date"|"type"|"amount"|"accountId"|"title"|"comment">){return[tx.date,tx.type,round(tx.amount),tx.accountId,normalize(tx.title??""),normalize(tx.comment??"")].join("|")}
function value(row:Record<string,string>,column?:string){return column?row[column]??"":""}function optional(value:string){return value.trim()||undefined}
function normalize(value:string){return value.trim().toLocaleLowerCase("ru-RU").replace(/ё/g,"е")}
function normalizeCurrency(value:string){const upper=value.trim().toUpperCase();const aliases:Record<string,string>={"₽":"RUB","РУБ":"RUB","Р":"RUB","$":"USD","€":"EUR","ЮАНЬ":"CNY"};return aliases[upper]??(upper.match(/^[A-Z]{3}$/)?.[0]??"")}
export function parseAmount(input:string){const cleaned=input.replace(/\s/g,"").replace(/[₽$€]/g,"").replace(/[^\d,.-]/g,"");if(!cleaned)return NaN;const lastComma=cleaned.lastIndexOf(","),lastDot=cleaned.lastIndexOf(".");let normalized=cleaned;if(lastComma>lastDot)normalized=cleaned.replace(/\./g,"").replace(",",".");else normalized=cleaned.replace(/,/g,"");return Math.abs(Number(normalized))}
export function normalizeDate(input:string){const text=input.trim();if(!text)return"";const iso=text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);if(iso)return validDate(+iso[1],+iso[2],+iso[3]);const local=text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);if(local){const year=+local[3]<100?2000+(+local[3]):+local[3];return validDate(year,+local[2],+local[1])}const parsed=new Date(text);return Number.isNaN(parsed.getTime())?"":parsed.toISOString().slice(0,10)}
function validDate(year:number,month:number,day:number){const date=new Date(year,month-1,day);return date.getFullYear()===year&&date.getMonth()===month-1&&date.getDate()===day?`${year}-${String(month).padStart(2,"0")}-${String(day).padStart(2,"0")}`:""}
function normalizeType(input:string,amountInput:string):TransactionType{const text=normalize(input);if(/доход|income|credit|поступ/.test(text))return"income";if(/перев|transfer/.test(text))return"transfer";if(/возмещ|refund|reimburse/.test(text))return"reimbursement";if(/инвест|investment/.test(text))return"investment";if(/расход|expense|debit|покуп/.test(text))return"expense";return /^\s*[-−]/.test(amountInput)?"expense":"income"}
function inferAccountType(name:string):AccountType{return/налич|cash/i.test(name)?"cash":/вклад|депозит/i.test(name)?"deposit":/накоп/i.test(name)?"savings":"debit"}
function stableId(prefix:string,input:string){let hash=2166136261;for(const char of normalize(input)){hash^=char.charCodeAt(0);hash=Math.imul(hash,16777619)}return`${prefix}-${(hash>>>0).toString(36)}`}
function splitLine(line:string,delimiter:string){const values:string[]=[];let current="",quoted=false;for(let i=0;i<line.length;i++){const char=line[i];if(char==='"'&&quoted&&line[i+1]==='"'){current+='"';i++}else if(char==='"')quoted=!quoted;else if(char===delimiter&&!quoted){values.push(current);current=""}else current+=char}values.push(current);return values}
function count(value:string,char:string){return value.split(char).length-1}function round(value:number){return Math.round(value*100)/100}
