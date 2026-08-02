import type { Account, AccountPurpose, AccountSubtype, AccountType, Category, CategoryLearningRule, ExchangeRate, FinanceState, FinancialProduct, InterestCapitalization, InterestFrequency, InvestmentAsset, OperationPart, PortfolioAssetType, Transaction, TransactionAllocation, TransactionType } from "../lib/types";
import { accountTypeIcon, canonicalAccountType } from "../lib/accountTypes";
import { rateToRub } from "../lib/currency";
import type { ImportAnswers, ImportCandidate, ImportColumnMapping, ImportCorrection, ImportIssueClass, ImportIssueGroup, ImportQuestion, ImportQuestionOption, ImportValidator, NormalizedImportFile, SmartImportPreview } from "../types/import";
import { ACCOUNT_TYPE_OPTIONS } from "../types/import";
import { CategoryMatcher } from "./categoryMatcher";
import { learnCategoryDecision } from "./categoryLearningService";
import { confidenceDecision, confidenceFactor } from "./confidence";

type ValidationOutput=Omit<SmartImportPreview,"mapping"|"headers"|"format"|"fileName"|"fileHash"|"sourceRows"|"batchId">;
type Context={
  file:NormalizedImportFile;
  mapping:ImportColumnMapping;
  state:FinanceState;
  batchId:string;
  answers:ImportAnswers;
  candidates:ImportCandidate[];
  questions:Map<string,ImportQuestion>;
  corrections:Map<string,ImportCorrection>;
  plannedAccounts:Map<string,Account>;
  plannedCategories:Map<string,Category>;
  skipped:Set<number>;
  fileCurrencies:string[];
  categoryLearning:CategoryLearningRule[];
};

const SKIP="__skip__";
const DEFER="__defer__";
const UNSPECIFIED="__unspecified__";

export class DefaultImportValidator implements ImportValidator {
  validate(file:NormalizedImportFile,mapping:ImportColumnMapping,state:FinanceState,batchId:string,answers:ImportAnswers):ValidationOutput{
    const context:Context={
      file,mapping,state,batchId,answers,candidates:[],questions:new Map(),
      corrections:new Map(file.corrections.map(item=>[item.id,{...item,rowIndexes:[...item.rowIndexes]}])),
      plannedAccounts:new Map(),plannedCategories:new Map(),skipped:new Set(),
      fileCurrencies:detectFileCurrencies(file,mapping),categoryLearning:[...(state.categoryLearning??[])]
    };
    for(const row of file.rows){
      try{recognizeRow(row.index,row.values,context)}
      catch(error){context.candidates.push(errorCandidate(row.index,batchId,error instanceof Error?error.message:"Строка не распознана"))}
    }
    const candidates=context.candidates.map(candidate=>context.skipped.has(candidate.rowIndex)?{...candidate,status:"skipped" as const,issueClass:"critical" as const,issues:[...candidate.issues,"Строка исключена пользователем."]}:candidate);
    const questions=[...context.questions.values()];
    const errors=[...file.errors];
    const corrections=[...context.corrections.values()];
    return{
      candidates,questions,corrections,errors,
      readyRows:uniqueRows(candidates.filter(item=>item.status==="ready")),
      skippedRows:file.skippedRows.length+uniqueRows(candidates.filter(item=>item.status==="skipped")),
      issueSummary:{autoFixed:corrections.reduce((sum,item)=>sum+item.count,0),suggested:questions.filter(item=>item.issueClass==="suggested").length,ambiguous:questions.filter(item=>item.issueClass==="ambiguous").length,critical:questions.filter(item=>item.issueClass==="critical").length+errors.length},
      canCommit:!errors.length&&candidates.some(item=>item.status==="ready"),categoryLearning:context.categoryLearning
    };
  }
}

function recognizeRow(rowIndex:number,row:Record<string,unknown>,context:Context){
  const kind=detectKind(row,context.mapping);
  if(kind==="account")return recognizeAccount(rowIndex,row,context);
  if(kind==="category")return recognizeCategory(rowIndex,row,context);
  if(kind==="loan"||kind==="deposit")return recognizeProduct(rowIndex,row,context,kind);
  if(kind==="investment")return recognizeInvestment(rowIndex,row,context);
  if(kind==="exchangeRate")return recognizeRate(rowIndex,row,context);
  return recognizeTransaction(rowIndex,row,context,kind==="transfer"?"transfer":undefined);
}

function recognizeAccount(rowIndex:number,row:Record<string,unknown>,context:Context){
  const name=text(answered(context,`row:${rowIndex}:title`,field(row,"account",context.mapping)??field(row,"title",context.mapping)));
  const currency=currencyValue(rowIndex,row,context,name);
  const rawType=text(answered(context,`row:${rowIndex}:accountType`,field(row,"accountType",context.mapping)??field(row,"type",context.mapping)));
  const signedBalance=numberValue(answered(context,`row:${rowIndex}:balance`,field(row,"balance",context.mapping)??field(row,"amount",context.mapping)));
  const inferred=inferAccountType(name,signedBalance,context.file.rows.map(item=>item.values));
  const selectedType=accountChoice(context.answers[`row:${rowIndex}:accountType`]);const explicit=context.answers[`row:${rowIndex}:accountType`]===UNSPECIFIED?"bank_account":selectedType?.type??accountType(rawType);
  const chosen=explicit??inferred.type;
  const issues:string[]=[];

  ask(context,{id:`row:${rowIndex}:title`,rowIndex,row,field:"title",prompt:"Не удалось определить название счёта",explanation:"Название нужно, чтобы отличать этот счёт в FinOK.",missing:!name,group:"accounts",issueClass:"critical",reason:"В исходной строке нет названия счёта.",impact:"Без названия счёт нельзя создать."});
  if(!explicit&&inferred.confidence<.84)askAccountType(context,`row:${rowIndex}:accountType`,rowIndex,row,name||"Новый счёт",inferred);
  if(!name)issues.push("Не указано название счёта.");
  if(!currency)issues.push("Не указана валюта счёта.");

  if(!explicit&&inferred.confidence>=.84)addCorrection(context,`account-type:${normalize(name)}`,rowIndex,"accountType",rawType||undefined,chosen,`Тип «${accountTypeLabel(chosen)}» определён по признакам: ${inferred.reason}`);
  const entity:Account={id:stableId("account",`${context.file.fileHash}|${name}|${currency}`),name:name||"Нераспознанный счёт",type:chosen,purpose:selectedType?.purpose??inferred.purpose,subtype:selectedType?.subtype,currency:currency||"",initialBalance:signedBalance??0,icon:accountTypeIcon(chosen),importBatchId:context.batchId};
  const status=candidateStatus(context,rowIndex,issues);
  context.candidates.push({id:`account:${rowIndex}`,rowIndex,kind:"account",entity,status,issues,confidence:issues.length?.45:Math.max(.62,inferred.confidence),issueClass:candidateIssueClass(context,rowIndex)});
  if(status==="ready")context.plannedAccounts.set(accountKey(name,currency||""),entity);
}

