import { Account, AccountType, BalanceAdjustment, Category, CategoryLearningRule, DecisionConfidence, FinanceState, OperationPart, Transaction } from "./types";
import { rateToRub } from "./currency";
import { accountBalanceFromLedger, buildLedgerEntries } from "./ledger";
import { defaultCategoryColor } from "./categoryAppearance";
import { ImportIssue, TransactionImportPlan, UnknownCategoryMode, normalizeDate, parseAmount, parseDelimited } from "./transactionImport";
import { CategoryIconSuggestion, CategoryMatcher, CATEGORY_ICON_CONFIDENCE_THRESHOLD, categorySourceKey, normalizeCategoryText } from "../services/categoryMatcher";
import type { CategoryLearningDecision } from "../services/categoryLearningService";
import { confidenceDecision, confidenceFactor } from "../services/confidence";
import { todayDateOnly } from "./dateOnly";

export type MoneyOkSnapshot={recordIndex:number;date:string;amount:number;currency:string;accountName:string;comment?:string};
export type MoneyOkOperation={recordIndex:number;semanticId:string;date:string;amount:number;currency:string;accountName:string;article:string;group?:string;comment?:string};
export type MoneyOkTransfer=MoneyOkOperation&{destinationDescriptor:string;destinationAccountName?:string;destinationAmount?:number;deletedCounterparty:boolean};
export type MoneyOkImportModel={fileHash:string;sourceRows:number;ignoredRows:number;snapshots:MoneyOkSnapshot[];operations:MoneyOkOperation[];transfers:MoneyOkTransfer[];issues:ImportIssue[];warnings:string[];unresolvedReferences:Array<{recordIndex:number;value:string}>;fileReadMs?:number;parseMs?:number;maxUiDelayMs?:number};
export type MoneyOkAccountOverride={type?:AccountType;archived?:boolean};
export type MoneyOkCategoryOverride={targetId?:string;createNew?:boolean;icon?:string};
export type MoneyOkPreviewAccount={key:string;name:string;currency:string;snapshotBalance?:number;snapshotDate?:string;suggestedType:AccountType;typeReason:string;typeConfidence:"high"|"medium"|"low";confidence?:DecisionConfidence;archived:boolean;existing:boolean;warnings:string[]};
export type MoneyOkPreviewCategory={key:string;sourceName:string;sourceParentName?:string;type:Category["type"];targetCategoryId:string;targetName:string;icon:string;status:"exact"|"matched"|"created"|"needs_review";confidence:number;iconConfidence:number;reason:string;createdForSource:boolean;iconAutomatic:boolean;explanation?:DecisionConfidence;learned?:boolean};
export type MoneyOkCategoryStats={found:number;merged:number;created:number;iconsAutomatic:number;needsReview:number;lowConfidence:string[]};
export type MoneyOkReconciliation={recordIndex:number;accountId:string;accountName:string;currency:string;date:string;expected:number;actual:number;difference:number;ok:boolean};
export type MoneyOkDecision={id:string;kind:"account_type"|"currency"|"archive"|"operation_type"|"transfer"|"commission";label:string;value:string;confidence:DecisionConfidence};
export type MoneyOkImportPlan=TransactionImportPlan&{moneyOk:{snapshotAccounts:number;currencies:string[];accounts:MoneyOkPreviewAccount[];categories:MoneyOkPreviewCategory[];categoryStats:MoneyOkCategoryStats;updatedAccounts:number;ignoredRows:number;warnings:string[];unresolvedReferences:MoneyOkImportModel["unresolvedReferences"];reconciliation:MoneyOkReconciliation[];decisions:MoneyOkDecision[];fileHash:string}};

const REQUIRED_HEADERS=["Дата","Сумма","Валюта","Счет","Статья","Группа статей","Комментарий"];

export function isMoneyOkCsv(headers:string[]){
  const normalized=new Set(headers.map(normalize));
  return REQUIRED_HEADERS.every(item=>normalized.has(normalize(item)));
}

export function parseMoneyOkTransferDestination(input:string){
  const value=cleanText(input);
  const match=value.match(/^(.*?)\s*\(\+\s*([0-9][0-9\s\u00A0\u202F]*(?:[.,][0-9]+)?)\s*\)\s*$/);
  if(!match)return{accountName:value,explicitAmount:undefined};
  const explicitAmount=parseAmount(match[2]);
  return{accountName:cleanText(match[1]),explicitAmount:Number.isNaN(explicitAmount)?undefined:explicitAmount};
}