function recognizeCategory(rowIndex:number,row:Record<string,unknown>,context:Context){
  const name=text(answered(context,`row:${rowIndex}:title`,field(row,"category",context.mapping)??field(row,"title",context.mapping)));
  const rawType=normalize(text(answered(context,`row:${rowIndex}:type`,field(row,"type",context.mapping))));
  const type=rawType.includes("доход")||rawType==="income"?"income":rawType.includes("расход")||rawType==="expense"?"expense":undefined;
  const issues:string[]=[];
  ask(context,{id:`row:${rowIndex}:title`,rowIndex,row,field:"title",prompt:"Не удалось определить название категории",explanation:"Введите понятное название или пропустите строку.",missing:!name,group:"categories",issueClass:"critical",reason:"Название отсутствует.",impact:"Категорию нельзя создать без названия."});
  ask(context,{id:`row:${rowIndex}:type`,rowIndex,row,field:"type",prompt:"К каким операциям относится категория?",explanation:"Доходы и расходы хранятся в разных справочниках.",missing:!type,group:"categories",issueClass:"critical",reason:"В файле не указан тип категории.",impact:"Неверный выбор изменит классификацию операций.",options:[option("income","Доход"),option("expense","Расход")]});
  if(!name)issues.push("Не указано название категории.");if(!type)issues.push("Не указан тип категории.");
  const entityType=type??"expense";const entity:Category={id:stableId("category",`${context.file.fileHash}|${type}|${name}`),name:name||"Нераспознанная категория",type:entityType,icon:text(field(row,"icon",context.mapping))||suggestCategoryIcon(name,entityType,context.state.categories,context.categoryLearning),order:context.state.categories.length+context.plannedCategories.size,importBatchId:context.batchId};
  const status=candidateStatus(context,rowIndex,issues);context.candidates.push({id:`category:${rowIndex}`,rowIndex,kind:"category",entity,status,issues,confidence:issues.length?.45:.96,issueClass:candidateIssueClass(context,rowIndex)});if(status==="ready")context.plannedCategories.set(categoryKey(name,type??"expense"),entity);
}

function recognizeProduct(rowIndex:number,row:Record<string,unknown>,context:Context,kind:"loan"|"deposit"){
  const issues:string[]=[];
  const name=text(answered(context,`row:${rowIndex}:title`,field(row,"title",context.mapping)??field(row,"account",context.mapping)));
  const currency=currencyValue(rowIndex,row,context,name);
  const principal=parseMinor(answered(context,`row:${rowIndex}:amount`,field(row,"amount",context.mapping)??field(row,"balance",context.mapping)));
  const startDate=dateValue(answered(context,`row:${rowIndex}:startDate`,field(row,"startDate",context.mapping)??field(row,"date",context.mapping)));
  const annualRate=numberValue(answered(context,`row:${rowIndex}:interestRate`,field(row,"interestRate",context.mapping)));
  const frequency=interestFrequency(answered(context,`row:${rowIndex}:interestFrequency`,field(row,"interestFrequency",context.mapping)));
  const capitalization=capitalizationValue(answered(context,`row:${rowIndex}:capitalization`,field(row,"capitalization",context.mapping)));
  const account=resolveAccount(rowIndex,text(field(row,"account",context.mapping)),currency,text(field(row,"accountType",context.mapping)),context);
  askRequiredValue(context,rowIndex,row,"title","Название продукта",!name,"Без названия продукт нельзя отличить от других.","accounts");
  askRequiredValue(context,rowIndex,row,"amount","Не удалось определить текущую сумму",principal===undefined||principal<=0,"Без суммы расчёт продукта будет некорректным.","amounts");
  askRequiredValue(context,rowIndex,row,"startDate","Не удалось определить дату начала",!startDate,"Дата влияет на расчёт процентов.","dates");
  ask(context,{id:`row:${rowIndex}:interestRate`,rowIndex,row,field:"interestRate",prompt:"Процентная ставка неизвестна",explanation:`FinOK не будет создавать ложный расчёт для «${name||kind}». Введите ставку или отложите продукт.`,missing:annualRate===undefined,group:"other",issueClass:"critical",reason:"Ставка отсутствует в исходных данных.",impact:"Без ставки проценты нельзя рассчитать достоверно."});
  ask(context,{id:`row:${rowIndex}:interestFrequency`,rowIndex,row,field:"interestFrequency",prompt:"Как часто начисляются проценты?",explanation:"Выберите только если это указано в договоре или исходном приложении.",missing:!frequency,group:"other",issueClass:"ambiguous",reason:"Периодичность не распознана.",impact:"Периодичность меняет расчёт процентов.",options:[option("daily","Ежедневно"),option("monthly","Ежемесячно"),option("yearly","Ежегодно")]});
  ask(context,{id:`row:${rowIndex}:capitalization`,rowIndex,row,field:"capitalization",prompt:"Как учитываются проценты?",explanation:"Не выбирайте наугад: это влияет на итоговую сумму.",missing:!capitalization,group:"other",issueClass:"ambiguous",reason:"Капитализация не распознана.",impact:"Способ начисления меняет финансовый результат.",options:[option("capitalized","С капитализацией"),option("simple","Без капитализации")]});
  if(!name)issues.push("Не указано название продукта.");if(principal===undefined||principal<=0)issues.push("Не указана сумма продукта.");if(!currency)issues.push("Не указана валюта продукта.");if(!startDate)issues.push("Не указана дата начала.");if(!account)issues.push("Не выбран связанный счёт продукта.");if(annualRate===undefined)issues.push("Не указана годовая ставка.");if(!frequency)issues.push("Не указана периодичность процентов.");if(!capitalization)issues.push("Не указан способ капитализации.");
  const openingExchangeRate=account&&startDate?resolveRate(rowIndex,account.currency,startDate,row,context):undefined;if(account&&account.currency!=="RUB"&&!openingExchangeRate)issues.push("Не указан курс валюты счёта на дату открытия.");
  const entity:FinancialProduct={id:stableId(kind,`${context.file.fileHash}|${rowIndex}|${name}`),type:kind,name:name||"Нераспознанный продукт",principal:fromMinor(principal??0),currency:currency||"",annualRate:annualRate??0,interestFrequency:frequency??"monthly",capitalization:capitalization??"simple",startDate:startDate||"",endDate:dateValue(field(row,"endDate",context.mapping)),comment:text(field(row,"comment",context.mapping))||undefined,accountId:account?.id,openingExchangeRate,recordStatus:"active",events:[],importBatchId:context.batchId};
  const status=candidateStatus(context,rowIndex,issues);context.candidates.push({id:`${kind}:${rowIndex}`,rowIndex,kind,entity,status,issues,confidence:issues.length?.4:.98,issueClass:candidateIssueClass(context,rowIndex)});
}

function recognizeInvestment(rowIndex:number,row:Record<string,unknown>,context:Context){
  const issues:string[]=[];const name=text(answered(context,`row:${rowIndex}:assetName`,field(row,"assetName",context.mapping)??field(row,"title",context.mapping)));const amount=parseMinor(answered(context,`row:${rowIndex}:amount`,field(row,"amount",context.mapping)));const commission=parseMinor(field(row,"commission",context.mapping))??0;const currency=currencyValue(rowIndex,row,context,name);const date=dateValue(answered(context,`row:${rowIndex}:date`,field(row,"date",context.mapping)));const assetType=portfolioType(text(answered(context,`row:${rowIndex}:assetType`,field(row,"assetType",context.mapping)??field(row,"type",context.mapping))));const account=resolveAccount(rowIndex,text(field(row,"account",context.mapping)),currency,text(field(row,"accountType",context.mapping)),context);
  askRequiredValue(context,rowIndex,row,"assetName","Не удалось определить актив",!name,"Без названия или тикера актив нельзя создать.","other");askRequiredValue(context,rowIndex,row,"amount","Не удалось определить сумму покупки",amount===undefined||amount<=0,"Сумма влияет на стоимость портфеля.","amounts");askRequiredValue(context,rowIndex,row,"date","Не удалось определить дату покупки",!date,"Дата нужна для истории и курса.","dates");
  ask(context,{id:`row:${rowIndex}:assetType`,rowIndex,row,field:"assetType",prompt:"Какой это актив?",explanation:"Выберите наиболее подходящий вид.",missing:!assetType,group:"other",issueClass:"ambiguous",reason:"Тип актива не распознан.",impact:"Тип влияет на отображение и аналитику.",options:[option("stock","Акция"),option("bond","Облигация"),option("crypto","Криптовалюта"),option("currency","Валюта"),option("metal","Прочее / металл")]});
  const exchangeRate=resolveRate(rowIndex,currency,date,row,context);if(!name)issues.push("Не указан актив.");if(amount===undefined||amount<=0)issues.push("Не указана сумма покупки.");if(!currency)issues.push("Не указана валюта покупки.");if(!date)issues.push("Не указана дата покупки.");if(!assetType)issues.push("Не указан тип актива.");if(!account)issues.push("Не выбран счёт покупки.");if(currency&&currency!=="RUB"&&!exchangeRate)issues.push("Не указан курс валюты покупки.");
  const entity:InvestmentAsset={id:stableId("investment",`${context.file.fileHash}|${rowIndex}|${name}`),assetType:assetType??"stock",name:name||"Нераспознанный актив",purchaseAmount:fromMinor(amount??0),purchaseCommission:fromMinor(commission),purchaseCommissionCurrency:currency||"",purchaseExchangeRate:exchangeRate,purchaseCommissionExchangeRate:exchangeRate,purchaseAccountExchangeRate:account&&date?rateToRub(account.currency,date,context.state.exchangeRates)??(account.currency==="RUB"?1:undefined):undefined,purchaseAccountId:account?.id??"",quantity:numberValue(field(row,"quantity",context.mapping)),currency:currency||"",purchaseDate:date||"",status:"open",comment:text(field(row,"comment",context.mapping))||undefined,recordStatus:"active",importBatchId:context.batchId};const status=candidateStatus(context,rowIndex,issues);context.candidates.push({id:`investment:${rowIndex}`,rowIndex,kind:"investment",entity,status,issues,confidence:issues.length?.4:.96,issueClass:candidateIssueClass(context,rowIndex)});
}

function recognizeRate(rowIndex:number,row:Record<string,unknown>,context:Context){
  const currency=currencyValue(rowIndex,row,context);const date=dateValue(answered(context,`row:${rowIndex}:date`,field(row,"date",context.mapping)));const rate=numberValue(answered(context,`row:${rowIndex}:rateToRub`,field(row,"rateToRub",context.mapping)??field(row,"amount",context.mapping)));const issues:string[]=[];
  askRequiredValue(context,rowIndex,row,"date","Не удалось определить дату курса",!date,"Дата нужна, чтобы не применить курс к неправильному периоду.","dates");askRequiredValue(context,rowIndex,row,"rateToRub","Не удалось определить курс",rate===undefined||rate<=0,"Курс должен быть больше нуля.","amounts");if(!currency||currency==="RUB")issues.push("Укажите иностранную валюту.");if(!date)issues.push("Не указана дата курса.");if(rate===undefined||rate<=0)issues.push("Курс должен быть больше нуля.");
  const entity:ExchangeRate={id:stableId("rate",`${currency}|${date}|${rate}`),currency:currency||"",date:date||"",rateToRub:rate??0,importBatchId:context.batchId};const status=candidateStatus(context,rowIndex,issues);context.candidates.push({id:`rate:${rowIndex}`,rowIndex,kind:"exchangeRate",entity,status,issues,confidence:issues.length?.4:.99,issueClass:candidateIssueClass(context,rowIndex)});
}