export function parseMoneyOkCsv(text:string):MoneyOkImportModel{
  const parsed=parseDelimited(text);
  if(!isMoneyOkCsv(parsed.headers))throw new Error("Файл не соответствует формату Money OK.");
  const columns=new Map(parsed.headers.map(header=>[normalize(header),header]));
  const read=(row:Record<string,string>,name:string)=>row[columns.get(normalize(name))??name]??"";
  const fileHash=stableHash(text.replace(/^\uFEFF/,""));
  const snapshots:MoneyOkSnapshot[]=[],operations:MoneyOkOperation[]=[],transfers:MoneyOkTransfer[]=[],issues:ImportIssue[]=[];
  const warnings=new Set<string>(),unresolvedReferences:MoneyOkImportModel["unresolvedReferences"]=[];
  const occurrences=new Map<string,number>();
  let ignoredRows=0;

  parsed.rows.forEach((raw,index)=>{
    const recordIndex=index+1;
    if(isTechnicalEmptyRow(raw)){ignoredRows++;return}
    try{
      const date=normalizeDate(read(raw,"Дата"));
      if(!date)throw new Error("не распознана дата");
      const accountName=cleanText(read(raw,"Счет"));
      if(!accountName)throw new Error("не указан счёт");
      const currency=currencyCode(read(raw,"Валюта"));
      if(!currency)throw new Error("не распознана валюта");
      const article=cleanText(read(raw,"Статья"));
      const group=cleanText(read(raw,"Группа статей"))||undefined;
      const rawComment=read(raw,"Комментарий").replace(/[\uFEFF\u200B\u2060]/g,"");
      const comment=rawComment.trim()?rawComment:undefined;
      const signedAmount=parseSignedAmount(read(raw,"Сумма"));
      if(normalize(article)==="остаток на счете"){
        if(signedAmount===undefined)throw new Error("не указана сумма snapshot");
        snapshots.push({recordIndex,date,amount:signedAmount,currency,accountName,comment});
        return;
      }
      if(signedAmount===undefined||signedAmount===0)throw new Error(cleanText(read(raw,"Сумма"))?"нулевая или некорректная сумма":"не указана сумма");
      const base={recordIndex,date,amount:signedAmount,currency,accountName,article,group,comment};
      if(normalize(article)==="перевод"){
        if(!group)throw new Error("для перевода не указан счёт назначения");
        const deletedCounterparty=normalize(group)==="/удален/";
        const descriptor=deletedCounterparty?{accountName:undefined,explicitAmount:undefined}:parseMoneyOkTransferDestination(group);
        const draft={...base,destinationDescriptor:group,destinationAccountName:descriptor.accountName,destinationAmount:descriptor.explicitAmount,deletedCounterparty};
        const semanticId=nextSemanticId(transferSignature(draft),occurrences);
        if(deletedCounterparty){warnings.add("Обнаружена ссылка на удаленный счет");unresolvedReferences.push({recordIndex,value:group})}
        transfers.push({...draft,semanticId});
        return;
      }
      const semanticId=nextSemanticId(operationSignature(base),occurrences);
      operations.push({...base,semanticId});
    }catch(error){
      issues.push({row:recordIndex+1,reason:error instanceof Error?error.message:"некорректная строка",raw});
    }
  });

  warnings.add("Архивность отсутствует в CSV");
  warnings.add("Тип счета определен автоматически и требует проверки");
  return{fileHash,sourceRows:parsed.rows.length-ignoredRows,ignoredRows,snapshots,operations,transfers,issues,warnings:[...warnings],unresolvedReferences};
}

export function normalizeMoneyOkImport(model:MoneyOkImportModel,state:FinanceState,categoryMode:UnknownCategoryMode,overrides:Record<string,MoneyOkAccountOverride>={},categoryOverrides:Record<string,MoneyOkCategoryOverride>={}):MoneyOkImportPlan{
  const allAccounts=state.accounts.map(item=>({...item}));
  const transactions:Transaction[]=[];
  const adjustments:BalanceAdjustment[]=[];
  const warnings=new Set(model.warnings);
  const unresolvedReferences=[...model.unresolvedReferences];
  let duplicates=0;

  const categoryPlan=categoryMode==="create"?planMoneyOkCategories(model,state.categories,state.categoryLearning??[],categoryOverrides):emptyCategoryPlan();
  const categories=[...state.categories.map(item=>categoryPlan.updatedById.get(item.id)??{...item}),...categoryPlan.created];

  const snapshotByKey=new Map<string,MoneyOkSnapshot>();
  for(const snapshot of model.snapshots){
    const key=accountKey(snapshot.accountName,snapshot.currency);
    const current=snapshotByKey.get(key);
    if(!current||snapshot.date>=current.date)snapshotByKey.set(key,snapshot);
  }

  const accountSpecs=new Map<string,{name:string;currency:string;snapshot?:MoneyOkSnapshot}>();
  for(const snapshot of model.snapshots)accountSpecs.set(accountKey(snapshot.accountName,snapshot.currency),{name:snapshot.accountName,currency:snapshot.currency,snapshot:snapshotByKey.get(accountKey(snapshot.accountName,snapshot.currency))});
  for(const item of [...model.operations,...model.transfers]){
    const key=accountKey(item.accountName,item.currency);
    accountSpecs.set(key,{name:item.accountName,currency:item.currency,snapshot:snapshotByKey.get(key)});
  }

  const resolvedDestinationKeys=new Map<number,string>();
  for(const transfer of model.transfers){
    if(!transfer.destinationAccountName)continue;
    const candidates=destinationCandidates(transfer.destinationAccountName,accountSpecs,state.accounts);
    const sameCurrency=candidates.filter(item=>item.currency===transfer.currency);
    const selected=candidates.length===1?candidates[0]:sameCurrency.length===1&&transfer.destinationAmount===undefined?sameCurrency[0]:undefined;
    if(!selected){
      const reason=candidates.length?"неоднозначная валюта счёта назначения":"счёт назначения отсутствует среди snapshot и известных счетов";
      unresolvedReferences.push({recordIndex:transfer.recordIndex,value:transfer.destinationDescriptor});
      warnings.add(`Перевод в строке ${transfer.recordIndex+1} сохранён без связи: ${reason}`);
      continue;
    }
    const key=accountKey(selected.name,selected.currency);
    if(!accountSpecs.has(key))accountSpecs.set(key,{name:selected.name,currency:selected.currency,snapshot:snapshotByKey.get(key)});
    resolvedDestinationKeys.set(transfer.recordIndex,key);
    if(selected.currency!==transfer.currency)warnings.add("Обнаружен мультивалютный перевод");
  }

  const previewAccounts=[...accountSpecs].map(([key,spec])=>{
    const existing=allAccounts.find(value=>accountKey(value.name,value.currency)===key);
    const override=overrides[key]??{};
    const inference=inferMoneyOkAccountTypeSuggestion(spec.name);
    const suggestedType=override.type??existing?.type??inference.type;
    const archived=override.archived??Boolean(existing?.archived);
    const accountWarnings=["Архивность отсутствует в CSV"];
    if(!existing)accountWarnings.unshift(`Тип определен автоматически: ${inference.reason}`);
    const score=existing?1:inference.confidence==="high"?.94:inference.confidence==="medium"?.72:.42;const confidence=confidenceDecision({score,threshold:.84,method:existing?"existing_account":"account_type_dictionary",factors:[confidenceFactor(existing?"existing":"name",existing?"Существующий счёт":"Название счёта",score,1,existing?"Тип уже подтверждён в FinOK.":inference.reason)]});
    return{key,name:spec.name,currency:spec.currency,snapshotBalance:spec.snapshot?.amount,snapshotDate:spec.snapshot?.date,suggestedType,typeReason:existing?"Сохранён тип существующего счёта":inference.reason,typeConfidence:existing?"high" as const:inference.confidence,confidence,archived,existing:Boolean(existing),warnings:accountWarnings};
  });

  const accountUpdates:Account[]=[];
  for(const item of previewAccounts){
    const index=allAccounts.findIndex(value=>accountKey(value.name,value.currency)===item.key);
    if(index<0){
      allAccounts.push({id:stableId("moneyok-account",item.key),name:item.name,currency:item.currency,type:item.suggestedType,icon:accountIcon(item.suggestedType),initialBalance:0,archived:item.archived||undefined});
      continue;
    }
    if(!overrides[item.key])continue;
    const current=allAccounts[index];
    const updated={...current,type:item.suggestedType,icon:current.type===item.suggestedType?current.icon:accountIcon(item.suggestedType),archived:item.archived||undefined,archivedAt:item.archived?current.archivedAt:undefined};
    allAccounts[index]=updated;
    if(current.type!==updated.type||Boolean(current.archived)!==Boolean(updated.archived))accountUpdates.push(updated);
  }

  const accountForKey=(key:string)=>allAccounts.find(item=>accountKey(item.name,item.currency)===key)!;
  const existingIds=new Set(state.transactions.map(item=>item.externalImportId).filter((value):value is string=>Boolean(value)));
  const existingSemanticIds=new Set(state.transactions.flatMap(item=>[item.importSemanticId,item.externalImportId?.startsWith("moneyok:v2:")?item.externalImportId:undefined]).filter((value):value is string=>Boolean(value)));
  for(const legacyId of legacyMoneyOkSemanticIds(state))existingSemanticIds.add(legacyId);
  const isDuplicate=(item:MoneyOkOperation)=>existingIds.has(item.semanticId)||existingSemanticIds.has(item.semanticId);

  for(const item of model.operations){
    if(isDuplicate(item)){duplicates++;continue}
    const type=item.amount<0?"expense" as const:"income" as const;
    const category=categoryMode==="create"?categoryPlan.bySourceKey.get(categorySourceKey({name:item.article,parentName:item.group,type})):undefined;
    const account=accountForKey(accountKey(item.accountName,item.currency));
    const exchangeRate=rateToRub(item.currency,item.date,state.exchangeRates);
    if(item.currency!=="RUB"&&exchangeRate===undefined)warnings.add(`Нет исторического курса ${item.currency}: суммы в RUB будут приблизительными`);
    const amount=Math.abs(item.amount);
    transactions.push({id:stableId("moneyok-operation",item.semanticId),externalImportId:item.semanticId,importSemanticId:item.semanticId,importSource:"moneyok",sourceFileHash:model.fileHash,sourceRecordIndex:item.recordIndex,type,amount,baseAmount:amount*(exchangeRate??1),accountId:account.id,categoryId:category?.id,title:item.article||undefined,date:item.date,comment:item.comment});
  }

  for(const item of model.transfers){
    if(isDuplicate(item)){duplicates++;continue}
    const source=accountForKey(accountKey(item.accountName,item.currency));
    const destinationKey=resolvedDestinationKeys.get(item.recordIndex);
    const destination=destinationKey?accountForKey(destinationKey):undefined;
    const sourceAmount=Math.abs(item.amount);
    const destinationAmount=item.destinationAmount??sourceAmount;
    const sourceRate=rateToRub(source.currency,item.date,state.exchangeRates);
    const destinationRate=destination?rateToRub(destination.currency,item.date,state.exchangeRates):undefined;
    const baseAmount=source.currency==="RUB"?sourceAmount:destination?.currency==="RUB"?destinationAmount:sourceAmount*(sourceRate??1);
    if(source.currency!=="RUB"&&destination?.currency!=="RUB"&&sourceRate===undefined)warnings.add(`Нет исторического курса ${source.currency}: суммы переводов в RUB будут приблизительными`);
    const parts:OperationPart[]=[{id:`${item.semanticId}:out`,accountId:source.id,currency:source.currency,amount:sourceAmount,exchangeRate:sourceAmount?baseAmount/sourceAmount:1,baseAmount,direction:"out"}];
    if(destination)parts.push({id:`${item.semanticId}:in`,accountId:destination.id,currency:destination.currency,amount:destinationAmount,inputAmount:destinationAmount,inputCurrency:destination.currency,exchangeRate:destinationAmount?baseAmount/destinationAmount:(destinationRate??1),baseAmount,direction:"in"});
    transactions.push({id:stableId("moneyok-transfer",item.semanticId),externalImportId:item.semanticId,importSemanticId:item.semanticId,importSource:"moneyok",sourceFileHash:model.fileHash,sourceRecordIndex:item.recordIndex,type:"transfer",amount:sourceAmount,baseAmount,accountId:source.id,destinationAccountId:destination?.id,legacyCounterparty:destination?undefined:item.destinationDescriptor,relatedAccountIds:destination?[source.id,destination.id]:[source.id],parts,title:"Перевод",date:item.date,comment:item.comment});
  }

  const newAccounts=allAccounts.filter(item=>!state.accounts.some(old=>old.id===item.id));
  const newAccountIds=new Set(newAccounts.map(item=>item.id));
  const workingAdjustments=[...(state.adjustments??[])];
  let entries=buildLedgerEntries(completeState(state,allAccounts,categories,[...transactions,...state.transactions],workingAdjustments));
  const initializedAccounts=new Set<string>();
  const orderedSnapshots=[...model.snapshots].sort((a,b)=>a.date.localeCompare(b.date)||a.recordIndex-b.recordIndex);
  for(const snapshot of orderedSnapshots){
    const account=accountForKey(accountKey(snapshot.accountName,snapshot.currency));
    const calculated=accountBalanceFromLedger(account.initialBalance,account.id,entries,snapshot.date);
    const difference=snapshot.amount-calculated;
    if(Math.abs(difference)<=0.000001){initializedAccounts.add(account.id);continue}
    if(newAccountIds.has(account.id)&&!initializedAccounts.has(account.id))account.initialBalance+=difference;
    else{
      const id=stableId("moneyok-adjustment",`${accountKey(account.name,account.currency)}|${snapshot.date}|${snapshot.amount}`);
      if(!workingAdjustments.some(item=>item.id===id)){
        const exchangeRate=rateToRub(account.currency,snapshot.date,state.exchangeRates)??1;
        const adjustment={id,accountId:account.id,actualBalance:snapshot.amount,calculatedBalance:calculated,amount:difference,currency:account.currency,exchangeRate,baseAmount:difference*exchangeRate,date:snapshot.date,comment:snapshot.comment??"Authoritative snapshot Money OK",createdAt:new Date().toISOString()};
        adjustments.push(adjustment);workingAdjustments.push(adjustment);
      }
    }
    initializedAccounts.add(account.id);
    entries=buildLedgerEntries(completeState(state,allAccounts,categories,[...transactions,...state.transactions],workingAdjustments));
  }

  const finalState=completeState(state,allAccounts,categories,[...transactions,...state.transactions],workingAdjustments);
  const finalEntries=buildLedgerEntries(finalState);
  const reconciliation=model.snapshots.map(snapshot=>{
    const account=accountForKey(accountKey(snapshot.accountName,snapshot.currency));
    const actual=accountBalanceFromLedger(account.initialBalance,account.id,finalEntries,snapshot.date);
    const difference=actual-snapshot.amount;
    return{recordIndex:snapshot.recordIndex,accountId:account.id,accountName:account.name,currency:account.currency,date:snapshot.date,expected:snapshot.amount,actual,difference,ok:Math.abs(difference)<=0.005};
  });
  const currencies=[...new Set([...accountSpecs.values()].map(item=>item.currency))];
  for(const currency of currencies){
    if(currency==="RUB")continue;
    const date=snapshotByKey.values().next().value?.date??todayDateOnly();
    if(rateToRub(currency,date,state.exchangeRates)===undefined)warnings.add(`Курс ${currency} отсутствует: общий баланс не может быть рассчитан полностью`);
  }
  const decisions:MoneyOkDecision[]=[...previewAccounts.flatMap(account=>[
    {id:`account-type:${account.key}`,kind:"account_type" as const,label:`Тип счёта «${account.name}»`,value:account.suggestedType,confidence:account.confidence!},
    {id:`archive:${account.key}`,kind:"archive" as const,label:`Архивность «${account.name}»`,value:account.archived?"архивный":"активный",confidence:confidenceDecision({score:overrides[account.key]?.archived!==undefined||account.existing?1:0,threshold:.84,method:overrides[account.key]?.archived!==undefined?"user_confirmation":account.existing?"existing_account":"source_limitation",factors:[confidenceFactor("source","Данные источника",overrides[account.key]?.archived!==undefined||account.existing?1:0,1,overrides[account.key]?.archived!==undefined?"Подтверждено пользователем.":account.existing?"Сохранено значение FinOK.":"Money OK не передаёт архивность.")]})}
  ]),...currencies.map(currency=>({id:`currency:${currency}`,kind:"currency" as const,label:`Валюта ${currency}`,value:currency,confidence:confidenceDecision({score:1,threshold:.84,method:"source_field",factors:[confidenceFactor("csv","Поле CSV",1,1,"Код валюты прочитан из отдельной колонки Money OK.")]})})),
    {id:"operation-type",kind:"operation_type",label:"Тип обычных операций",value:"по знаку суммы",confidence:confidenceDecision({score:model.operations.length?1:0,threshold:.84,method:"signed_amount",factors:[confidenceFactor("sign","Знак суммы",model.operations.length?1:0,1,"Отрицательная сумма означает расход, положительная — доход.")]})},
    {id:"transfers",kind:"transfer",label:"Связи переводов",value:`${model.transfers.length-unresolvedReferences.length}/${model.transfers.length}`,confidence:confidenceDecision({score:model.transfers.length?Math.max(0,(model.transfers.length-unresolvedReferences.length)/model.transfers.length):1,threshold:.84,method:"counterparty_resolution",factors:[confidenceFactor("counterparty","Счёт назначения",model.transfers.length?Math.max(0,(model.transfers.length-unresolvedReferences.length)/model.transfers.length):1,1,"Сопоставление описания перевода со счетами и валютами.")]})},
    {id:"commission",kind:"commission",label:"Комиссии",value:"невозможно определить",confidence:confidenceDecision({score:0,threshold:.84,method:"source_limitation",factors:[confidenceFactor("source","Данные источника",0,1,"В формате нет отдельного обязательного поля комиссии.")]})}
  ];

  return{
    accounts:newAccounts,
    accountUpdates,
    categories:categoryPlan.created,
    categoryUpdates:categoryPlan.updated,
    transactions,adjustments,issues:model.issues,duplicates,sourceRows:model.sourceRows,categoryLearning:categoryPlan.learning,
    recognizedRows:model.snapshots.length+model.operations.length+model.transfers.length,
    moneyOk:{snapshotAccounts:new Set(model.snapshots.map(item=>accountKey(item.accountName,item.currency))).size,currencies,accounts:previewAccounts,categories:categoryPlan.preview,categoryStats:categoryPlan.stats,updatedAccounts:accountUpdates.length,ignoredRows:model.ignoredRows,warnings:[...warnings],unresolvedReferences:deduplicateReferences(unresolvedReferences),reconciliation,decisions,fileHash:model.fileHash}
  };
}