function recognizeTransaction(rowIndex:number,row:Record<string,unknown>,context:Context,forcedType?:"transfer"){
  const rawAmount=answered(context,`row:${rowIndex}:amount`,field(row,"amount",context.mapping));const minor=parseMinor(rawAmount);const signed=numberValue(rawAmount);const rawType=normalize(text(field(row,"type",context.mapping)));const type:TransactionType=forcedType??transactionType(rawType,signed);const issues:string[]=[];const date=dateValue(answered(context,`row:${rowIndex}:date`,field(row,"date",context.mapping)));let currency=currencyValue(rowIndex,row,context,text(field(row,"account",context.mapping)));const accountName=text(field(row,"account",context.mapping));let account=resolveAccount(rowIndex,accountName,currency,text(field(row,"accountType",context.mapping)),context);if(!currency&&account)currency=account.currency;
  askRequiredValue(context,rowIndex,row,"amount","Не удалось определить сумму операции",minor===undefined||minor===0,"Без суммы операция не изменит баланс корректно.","amounts");askRequiredValue(context,rowIndex,row,"date","Не удалось определить дату операции",!date,"Дата определяет период и порядок операций.","dates");if(minor===undefined||minor===0)issues.push("Не указана сумма операции.");if(!date)issues.push("Не указана дата операции.");if(!currency)issues.push("Не указана валюта операции.");if(!account)issues.push("Не выбран счёт операции.");
  let destination:Account|undefined;
  if(type==="transfer"){
    const explicitDestination=text(field(row,"destinationAccount",context.mapping));const inferredDestination=explicitDestination||inferTransferDestination(rowIndex,row,context);
    destination=resolveAccount(rowIndex,inferredDestination,currency,undefined,context,"destinationAccount",account?.id);
    if(!destination)issues.push("Не выбран счёт назначения перевода.");
    else if(!explicitDestination)addCorrection(context,`transfer-pair:${rowIndex}`,rowIndex,"destinationAccount",undefined,destination.name,"Связана встречная строка перевода с той же датой и суммой");
  }
  const allocations=type==="income"||type==="expense"?resolveAllocations(rowIndex,row,Math.abs(minor??0),currency||"",type,context):{items:[] as TransactionAllocation[]};if(allocations.error)issues.push(allocations.error);
  const category=allocations.items.length?undefined:resolveCategory(rowIndex,text(field(row,"category",context.mapping)),type==="income"?"income":"expense",context);
  const rate=resolveRate(rowIndex,currency,date,row,context);if(currency&&currency!=="RUB"&&!rate)issues.push("Не указан курс валюты на дату операции.");
  const total=Math.abs(minor??0);const payments=resolvePayments(rowIndex,row,total,currency||"",type,account,rate??1,context);if(payments.error)issues.push(payments.error);const baseAmount=fromMinor(total)*(rate??1);
  const parts:OperationPart[]=type==="transfer"&&account&&destination?[part(`${rowIndex}:out`,account,total,currency||account.currency,rate??1,"out",context.batchId),part(`${rowIndex}:in`,destination,total,destination.currency,rate??1,"in",context.batchId)]:payments.items;
  const normalizedAllocations=allocations.items.map(item=>({...item,exchangeRate:rate??1,baseAmount:item.amount*(rate??1)}));const entity:Transaction={id:stableId("operation",`${context.file.fileHash}|${rowIndex}|${date}|${type}|${total}|${account?.id}`),type,amount:fromMinor(total),baseAmount,accountId:account?.id??"",destinationAccountId:destination?.id,categoryId:category?.id??normalizedAllocations[0]?.categoryId,title:text(field(row,"title",context.mapping))||undefined,date:date||"",comment:text(field(row,"comment",context.mapping))||undefined,parts,allocations:normalizedAllocations.length>1?normalizedAllocations:undefined,relatedAccountIds:parts.map(item=>item.accountId),importSource:"smart-import",sourceFileHash:context.file.fileHash,sourceRecordIndex:rowIndex,importBatchId:context.batchId};
  const structural=issues.some(item=>/не совпадает|поврежден|должна/.test(item));const status=candidateStatus(context,rowIndex,issues,structural);context.candidates.push({id:`${type}:${rowIndex}`,rowIndex,kind:type==="transfer"?"transfer":"transaction",entity,status,issues,confidence:issues.length?.45:.97,issueClass:candidateIssueClass(context,rowIndex)});
  const commission=parseMinor(field(row,"commission",context.mapping));if(commission&&commission>0&&account){const commissionAmount=fromMinor(commission);const commissionEntity:Transaction={id:stableId("commission",`${context.file.fileHash}|${rowIndex}|${date}|${commission}|${account.id}`),type:"expense",amount:commissionAmount,baseAmount:commissionAmount*(rate??1),accountId:account.id,title:`Комиссия${entity.title?`: ${entity.title}`:""}`,date:date||"",comment:"Комиссия из импортированного файла",parts:[part(`${rowIndex}:commission`,account,commission,currency||account.currency,rate??1,"out",context.batchId)],relatedAccountIds:[account.id],importSource:"smart-import",sourceFileHash:context.file.fileHash,sourceRecordIndex:rowIndex,importBatchId:context.batchId};context.candidates.push({id:`commission:${rowIndex}`,rowIndex,kind:"transaction",entity:commissionEntity,status,issues:[...issues],confidence:issues.length?.45:.96,issueClass:candidateIssueClass(context,rowIndex)})}
}

function resolveAccount(rowIndex:number,name:string,currency:string|undefined,rawType:string|undefined,context:Context,role:"account"|"destinationAccount"="account",excludeId?:string):Account|undefined{
  const id=name?`account:${normalize(name)}:type`:`row:${rowIndex}:${role}`;
  if(!name){
    const answer=context.answers[id];
    if(answer===SKIP){context.skipped.add(rowIndex);return}
    const found=context.state.accounts.find(item=>item.id===answer&&!item.archived&&item.id!==excludeId);if(found)return found;
    const available=context.state.accounts.filter(item=>!item.archived&&item.id!==excludeId);
    if(available.length===1){addCorrection(context,`account:single:${rowIndex}`,rowIndex,role,undefined,available[0].name,"Выбран единственный доступный счёт");return available[0]}
    if(answer&&answer!==DEFER&&answer!==UNSPECIFIED){return createPlannedAccount(answer,currency??context.fileCurrencies[0]??"",rowIndex,"bank_account",context,.6)}
    ask(context,{id,rowIndex,row:rowAt(context,rowIndex),field:role,prompt:role==="destinationAccount"?"Куда зачислить перевод?":"Какой счёт относится к операции?",explanation:available.length?"Выберите счёт FinOK или введите название нового.":"В файле нет названия. Можно создать счёт вручную, пропустить строку или отложить решение.",missing:true,group:role==="destinationAccount"?"transfers":"accounts",issueClass:"critical",reason:"Обязательная связь со счётом не определена.",impact:role==="destinationAccount"?"Без второго счёта перевод нарушит целостность баланса.":"Без счёта движение денег невозможно записать.",options:available.map(item=>option(item.id,`${item.icon} ${item.name}`,item.currency))});return;
  }
  const matching=context.state.accounts.find(item=>normalize(item.name)===normalize(name)&&(!currency||item.currency===currency));if(matching)return matching;
  const planned=context.plannedAccounts.get(accountKey(name,currency||""));if(planned){const pending=context.questions.get(id);if(pending&&!pending.rowIndexes.includes(rowIndex))pending.rowIndexes.push(rowIndex);return planned}
  const answer=context.answers[id];if(answer===SKIP){context.skipped.add(rowIndex);return}
  const selected=accountChoice(answer);const explicit=answer===UNSPECIFIED?"bank_account":selected?.type??accountType(text(answer&&answer!==DEFER?answer:rawType));const inferred=inferAccountType(name,undefined,context.file.rows.map(item=>item.values));const type=explicit??inferred.type;
  if(!explicit&&inferred.confidence<.84)askAccountType(context,id,rowIndex,rowAt(context,rowIndex),name,inferred);
  else if(!explicit)addCorrection(context,`account-type:${normalize(name)}`,rowIndex,"accountType",rawType||undefined,type,`Тип «${accountTypeLabel(type)}» определён по признакам: ${inferred.reason}`);
  if(!currency)return;
  return createPlannedAccount(name,currency,rowIndex,type,context,inferred.confidence,selected?.purpose??inferred.purpose,selected?.subtype);
}