type MoneyOkCategorySource={key:string;name:string;parentName?:string;type:Category["type"];isParent:boolean};
type MoneyOkCategoryPlanning={created:Category[];updated:Category[];updatedById:Map<string,Category>;bySourceKey:Map<string,Category>;preview:MoneyOkPreviewCategory[];stats:MoneyOkCategoryStats;learning:CategoryLearningDecision[]};

function planMoneyOkCategories(model:MoneyOkImportModel,current:Category[],learningRules:CategoryLearningRule[],overrides:Record<string,MoneyOkCategoryOverride>):MoneyOkCategoryPlanning{
  const sources=collectMoneyOkCategorySources(model);
  const available=current.map(item=>({...item}));
  const created:Category[]=[],updatedById=new Map<string,Category>(),bySourceKey=new Map<string,Category>(),preview:MoneyOkPreviewCategory[]=[],learning:CategoryLearningDecision[]=[];

  for(const source of sources){
    const input={name:source.name,parentName:source.parentName,type:source.type};
    const parent=source.parentName?bySourceKey.get(categorySourceKey({name:source.parentName,type:source.type})):undefined;
    const result=new CategoryMatcher(available,{learning:learningRules}).match(input);
    const override=overrides[source.key];
    const exactName=Boolean(result.match&&normalizeCategoryText(result.match.name)===normalizeCategoryText(source.name));
    const automatic=result.shouldMerge&&result.match&&(!source.parentName||result.match.parentId===parent?.id||exactName)?result.match:undefined;
    let target=override?.createNew?undefined:override?.targetId?available.find(item=>item.id===override.targetId&&item.type===source.type):automatic;
    let createdForSource=false;
    let iconAutomatic=false;
    let status:MoneyOkPreviewCategory["status"];
    let reason:string;
    let confidence:number;

    if(!target){
      const suggestion:CategoryIconSuggestion=override?.icon?{...result.icon,icon:override.icon,confidence:1,reason:"Иконка выбрана пользователем.",explanation:{...result.icon.explanation,score:1,requiresReview:false,method:"user_confirmation"}}:result.icon;
      target={id:stableId("moneyok-category",source.key),name:source.name,type:source.type,parentId:parent?.id,icon:suggestion.icon,color:defaultCategoryColor(source.type,available.length),order:available.length};
      available.push(target);created.push(target);createdForSource=true;
      iconAutomatic=!override?.icon&&suggestion.confidence>=CATEGORY_ICON_CONFIDENCE_THRESHOLD;
      status=iconAutomatic||Boolean(override?.icon)?"created":"needs_review";
      reason=override?.createNew?"Пользователь отказался от объединения; будет создана отдельная категория.":suggestion.reason;
      confidence=suggestion.confidence;
    }else{
      if(override?.icon&&override.icon!==target.icon){
        target={...target,icon:override.icon};
        replaceCategory(available,target);replaceCategory(created,target);
        if(current.some(item=>item.id===target!.id))updatedById.set(target.id,target);
        for(const [key,value] of bySourceKey)if(value.id===target.id)bySourceKey.set(key,target);
      }
      const hierarchyConflict=Boolean(!override?.targetId&&source.parentName&&normalizeCategoryText(source.name)===normalizeCategoryText(target.name)&&target.parentId!==parent?.id);
      status=hierarchyConflict?"needs_review":normalizeCategoryText(source.name)===normalizeCategoryText(target.name)?"exact":"matched";
      const candidate=result.alternatives.find(item=>item.category.id===target!.id);
      confidence=override?.targetId?1:candidate?.confidence??result.matchConfidence;
      reason=override?.targetId?"Категория FinOK выбрана пользователем.":hierarchyConflict?`Точное совпадение найдено вне родителя «${source.parentName}». По умолчанию дубликат не создаётся; выберите создание новой категории, чтобы сохранить эту ветку.`:candidate?.reason??result.matchReason??"Категория сопоставлена семантически.";
    }

    bySourceKey.set(source.key,target);
    if(override?.targetId||override?.createNew||override?.icon)learning.push({sourceText:source.name,parentText:source.parentName,type:source.type,targetCategoryId:target.id,icon:target.icon,source:"moneyok"});
    preview.push({key:source.key,sourceName:source.name,sourceParentName:source.parentName,type:source.type,targetCategoryId:target.id,targetName:target.name,icon:target.icon,status,confidence,iconConfidence:result.icon.confidence,reason,createdForSource,iconAutomatic,explanation:createdForSource?result.icon.explanation:result.explanation,learned:result.learned});
  }

  const updated=[...updatedById.values()];
  const stats:MoneyOkCategoryStats={
    found:sources.length,
    merged:preview.filter(item=>!item.createdForSource).length,
    created:created.length,
    iconsAutomatic:preview.filter(item=>item.createdForSource&&item.iconAutomatic).length,
    needsReview:preview.filter(item=>item.status==="needs_review").length,
    lowConfidence:preview.filter(item=>item.createdForSource&&!item.iconAutomatic&&item.iconConfidence<CATEGORY_ICON_CONFIDENCE_THRESHOLD).map(item=>item.sourceParentName?`${item.sourceParentName} → ${item.sourceName}`:item.sourceName),
  };
  return{created,updated,updatedById,bySourceKey,preview,stats,learning};
}

function collectMoneyOkCategorySources(model:MoneyOkImportModel){
  const values=new Map<string,MoneyOkCategorySource>();
  for(const operation of model.operations){
    if(!operation.article)continue;
    const type:Category["type"]=operation.amount<0?"expense":"income";
    const parentName=operation.group&&normalizeCategoryText(operation.group)!==normalizeCategoryText(operation.article)?operation.group:undefined;
    if(parentName){
      const input={name:parentName,type};const key=categorySourceKey(input);
      if(!values.has(key))values.set(key,{key,name:parentName,type,isParent:true});
    }
    const input={name:operation.article,parentName,type};const key=categorySourceKey(input);
    if(!values.has(key))values.set(key,{key,name:operation.article,parentName,type,isParent:false});
  }
  return[...values.values()].sort((left,right)=>Number(right.isParent)-Number(left.isParent)||left.type.localeCompare(right.type)||sourceNamePriority(left.name)-sourceNamePriority(right.name)||left.name.localeCompare(right.name,"ru"));
}

function emptyCategoryPlan():MoneyOkCategoryPlanning{return{created:[],updated:[],updatedById:new Map(),bySourceKey:new Map(),preview:[],stats:{found:0,merged:0,created:0,iconsAutomatic:0,needsReview:0,lowConfidence:[]},learning:[]}}
function replaceCategory(categories:Category[],replacement:Category){const index=categories.findIndex(item=>item.id===replacement.id);if(index>=0)categories[index]=replacement}
function sourceNamePriority(value:string){const normalized=normalizeCategoryText(value);return/[а-я]/.test(normalized)?0:/[a-z]/.test(normalized)?1:2}