function createPlannedAccount(name:string,currency:string,rowIndex:number,type:AccountType,context:Context,confidence:number,purpose?:AccountPurpose,subtype?:AccountSubtype){
  if(!currency)return;const entity:Account={id:stableId("account",`${context.file.fileHash}|${name}|${currency}`),name,type:canonicalAccountType(type),purpose,subtype,currency,initialBalance:0,icon:accountTypeIcon(type),importBatchId:context.batchId};context.plannedAccounts.set(accountKey(name,currency),entity);context.candidates.push({id:`account:auto:${entity.id}`,rowIndex,kind:"account",entity,status:"ready",issues:confidence<.84?["Тип выбран на общем уровне; его можно уточнить."]:[],confidence,issueClass:confidence<.84?"suggested":undefined});return entity;
}

function resolveCategory(rowIndex:number,name:string,type:"income"|"expense",context:Context):Category|undefined{
  if(!name)return;
  const exact=context.state.categories.find(item=>normalize(item.name)===normalize(name)&&item.type===type&&!item.archived);if(exact)return exact;
  const similar=findSimilarCategory(name,type,context.state.categories,context.categoryLearning);if(similar?.shouldMerge){addCorrection(context,`category-match:${type}:${normalize(name)}`,rowIndex,"category",name,similar.category.name,`Категория сопоставлена семантически с уверенностью ${Math.round(similar.confidence*100)}%`);return similar.category}
  const planned=context.plannedCategories.get(categoryKey(name,type));if(planned)return planned;
  const id=`category:${type}:${normalize(name)}`;const answer=context.answers[id];if(answer===SKIP){context.skipped.add(rowIndex);return}if(answer===UNSPECIFIED)return;if(answer&&answer!==DEFER){const existing=context.state.categories.find(item=>item.id===answer&&item.type===type);if(existing){context.categoryLearning=learnCategoryDecision(context.categoryLearning,{sourceText:name,type,targetCategoryId:existing.id,icon:existing.icon,source:"bank_csv"});return existing}if(answer==="create"){const entity:Category={id:stableId("category",`${context.file.fileHash}|${type}|${name}`),name,type,icon:suggestCategoryIcon(name,type,context.state.categories,context.categoryLearning),order:context.state.categories.length+context.plannedCategories.size,importBatchId:context.batchId};context.categoryLearning=learnCategoryDecision(context.categoryLearning,{sourceText:name,type,targetCategoryId:entity.id,icon:entity.icon,source:"bank_csv"});context.plannedCategories.set(categoryKey(name,type),entity);context.candidates.push({id:`category:auto:${entity.id}`,rowIndex,kind:"category",entity,status:"ready",issues:[],confidence:.85});return entity}}
  const candidates=context.state.categories.filter(item=>item.type===type&&!item.archived).map(item=>option(item.id,`${item.icon} ${item.name}`));const recommendation=similar?option(similar.category.id,`${similar.category.icon} ${similar.category.name}`,`Семантическое сходство ${Math.round(similar.confidence*100)}%`,true):option("create",`Создать «${name}»`,suggestCategoryIcon(name,type,context.state.categories,context.categoryLearning),true);
  ask(context,{id,rowIndex,row:rowAt(context,rowIndex),field:"category",prompt:`Куда отнести «${name}»?`,explanation:"Это решение применяется ко всем строкам с таким названием. Можно оставить операции без категории и продолжить импорт.",missing:true,group:"categories",issueClass:"suggested",reason:"Точного совпадения с существующей категорией нет.",impact:"Баланс не изменится; выбор влияет только на аналитику расходов.",options:[recommendation,...candidates.filter(item=>item.value!==recommendation.value),option(UNSPECIFIED,"Импортировать без категории","Категорию можно назначить позже")],recommendation,applyScope:"same_value"});return;
}

function resolveAllocations(rowIndex:number,row:Record<string,unknown>,totalMinor:number,currency:string,type:"income"|"expense",context:Context):{items:TransactionAllocation[];error?:string}{
  const values=parseStructuredList(field(row,"allocations",context.mapping));if(!values.length)return{items:[]};const items:TransactionAllocation[]=[];for(const [index,value] of values.entries()){const category=resolveCategory(rowIndex,text(value.category??value.name),type,context);const amount=parseMinor(value.amount);if(!category||amount===undefined)continue;items.push({id:`allocation:${rowIndex}:${index}`,categoryId:category.id,amount:fromMinor(amount),currency,exchangeRate:1,baseAmount:fromMinor(amount)})}const sum=items.reduce((value,item)=>value+toMinor(item.amount),0);return sum!==totalMinor?{items,error:"Сумма распределения по категориям не совпадает с суммой операции."}:{items};
}

function resolvePayments(rowIndex:number,row:Record<string,unknown>,totalMinor:number,currency:string,type:TransactionType,fallback:Account|undefined,rate:number,context:Context):{items:OperationPart[];error?:string}{
  const values=parseStructuredList(field(row,"payments",context.mapping));if(!values.length)return{items:fallback?[part(`${rowIndex}:0`,fallback,totalMinor,currency||fallback.currency,rate,type==="income"?"in":"out",context.batchId)]:[]};const items:OperationPart[]=[];for(const [index,value] of values.entries()){const itemCurrency=normalizeCurrency(text(value.currency))||currency;const account=resolveAccount(rowIndex,text(value.account??value.name),itemCurrency,text(value.accountType),context);const amount=parseMinor(value.amount);if(account&&amount!==undefined)items.push(part(`${rowIndex}:${index}`,account,amount,itemCurrency,rate,type==="income"?"in":"out",context.batchId))}const sum=items.reduce((value,item)=>value+toMinor(item.amount),0);return sum!==totalMinor?{items,error:"Сумма источников оплаты не совпадает с суммой операции."}:{items};
}