function completeState(state:FinanceState,accounts:Account[],categories:Category[],transactions:Transaction[],adjustments:BalanceAdjustment[]):FinanceState{return{...state,accounts,categories,transactions,adjustments}}

function destinationCandidates(name:string,specs:Map<string,{name:string;currency:string}>,existing:Account[]){
  const values=[...specs.values(),...existing].filter(item=>normalize(item.name)===normalize(name));
  return[...new Map(values.map(item=>[accountKey(item.name,item.currency),{name:item.name,currency:item.currency}])).values()];
}

export function inferMoneyOkAccountTypeSuggestion(name:string):{type:AccountType;reason:string;confidence:"high"|"medium"|"low"}{
  const value=normalize(name);
  if(!/безналич/.test(value)&&/(^|\s)(наличные|наличка|cash)(\s|$)/.test(value))return{type:"cash",reason:"в названии явно указаны наличные",confidence:"high"};
  if(/кредитк|кредитн\S*\s+карт|credit\s*card/.test(value))return{type:"credit_card",reason:"в названии указана кредитная карта",confidence:"high"};
  if(/рассроч|ипотек|микро(?:займ|кредит)|(^|\s)(мфо|мкк|заем|займ|кредит)(\s|$)|долг\w*\s+(?:мой|мои)/.test(value))return{type:"loan",reason:"название похоже на кредит, заём или рассрочку",confidence:"medium"};
  if(/вклад|депозит/.test(value))return{type:"deposit",reason:"в названии указан вклад или депозит",confidence:"high"};
  if(/копил|сейв|накоп|сберег/.test(value))return{type:"savings_account",reason:"в названии указан накопительный счёт",confidence:"high"};
  if(/карт|банк/.test(value))return{type:"debit_card",reason:"название похоже на банковскую карту",confidence:"medium"};
  return{type:"bank_account",reason:"в CSV нет типа; выбран безопасный общий банковский счёт",confidence:"low"};
}

export function inferMoneyOkAccountType(name:string):AccountType{return inferMoneyOkAccountTypeSuggestion(name).type}

function accountIcon(type:AccountType){return type==="cash"?"💵":type==="credit_card"?"💳":type==="loan"?"🏦":type==="deposit"?"🏦":type==="savings_account"?"💰":type==="brokerage"?"📈":"👛"}
function accountKey(name:string,currency:string){return`${normalize(name)}|${currency.toUpperCase()}`}
function currencyCode(value:string){const upper=cleanText(value).toUpperCase();const aliases:Record<string,string>={"₽":"RUB","РУБ":"RUB","RUR":"RUB","$":"USD","€":"EUR"};return aliases[upper]??(/^[A-Z]{3}$/.test(upper)?upper:"")}
function parseSignedAmount(value:string){const parsed=parseAmount(value);if(Number.isNaN(parsed))return undefined;return/^\s*[-−]/.test(value)?-parsed:parsed}
function cleanText(value:string){return value.replace(/[\uFEFF\u200B\u2060]/g,"").trim().replace(/[\u00A0\u202F\s]+/g," ")}
function normalize(value:string){return cleanText(value).normalize("NFKC").toLocaleLowerCase("ru-RU").replace(/ё/g,"е")}
function isTechnicalEmptyRow(row:Record<string,string>){return Object.values(row).every(value=>cleanText(String(value))==="")}
function stableHash(value:string){let hash=2166136261;for(const char of value){hash^=char.charCodeAt(0);hash=Math.imul(hash,16777619)}return(hash>>>0).toString(36)}
function stableId(prefix:string,value:string){return`${prefix}-${stableHash(value)}`}
function canonicalNumber(value:number){return String(Math.round(value*100000000)/100000000)}
function operationSignature(item:Pick<MoneyOkOperation,"date"|"amount"|"currency"|"accountName"|"article"|"comment">){return["operation",item.date,canonicalNumber(item.amount),item.currency.toUpperCase(),normalize(item.accountName),normalize(item.article),normalize(item.comment??"")].join("|")}
function transferSignature(item:Pick<MoneyOkTransfer,"date"|"amount"|"currency"|"accountName"|"destinationAccountName"|"destinationAmount"|"destinationDescriptor"|"deletedCounterparty"|"comment">){const destination=item.deletedCounterparty?normalize(item.destinationDescriptor):normalize(item.destinationAccountName??item.destinationDescriptor);const destinationAmount=item.destinationAmount??Math.abs(item.amount);return["transfer",item.date,canonicalNumber(Math.abs(item.amount)),item.currency.toUpperCase(),normalize(item.accountName),destination,canonicalNumber(destinationAmount),normalize(item.comment??"")].join("|")}
function nextSemanticId(signature:string,occurrences:Map<string,number>){const occurrence=(occurrences.get(signature)??0)+1;occurrences.set(signature,occurrence);return`moneyok:v2:${stableHash(signature)}:${occurrence}`}