function resolveRate(rowIndex:number,currency:string|undefined,date:string|undefined,row:Record<string,unknown>,context:Context):number|undefined{
  if(!currency||currency==="RUB")return 1;const explicit=numberValue(answered(context,`row:${rowIndex}:rate`,field(row,"rateToRub",context.mapping)));const stored=date?rateToRub(currency,date,context.state.exchangeRates):undefined;const value=explicit??stored;
  ask(context,{id:`row:${rowIndex}:rate`,rowIndex,row,field:"rate",prompt:`Не удалось определить курс ${currency}`,explanation:`Укажите, сколько рублей стоила 1 ${currency} на дату ${date||"операции"}.`,missing:!value,group:"amounts",issueClass:"critical",reason:"В файле и сохранённых курсах нет значения на эту дату.",impact:"Без курса нельзя корректно сравнить суммы и посчитать баланс."});return value;
}

function currencyValue(rowIndex:number,row:Record<string,unknown>,context:Context,accountName?:string){
  const explicit=normalizeCurrency(text(field(row,"currency",context.mapping)));const answer=normalizeCurrency(context.answers[`row:${rowIndex}:currency`]??"");if(explicit||answer)return explicit||answer;
  const existing=accountName?context.state.accounts.find(item=>normalize(item.name)===normalize(accountName)):undefined;if(existing){addCorrection(context,`currency:account:${rowIndex}`,rowIndex,"currency",undefined,existing.currency,"Валюта взята из совпавшего счёта FinOK");return existing.currency}
  if(context.fileCurrencies.length===1){addCorrection(context,"currency:file",rowIndex,"currency",undefined,context.fileCurrencies[0],"Использована единственная валюта файла");return context.fileCurrencies[0]}
  const options=[...new Set([context.state.baseCurrency,...context.state.accounts.map(item=>item.currency),...context.fileCurrencies,"USD","EUR"])].map(value=>option(value,value));
  ask(context,{id:`row:${rowIndex}:currency`,rowIndex,row,field:"currency",prompt:"Не удалось определить валюту",explanation:context.fileCurrencies.length>1?"В файле несколько валют, поэтому автоматический выбор изменил бы итог.":"Укажите валюту или пропустите строку.",missing:true,group:"other",issueClass:"critical",reason:"В исходной строке нет однозначного обозначения валюты.",impact:"Неверная валюта исказит баланс и конвертацию.",options});return;
}

function askAccountType(context:Context,id:string,rowIndex:number,row:Record<string,unknown>,name:string,inferred:ReturnType<typeof inferAccountType>){
  const recommendation=option(inferred.type,accountTypeLabel(inferred.type),inferred.reason,true);
  ask(context,{id,rowIndex,row,field:"accountType",prompt:`Какой тип у счёта «${name}»?`,explanation:`Предлагаем: ${accountTypeLabel(inferred.type)}. Тип можно уточнить позже.`,missing:true,group:"accounts",issueClass:"suggested",confidence:inferred.confidence>=.75?"medium":"low",reason:inferred.reason,impact:"Тип влияет на группировку денег и долгов, но не меняет сумму операций.",options:[recommendation,...ACCOUNT_TYPE_OPTIONS.filter(item=>item.value!==inferred.type).map(item=>option(item.value,item.label,item.description)),option(UNSPECIFIED,"Не уверен","Сохранить как банковский счёт без точного подтипа")],recommendation,applyScope:"account"});
}

function askRequiredValue(context:Context,rowIndex:number,row:Record<string,unknown>,fieldName:string,prompt:string,missing:boolean,impact:string,group:ImportIssueGroup){ask(context,{id:`row:${rowIndex}:${fieldName}`,rowIndex,row,field:fieldName,prompt,explanation:"Показываем исходную строку ниже — файл искать не нужно.",missing,group,issueClass:"critical",reason:"Значение отсутствует или не прошло проверку.",impact})}

function ask(context:Context,input:{id:string;rowIndex:number;row:Record<string,unknown>;field:string;prompt:string;explanation:string;missing:boolean;group:ImportIssueGroup;issueClass:"suggested"|"ambiguous"|"critical";reason:string;impact:string;options?:ImportQuestionOption[];recommendation?:ImportQuestionOption;applyScope?:ImportQuestion["applyScope"];confidence?:ImportQuestion["confidence"]}){
  if(!input.missing)return;const answer=context.answers[input.id];if(answer===SKIP){context.skipped.add(input.rowIndex);return}
  const current=context.questions.get(input.id);if(current){if(!current.rowIndexes.includes(input.rowIndex))current.rowIndexes.push(input.rowIndex);return}
  const options=dedupeOptions(input.options?.filter(item=>item.valid)??[]);if(!options.length)options.push(option("__manual__","Ввести вручную","Свободный ввод с проверкой"));
  const confidence=input.confidence??(input.issueClass==="suggested"?"medium":"low");const score=confidence==="high"?.93:confidence==="medium"?.68:.35;const decision=confidenceDecision({score,threshold:.84,method:`import_${input.field}`,factors:[confidenceFactor("source",input.recommendation?"Признаки и рекомендация":"Данные источника",score,1,input.reason)]});
  context.questions.set(input.id,{id:input.id,rowIndexes:[input.rowIndex],field:input.field,prompt:input.prompt,explanation:input.explanation,group:input.group,issueClass:input.issueClass,confidence,decision,reason:input.reason,impact:input.impact,context:questionContext(input.rowIndex,input.row,context),options,recommendation:input.recommendation,allowManual:true,allowSkip:true,allowDefer:true,applyScope:input.applyScope??"row"});
}

function questionContext(rowIndex:number,row:Record<string,unknown>,context:Context){
  const raw=context.file.rawRows.find(item=>item.index===rowIndex)?.values??row;const position=context.file.rows.findIndex(item=>item.index===rowIndex);const neighborRows=context.file.rows.slice(Math.max(0,position-1),position+2).filter(item=>item.index!==rowIndex).map(item=>({rowIndex:item.index,values:item.values}));
  return{rowIndex,rawValues:raw,transformedValues:row,neighborRows,date:text(field(row,"date",context.mapping)),description:text(field(row,"title",context.mapping)??field(row,"comment",context.mapping)),amount:text(field(row,"amount",context.mapping)),account:text(field(row,"account",context.mapping)),currency:text(field(row,"currency",context.mapping))};
}

function inferAccountType(name:string,balance:number|undefined,rows:Array<Record<string,unknown>>):{type:AccountType;purpose?:AccountPurpose;confidence:number;reason:string}{
  const value=normalize(name);const corpus=normalize(rows.filter(row=>Object.values(row).some(item=>normalize(text(item))===value)).map(row=>Object.values(row).join(" ")).join(" "));
  if(/налич|cash|кэш/.test(value))return{type:"cash",confidence:.98,reason:"название счёта указывает на наличные"};
  if(/кредитк|credit card/.test(value)||((balance??0)<0&&/процент|minimal|min payment|минимальн/.test(corpus)))return{type:"credit_card",purpose:"everyday",confidence:.96,reason:"отрицательный баланс и признаки кредитных операций"};
  if(/ипотек|рассроч|кредит(?!к)/.test(value))return{type:"loan",confidence:.92,reason:"название указывает на долговой продукт"};
  if(/вклад|депозит|deposit/.test(value)||/капитализац|дата окончания|срок вклада/.test(corpus))return{type:"deposit",purpose:"savings",confidence:.95,reason:"есть признаки ставки или фиксированного срока"};
  if(/накоп|копил|сбереж|saving/.test(value))return{type:"savings_account",purpose:"savings",confidence:.92,reason:"название указывает на накопления без фиксированного срока"};
  if(/крипт|crypto|binance|bybit/.test(value)||/btc|eth|usdt/.test(corpus))return{type:"crypto_wallet",purpose:"investment",confidence:.96,reason:"найдены названия криптовалют или криптосервиса"};
  if(/брокер|broker|иис|инвест/.test(value)||/дивиденд|купон|тикер|акци|облигац/.test(corpus))return{type:"brokerage",purpose:"investment",confidence:.94,reason:"есть сделки или признаки инвестиционных инструментов"};
  if(/юмани|yoomoney|paypal|кошел[её]к|wallet/.test(value))return{type:"electronic_wallet",confidence:.9,reason:"название соответствует электронному кошельку"};
  if(/зарплат/.test(value))return{type:"bank_account",purpose:"salary",confidence:.9,reason:"название указывает на зарплатное назначение счёта"};
  if(/карт|card|сбер|т.?банк|альфа|втб/.test(value))return{type:(balance??0)<0?"credit_card":"debit_card",purpose:"everyday",confidence:(balance??0)<0?.88:.86,reason:(balance??0)<0?"название банка и отрицательный остаток":"название банка или карты и обычные платежи"};
  return{type:"bank_account",confidence:.62,reason:"точных признаков подтипа нет; безопасно выбран общий банковский счёт"};
}