function legacyMoneyOkSemanticIds(state:FinanceState){
  const accounts=new Map(state.accounts.map(item=>[item.id,item]));
  const result=new Set<string>(),occurrences=new Map<string,number>();
  const legacy=state.transactions.filter(item=>item.importSource==="moneyok"&&!item.importSemanticId&&!item.externalImportId?.startsWith("moneyok:v2:")).sort((a,b)=>(a.sourceRecordIndex??Number.MAX_SAFE_INTEGER)-(b.sourceRecordIndex??Number.MAX_SAFE_INTEGER));
  for(const transaction of legacy){
    const account=accounts.get(transaction.accountId);if(!account)continue;
    let signature:string;
    if(transaction.type==="transfer"){
      const destination=transaction.destinationAccountId?accounts.get(transaction.destinationAccountId):undefined;
      const destinationPart=transaction.parts?.find(part=>part.direction==="in");
      signature=transferSignature({date:transaction.date,amount:transaction.amount,currency:account.currency,accountName:account.name,destinationAccountName:destination?.name,destinationAmount:destinationPart?.amount??transaction.amount,destinationDescriptor:transaction.legacyCounterparty??destination?.name??"",deletedCounterparty:!destination,comment:transaction.comment});
    }else{
      const signedAmount=transaction.type==="expense"?-transaction.amount:transaction.amount;
      signature=operationSignature({date:transaction.date,amount:signedAmount,currency:account.currency,accountName:account.name,article:transaction.title??"",comment:transaction.comment});
    }
    result.add(nextSemanticId(signature,occurrences));
  }
  return result;
}

function deduplicateReferences(items:MoneyOkImportModel["unresolvedReferences"]){return[...new Map(items.map(item=>[`${item.recordIndex}|${normalize(item.value)}`,item])).values()]}