function inferTransferDestination(rowIndex:number,row:Record<string,unknown>,context:Context){const amount=numberValue(field(row,"amount",context.mapping));const date=dateValue(field(row,"date",context.mapping));const source=normalize(text(field(row,"account",context.mapping)));if(amount===undefined||!date)return"";const match=context.file.rows.find(item=>item.index!==rowIndex&&dateValue(field(item.values,"date",context.mapping))===date&&Math.abs(numberValue(field(item.values,"amount",context.mapping))??NaN)===Math.abs(amount)&&Math.sign(numberValue(field(item.values,"amount",context.mapping))??0)===-Math.sign(amount)&&normalize(text(field(item.values,"account",context.mapping)))!==source);return match?text(field(match.values,"account",context.mapping)):""}
function detectFileCurrencies(file:NormalizedImportFile,mapping:ImportColumnMapping){return[...new Set(file.rows.map(row=>normalizeCurrency(text(field(row.values,"currency",mapping)))).filter(Boolean))]}
function findSimilarCategory(name:string,type:"income"|"expense",categories:Category[],learning:CategoryLearningRule[]){const result=new CategoryMatcher(categories,{learning}).match({name,type});const first=result.alternatives[0];return first?{...first,shouldMerge:result.shouldMerge}:undefined}
function addCorrection(context:Context,id:string,rowIndex:number,field:string,before:string|undefined,after:string|undefined,reason:string){const current=context.corrections.get(id);if(current){current.count+=1;if(!current.rowIndexes.includes(rowIndex))current.rowIndexes.push(rowIndex);return}context.corrections.set(id,{id,rowIndexes:[rowIndex],field,before,after,reason,count:1})}
function candidateStatus(context:Context,rowIndex:number,issues:string[],structural=false){if(context.skipped.has(rowIndex))return"skipped" as const;if(structural)return"error" as const;return issues.length?"needsReview" as const:"ready" as const}
function candidateIssueClass(context:Context,rowIndex:number):ImportIssueClass|undefined{const questions=[...context.questions.values()].filter(item=>item.rowIndexes.includes(rowIndex));return questions.some(item=>item.issueClass==="critical")?"critical":questions.some(item=>item.issueClass==="ambiguous")?"ambiguous":questions.some(item=>item.issueClass==="suggested")?"suggested":undefined}
function rowAt(context:Context,rowIndex:number){return context.file.rows.find(item=>item.index===rowIndex)?.values??{}}
function uniqueRows(candidates:ImportCandidate[]){return new Set(candidates.map(item=>item.rowIndex)).size}
function option(value:string,label:string,description?:string,recommended=false):ImportQuestionOption{return{value,label,description,recommended:recommended||undefined,valid:true}}
function dedupeOptions(options:ImportQuestionOption[]){return[...new Map(options.map(item=>[item.value,item])).values()]}
function field(row:Record<string,unknown>,name:keyof ImportColumnMapping,mapping:ImportColumnMapping){const column=mapping[name];return column?row[column]:undefined}
function answered(context:Context,id:string,value:unknown){const answer=context.answers[id];return answer&&![SKIP,DEFER,UNSPECIFIED].includes(answer)?answer:value}
function detectKind(row:Record<string,unknown>,mapping:ImportColumnMapping){const entity=normalize(text(field(row,"entity",mapping)??row._entity));const type=normalize(text(field(row,"productType",mapping)??field(row,"type",mapping)));if(/account|сч[её]т/.test(entity))return"account";if(/category|катег/.test(entity))return"category";if(/exchange.?rate|курс/.test(entity))return"exchangeRate";if(/investment|инвест/.test(entity)||/investment|инвест/.test(type))return"investment";if(/loan|credit product|кредит/.test(entity)||/loan|кредит/.test(type))return"loan";if(/deposit|вклад/.test(entity)||/deposit|вклад/.test(type))return"deposit";if(/transfer|перевод/.test(entity)||/transfer|перевод/.test(type))return"transfer";return"transaction"}
function transactionType(value:string,signed:number|undefined):TransactionType{if(/transfer|перевод/.test(value))return"transfer";if(/income|доход|зачис/.test(value))return"income";if(/expense|расход|списан/.test(value))return"expense";if(/investment|инвест/.test(value))return"investment";return signed!==undefined&&signed>0?"income":"expense"}
function accountType(value:string):AccountType|undefined{const normalized=normalize(value);if(!normalized)return;if(/cash|налич/.test(normalized))return"cash";if(/credit.?card|кредитн.*карт/.test(normalized))return"credit_card";if(/debit|дебет|virtual.?card|виртуальн.*карт/.test(normalized))return"debit_card";if(/bank.?account|расчетн|расчётн|зарплатн/.test(normalized))return"bank_account";if(/saving|накоп/.test(normalized))return"savings_account";if(/deposit|вклад/.test(normalized))return"deposit";if(/mortgage|ипотек|installment|рассроч|loan|потребительск.*кредит/.test(normalized))return"loan";if(/crypto|крипт/.test(normalized))return"crypto_wallet";if(/electronic|электрон|paypal|юмани|yoomoney/.test(normalized))return"electronic_wallet";if(/investment|инвест|broker|брокер|иис/.test(normalized))return"brokerage";if(/other|друг/.test(normalized))return"other";return undefined}
function accountChoice(value:string|undefined){if(!value||[SKIP,DEFER,UNSPECIFIED].includes(value))return;const [rawType,rawSubtype,rawPurpose]=value.split("|");const type=accountType(rawType);if(!type)return;return{type,purpose:rawPurpose as AccountPurpose||undefined,subtype:rawSubtype as AccountSubtype||undefined}}
function accountTypeLabel(type:AccountType){return ACCOUNT_TYPE_OPTIONS.find(item=>item.value===canonicalAccountType(type))?.label??"Другой счёт"}
function portfolioType(value:string):PortfolioAssetType|undefined{const normalized=normalize(value);if(/stock|акци/.test(normalized))return"stock";if(/bond|облигац/.test(normalized))return"bond";if(/crypto|крипт/.test(normalized))return"crypto";if(/currency|валют/.test(normalized))return"currency";if(/metal|металл|other|проч/.test(normalized))return"metal";return undefined}
function interestFrequency(value:unknown):InterestFrequency|undefined{const normalized=normalize(text(value));if(/daily|ежеднев/.test(normalized))return"daily";if(/monthly|ежемесяч/.test(normalized))return"monthly";if(/yearly|annual|ежегод/.test(normalized))return"yearly";return undefined}
function capitalizationValue(value:unknown):InterestCapitalization|undefined{const normalized=normalize(text(value));if(/capitalized|капитализац|да/.test(normalized))return"capitalized";if(/simple|без капитализац|нет/.test(normalized))return"simple";return undefined}
function part(id:string,account:Account,amountMinor:number,currency:string,rate:number,direction:"in"|"out",batchId:string):OperationPart{return{id:`part:${batchId}:${id}`,operationGroupId:batchId,accountId:account.id,currency,amount:fromMinor(amountMinor),exchangeRate:rate,baseAmount:fromMinor(amountMinor)*rate,direction}}
function parseStructuredList(value:unknown):Array<Record<string,unknown>>{if(Array.isArray(value))return value.filter(isRecord);if(typeof value!=="string"||!value.trim())return[];try{const parsed=JSON.parse(value);return Array.isArray(parsed)?parsed.filter(isRecord):[]}catch{return value.split("|").map(item=>{const [name,amount]=item.split(":");return{name:name?.trim(),account:name?.trim(),category:name?.trim(),amount:amount?.trim()}})}}
function parseMinor(value:unknown):number|undefined{const number=numberValue(value);return number===undefined?undefined:Math.round(Math.abs(number)*100)}
function numberValue(value:unknown):number|undefined{if(typeof value==="number")return Number.isFinite(value)?value:undefined;if(typeof value!=="string")return undefined;const clean=value.replace(/[\s\u00A0₽$€]/g,"").replace(/−/g,"-").replace(/,(?=\d{1,2}$)/,".").replace(/,(?=\d{3}(?:\D|$))/g,"");const number=Number(clean);return Number.isFinite(number)?number:undefined}
function fromMinor(value:number){return value/100}function toMinor(value:number){return Math.round(value*100)}
function dateValue(value:unknown):string|undefined{if(typeof value!=="string"&&typeof value!=="number")return undefined;const textValue=String(value).trim();const iso=textValue.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);if(iso)return`${iso[1]}-${iso[2].padStart(2,"0")}-${iso[3].padStart(2,"0")}`;const ru=textValue.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?:\D|$)/);if(ru){const year=ru[3].length===2?`20${ru[3]}`:ru[3];return`${year}-${ru[2].padStart(2,"0")}-${ru[1].padStart(2,"0")}`}return undefined}
function normalizeCurrency(value:string){const upper=value.trim().toUpperCase();const aliases:Record<string,string>={"₽":"RUB","РУБ":"RUB","РУБ.":"RUB","RUR":"RUB","$":"USD","€":"EUR"};return aliases[upper]??(/^[A-Z]{3}$/.test(upper)?upper:"")}
function suggestCategoryIcon(name:string,type:"income"|"expense",categories:Category[],learning:CategoryLearningRule[]){return new CategoryMatcher(categories,{learning}).suggestIcon({name,type}).icon}
function accountKey(name:string,currency:string){return`${normalize(name)}|${currency}`}function categoryKey(name:string,type:string){return`${type}|${normalize(name)}`}
function stableId(prefix:string,value:string){let hash=2166136261;for(const char of normalize(value)){hash^=char.charCodeAt(0);hash=Math.imul(hash,16777619)}return`${prefix}-${(hash>>>0).toString(36)}`}
function normalize(value:string){return value.trim().toLocaleLowerCase("ru-RU").replace(/ё/g,"е").replace(/\s+/g," ")}function text(value:unknown){return typeof value==="string"?value.trim():typeof value==="number"?String(value):""}
function isRecord(value:unknown):value is Record<string,unknown>{return typeof value==="object"&&value!==null&&!Array.isArray(value)}
function errorCandidate(rowIndex:number,batchId:string,message:string):ImportCandidate{return{id:`error:${batchId}:${rowIndex}`,rowIndex,kind:"transaction",entity:{id:`error:${batchId}:${rowIndex}`,type:"expense",amount:0,accountId:"",date:"",importBatchId:batchId},status:"error",issues:[message],confidence:0,issueClass:"critical"}}
