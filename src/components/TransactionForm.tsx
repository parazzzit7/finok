"use client";

import { FormEvent, useMemo, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Account, Category, UserFinancialEvent, OperationPart, Transaction, TransactionType } from "@/lib/types";
import type { OperationDraftInput } from "@/lib/operationDrafts";
import { formatMoney, remainingExpenseAmount } from "@/lib/money";
import { nameSuggestions } from "@/lib/suggestions";
import { useUnsavedForm } from "@/hooks/useUnsavedForm";
import {MobileFormSection,MobileSheet,ScrollableChipRow} from "@/components/MobileSheet";

type DraftPart = {
  id: string;
  accountId: string;
  amount: string;
  currency: string;
  sourceRate: string;
  accountRate: string;
  direction: "in" | "out";
};

type Props = {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  events: UserFinancialEvent[];
  initialTransaction?: Transaction;
  initialAccountId?: string;
  initialType?: Exclude<TransactionType, "investment">;
  initialEventId?: string;
  onSubmit: (data: {
    type: TransactionType;
    amount: number;
    baseAmount: number;
    accountId: string;
    destinationAccountId?: string;
    categoryId?: string;
    title?: string;
    date: string;
    comment?: string;
    transferExchangeRate?: number;
    parts: OperationPart[];
    linkedExpenseId?: string;
    eventId?: string;
  }) => void;
  onSaveDraft?: (draft:OperationDraftInput)=>string;
  onClose: () => void;
};

export function TransactionForm({ accounts, categories, transactions, events, initialTransaction, initialAccountId, initialType: requestedType, initialEventId, onSubmit, onSaveDraft, onClose }: Props) {
  const submittingRef=useRef(false);
  const [isSubmitting,setIsSubmitting]=useState(false);
  const preferredAccount = accounts.find(account => account.id === initialAccountId) ?? accounts[0];
  const firstAccount = preferredAccount?.id ?? "";
  const secondAccount = accounts[1]?.id ?? firstAccount;
  const initialType = initialTransaction?.type === "investment" ? "expense" : initialTransaction?.type ?? requestedType ?? "expense";
  const initialParts = initialTransaction?.parts?.map(part => ({
    id: part.id,
    accountId: part.accountId,
    amount: String(part.inputAmount ?? part.amount),
    currency: part.inputCurrency ?? part.currency,
    sourceRate: String(part.inputCurrency === "RUB" ? 1 : part.baseAmount / (part.inputAmount ?? part.amount)),
    accountRate: String(part.exchangeRate),
    direction: part.direction
  }));
  const [type, setType] = useState<Exclude<TransactionType, "investment">>(initialType);
  const [parts, setParts] = useState<DraftPart[]>(
    initialParts?.filter(part => part.direction !== "in" || initialType !== "transfer") ?? [
      { id: crypto.randomUUID(), accountId: firstAccount, amount: "", currency: preferredAccount?.currency ?? "RUB", sourceRate: preferredAccount?.currency === "RUB" ? "1" : "", accountRate: preferredAccount?.currency === "RUB" ? "1" : "", direction: initialType === "income" || initialType === "reimbursement" ? "in" : "out" }
    ]
  );
  const [destinationPart, setDestinationPart] = useState<DraftPart>(
    initialParts?.find(part => part.direction === "in") ?? {
      id: crypto.randomUUID(),
      accountId: secondAccount,
      amount: "",
      currency: accounts[1]?.currency ?? "RUB",
      sourceRate: accounts[1]?.currency === "RUB" ? "1" : "",
      accountRate: accounts[1]?.currency === "RUB" ? "1" : "",
      direction: "in"
    }
  );
  const [transferRate, setTransferRate] = useState(initialTransaction?.transferExchangeRate ? String(initialTransaction.transferExchangeRate) : "");
  const [lastTransferInput, setLastTransferInput] = useState<"from" | "to" | "rate">("from");
  const [categoryId, setCategoryId] = useState(initialTransaction?.categoryId ?? "");
  const [title, setTitle] = useState(initialTransaction?.title ?? "");
  const titleSuggestions=nameSuggestions(transactions.filter(item=>item.type===type).map(item=>item.title||item.comment||""),title);
  const [date, setDate] = useState(initialTransaction?.date ?? new Date().toISOString().slice(0, 10));
  const [comment, setComment] = useState(initialTransaction?.comment ?? "");
  const reimbursableExpenses=useMemo(()=>transactions.filter(tx=>tx.type==="expense"&&tx.recordStatus!=="cancelled"&&tx.recordStatus!=="refunded"&&remainingExpenseAmount(tx,transactions)>0),[transactions]);
  const [linkedExpenseId,setLinkedExpenseId]=useState(initialTransaction?.linkedExpenseId??reimbursableExpenses[0]?.id??"");
  const [eventId,setEventId]=useState(initialTransaction?.eventId??initialEventId??"");
  const [showAdvanced,setShowAdvanced]=useState(Boolean(initialEventId||initialTransaction?.comment||initialTransaction?.title||initialTransaction?.eventId||initialTransaction?.linkedExpenseId));
  const [showDraftPrompt,setShowDraftPrompt]=useState(false);
  const linkedExpense=transactions.find(tx=>tx.id===linkedExpenseId);
  const reimbursementLimit=linkedExpense?remainingExpenseAmount(linkedExpense,transactions.filter(tx=>tx.id!==initialTransaction?.id)):0;
  const formStateSignature=JSON.stringify({type,parts,destinationPart,transferRate,categoryId,title,date,comment,linkedExpenseId,eventId});
  const initialFormStateSignature=useRef(formStateSignature);
  const dirty=formStateSignature!==initialFormStateSignature.current;
  const legacyRequestClose=useUnsavedForm(Boolean(initialTransaction)&&dirty,onClose);
  const requestClose=()=>{if(initialTransaction)return legacyRequestClose();if(dirty&&onSaveDraft){setShowDraftPrompt(true);return false}onClose();return true};

  const filteredCategories = useMemo(
    () => categories.filter(c => c.type === (type === "reimbursement" ? "expense" : type) && !c.archived),
    [categories, type]
  );
  const recentCategoryIds=useMemo(()=>Array.from(new Set(transactions.filter(tx=>tx.type===type&&tx.categoryId).map(tx=>tx.categoryId!))).filter(id=>filteredCategories.some(category=>category.id===id)).slice(0,3),[transactions,type,filteredCategories]);
  const recentAccountIds=useMemo(()=>Array.from(new Set(transactions.flatMap(tx=>tx.parts?.map(part=>part.accountId)??[tx.accountId]))).filter(id=>accounts.some(account=>account.id===id)).slice(0,3),[transactions,accounts]);

  const normalizedParts = useMemo(() => {
    const activeParts = type === "transfer" ? calculatedTransferParts(parts[0], destinationPart, transferRate, accounts, lastTransferInput) : parts;
    const normalized = activeParts
      .map(part => toOperationPart(part, accounts))
      .filter((part): part is OperationPart => Boolean(part));
    if (type !== "transfer") return normalized;
    const rubPart = normalized.find(part => part.currency === "RUB");
    const transferBase = rubPart?.amount ?? normalized.find(part => part.direction === "out")?.baseAmount;
    return transferBase
      ? normalized.map(part => ({ ...part, baseAmount: transferBase, exchangeRate: transferBase / part.amount }))
      : normalized;
  }, [accounts, destinationPart, lastTransferInput, parts, transferRate, type]);

  const baseAmount = normalizedParts
    .filter(part => type !== "transfer" || part.direction === "out")
    .reduce((sum, part) => sum + Math.abs(part.baseAmount), 0);

  function updatePart(id: string, patch: Partial<DraftPart>) {
    setParts(items => items.map(item => item.id === id ? { ...item, ...patch } : item));
  }

  function addPart() {
    const account = accounts.find(item => item.id === firstAccount);
    setParts(items => [...items, { id: crypto.randomUUID(), accountId: firstAccount, amount: "", currency: account?.currency ?? "RUB", sourceRate: account?.currency === "RUB" ? "1" : "", accountRate: account?.currency === "RUB" ? "1" : "", direction: type === "income" || type === "reimbursement" ? "in" : "out" }]);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if(submittingRef.current)return;
    if (!normalizedParts.length || !baseAmount || baseAmount <= 0) return;
    if(type!=="transfer"&&type!=="reimbursement"&&!categoryId)return;
    if(type==="reimbursement"&&(!linkedExpense||baseAmount>reimbursementLimit+0.000001))return;
    if (type === "transfer" && normalizedParts[0]?.accountId === normalizedParts[1]?.accountId) return;

    const savedTransferRate = type === "transfer"
      ? parsePositiveNumber(calculateTransferDraft(parts[0], destinationPart, transferRate, accounts, lastTransferInput).rate)
      : undefined;

    submittingRef.current=true;
    setIsSubmitting(true);
    onSubmit({
      type,
      amount: baseAmount,
      baseAmount,
      accountId: normalizedParts[0].accountId,
      destinationAccountId: type === "transfer" ? normalizedParts[1]?.accountId : undefined,
      categoryId: type === "reimbursement" ? linkedExpense?.categoryId : type !== "transfer" ? categoryId : undefined,
      title: title.trim() || undefined,
      date,
      comment: comment.trim() || undefined,
      transferExchangeRate: savedTransferRate,
      parts: normalizedParts
      ,linkedExpenseId:type==="reimbursement"?linkedExpenseId:undefined
      ,eventId:(type==="income"||type==="expense")&&eventId?eventId:undefined
    });
    onClose();
  }

  function setOperationType(value: Exclude<TransactionType, "investment">) {
    setType(value);
    setParts(items => items.map(item => ({ ...item, direction: value === "income"||value==="reimbursement" ? "in" : "out" })));
    setDestinationPart(item => ({ ...item, direction: "in" }));
  }

  function saveAsDraft(){
    const first=parts[0],sourceAccount=accounts.find(item=>item.id===first?.accountId),destinationAccount=accounts.find(item=>item.id===destinationPart.accountId);const income=type==="income"||type==="reimbursement";
    onSaveDraft?.({source:"manual",operationType:type==="reimbursement"?"reimbursement":type,amount:parsePositiveNumber(first?.amount??""),currency:first?.currency||sourceAccount?.currency,date,sourceAccountId:income?undefined:first?.accountId,destinationAccountId:income?first?.accountId:type==="transfer"?destinationPart.accountId:undefined,destinationAmount:type==="transfer"?parsePositiveNumber(destinationPart.amount):undefined,destinationCurrency:type==="transfer"?destinationAccount?.currency:undefined,baseExchangeRate:first?.currency==="RUB"?1:parsePositiveNumber(first?.sourceRate??""),destinationBaseExchangeRate:destinationAccount?.currency==="RUB"?1:parsePositiveNumber(destinationPart.sourceRate),categoryId:categoryId||undefined,merchant:title.trim()||undefined,description:comment.trim()||undefined,rawPayload:{eventId:eventId||undefined,linkedExpenseId:type==="reimbursement"?linkedExpenseId||undefined:undefined}});setShowDraftPrompt(false);onClose();
  }

  const visibleParts = type === "transfer" ? parts.slice(0, 1) : parts;
  const formId="transaction-form";
  const submitButton=<button className="primary stable-submit" type="submit" form={formId} aria-busy={isSubmitting} disabled={isSubmitting||!normalizedParts.length||baseAmount<=0||(type!=="transfer"&&type!=="reimbursement"&&!categoryId)||(type==="transfer"&&normalizedParts[0]?.accountId===normalizedParts[1]?.accountId)||(type==="reimbursement"&&(!linkedExpense||baseAmount>reimbursementLimit))}><span>{isSubmitting?"Сохраняем…":"Сохранить операцию"}</span></button>;

  return (<>
    <MobileSheet open title={initialTransaction ? "Редактировать операцию" : "Новая операция"} onClose={requestClose} formId={formId} onSubmit={submit} className="wide-form-sheet" footer={submitButton}>

        <MobileFormSection className="transaction-primary-section">
          <label className="amount-first">Сумма <span className="required-mark">Обязательно</span>
            <span><input autoFocus inputMode="decimal" value={parts[0]?.amount??""} onChange={event=>parts[0]&&updatePart(parts[0].id,{amount:event.target.value})} placeholder="0,00"/><b>{accounts.find(account=>account.id===parts[0]?.accountId)?.currency??"RUB"}</b></span>
          </label>
          <div className="segmented operation-intents">
            {(["expense", "income", "transfer"] as const).map(value => <button type="button" className={type === value ? "active" : ""} onClick={() => setOperationType(value)} key={value}>{value === "expense" ? "Потратил" : value === "income" ? "Получил" : "Перевёл"}</button>)}
          </div>
          {type==="reimbursement"&&<div className="special-operation-label"><span>↩️ Возврат расхода</span><button type="button" onClick={()=>setOperationType("expense")}>Обычный расход</button></div>}
        </MobileFormSection>

        {type === "transfer" ? (
          <TransferFields
            accounts={accounts}
            fromPart={parts[0]}
            toPart={destinationPart}
            rate={transferRate}
            lastInput={lastTransferInput}
            onFromChange={patch => {
              setLastTransferInput(patch.amount !== undefined ? "from" : lastTransferInput);
              updatePart(parts[0].id, patch);
            }}
            onRateChange={value => {
              setLastTransferInput("rate");
              setTransferRate(value);
            }}
            onToChange={patch => {
              setLastTransferInput(patch.amount !== undefined ? "to" : lastTransferInput);
              setDestinationPart(item => ({ ...item, ...patch }));
            }}
            hideFromAmount
          />
        ) : (
          <>
            {type==="reimbursement"&&<label>Исходный расход
              <select value={linkedExpenseId} onChange={event=>{const id=event.target.value;setLinkedExpenseId(id);const expense=transactions.find(tx=>tx.id===id);if(expense){setCategoryId(expense.categoryId??"");setTitle(`Возмещение: ${expense.title||categories.find(category=>category.id===expense.categoryId)?.name||"расход"}`)}}} required>
                <option value="">Выберите расход</option>{reimbursableExpenses.map(expense=><option value={expense.id} key={expense.id}>{expense.date} · {expense.title||categories.find(category=>category.id===expense.categoryId)?.name||"Расход"} · осталось {formatMoney(remainingExpenseAmount(expense,transactions))}</option>)}
              </select>
              {linkedExpense&&<small>Можно возместить не более {formatMoney(reimbursementLimit)}</small>}
            </label>}
            {type!=="reimbursement"&&<MobileFormSection title="Категория"><label>Текущая категория <span className="required-mark">Обязательно</span><select value={categoryId} onChange={e => setCategoryId(e.target.value)}><option value="">Выберите категорию</option>{filteredCategories.map(c => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}</select></label>{recentCategoryIds.length>0&&<div className="recent-choices"><small>Недавние категории</small><ScrollableChipRow aria-label="Недавние категории">{recentCategoryIds.map(id=>{const category=categories.find(item=>item.id===id)!;return <button aria-pressed={categoryId===id} className={categoryId===id?"active":""} type="button" key={id} onClick={()=>setCategoryId(id)}>{category.icon} {category.name}</button>})}</ScrollableChipRow></div>}</MobileFormSection>}

          <MobileFormSection title={parts.length>1?"Составная операция":"Счёт"} description={parts.length>1?"Суммы будут записаны одной операцией":"Счёт списания или зачисления"} action={<button type="button" className="small-button" onClick={addPart}><Plus size={16} /> Разбить</button>}>
            <div className="operation-parts">{visibleParts.map((part, index) => <PartFields accounts={accounts} canDelete={parts.length > 1} key={part.id} part={part} title={parts.length===1?"Счёт":`Часть ${index + 1}`} hideAmount={index===0} onChange={patch => updatePart(part.id, patch)} onDelete={() => setParts(items => items.filter(item => item.id !== part.id))}/>)}</div>
            {recentAccountIds.length>0&&<div className="recent-choices"><small>Недавние счета</small><ScrollableChipRow aria-label="Недавние счета">{recentAccountIds.map(id=>{const account=accounts.find(item=>item.id===id)!;return <button aria-pressed={parts[0]?.accountId===id} className={parts[0]?.accountId===id?"active":""} type="button" key={id} onClick={()=>parts[0]&&updatePart(parts[0].id,{accountId:id,currency:account.currency,sourceRate:account.currency==="RUB"?"1":"",accountRate:account.currency==="RUB"?"1":""})}>{account.icon} {account.name}</button>})}</ScrollableChipRow></div>}
          </MobileFormSection>
          </>
        )}

        <details className="transaction-advanced" open={showAdvanced} onToggle={event=>setShowAdvanced(event.currentTarget.open)}>
          <summary>Дополнительные параметры <span>Название, дата, возврат и комментарий</span></summary>
          <div className="transaction-advanced-fields">{type!=="reimbursement"&&<button className="secondary-action" type="button" onClick={()=>setOperationType("reimbursement")}>Оформить возврат</button>}<label>Название
            <input list="transaction-title-suggestions" value={title} onChange={e => setTitle(e.target.value)} placeholder="Например, продукты" /><datalist id="transaction-title-suggestions">{titleSuggestions.map(value=><option key={value} value={value}/>)}</datalist>
          </label>
          {(type==="income"||type==="expense")&&<label>Событие
            <select value={eventId} onChange={event=>setEventId(event.target.value)}><option value="">Без события</option>{events.filter(item=>item.status==="active").map(item=><option value={item.id} key={item.id}>{item.name} · {item.date}</option>)}</select>
          </label>}
          <div className="form-grid"><label>Дата
              <input type="date" value={date} onChange={e => setDate(e.target.value)} />
            </label><label>Комментарий
              <textarea rows={2} value={comment} onChange={e => setComment(e.target.value)} placeholder="Необязательно" />
            </label></div></div>
        </details>

        {type !== "transfer" && (
          <div className="base-total">
            <span>Сумма для аналитики</span>
            <strong>{formatMoney(baseAmount)}</strong>
            {type==="reimbursement"&&baseAmount>reimbursementLimit&&<small className="form-error">Сумма превышает остаток расхода на {formatMoney(baseAmount-reimbursementLimit)}</small>}
          </div>
        )}

        {normalizedParts.length>0&&baseAmount>0&&<div className="operation-preview"><b>Перед сохранением</b>{type==="transfer"?<><span>Со счёта «{accounts.find(account=>account.id===normalizedParts[0]?.accountId)?.name}» будет списано {formatMoney(normalizedParts[0]?.amount??0,normalizedParts[0]?.currency)}.</span><span>На счёт «{accounts.find(account=>account.id===normalizedParts[1]?.accountId)?.name}» поступит {formatMoney(normalizedParts[1]?.amount??0,normalizedParts[1]?.currency)}.</span></>:<span>{type==="income"||type==="reimbursement"?"На счёт":"Со счёта"} «{accounts.find(account=>account.id===normalizedParts[0]?.accountId)?.name}» {type==="income"||type==="reimbursement"?"поступит":"будет списано"} {formatMoney(normalizedParts[0]?.amount??0,normalizedParts[0]?.currency)}.</span>}</div>}

    </MobileSheet>
    {showDraftPrompt&&<MobileSheet open title="Сохранить как черновик?" description="Незавершённые данные не попадут в баланс" onClose={()=>setShowDraftPrompt(false)} className="draft-close-sheet" footer={<div className="draft-close-actions"><button type="button" className="delete" onClick={()=>{setShowDraftPrompt(false);onClose()}}>Удалить</button><button type="button" className="primary" onClick={saveAsDraft}>Сохранить</button></div>}><p>Можно сохранить введённые данные и уточнить обязательные поля позже в разделе «Операции».</p><button type="button" className="small-button" onClick={()=>setShowDraftPrompt(false)}>Продолжить редактирование</button></MobileSheet>}
  </>);
}

function PartFields({
  accounts,
  canDelete,
  part,
  title,
  hideAmount=false,
  onChange,
  onDelete
}: {
  accounts: Account[];
  canDelete: boolean;
  part: DraftPart;
  title: string;
  hideAmount?:boolean;
  onChange: (patch: Partial<DraftPart>) => void;
  onDelete?: () => void;
}) {
  const account = accounts.find(item => item.id === part.accountId);

  return (
    <div className="operation-part">
      <label>{title}
        <select value={part.accountId} onChange={e => onChange({ accountId: e.target.value })}>
          {accounts.map(accountItem => <option key={accountItem.id} value={accountItem.id}>{accountItem.icon} {accountItem.name}</option>)}
        </select>
      </label>
      {!hideAmount&&<label>Сумма операции
        <input inputMode="decimal" value={part.amount} onChange={e => onChange({ amount: e.target.value })} placeholder="0,00" />
      </label>}
      <label>Валюта суммы
        <select value={part.currency} onChange={e => onChange({ currency: e.target.value, sourceRate: e.target.value === "RUB" ? "1" : "" })}>
          {["RUB", "USD", "EUR", "KZT", "CNY"].map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
      {part.currency !== "RUB" && <label>1 {part.currency} в RUB
        <input inputMode="decimal" value={part.sourceRate} onChange={e => onChange({ sourceRate: e.target.value })} placeholder="Например, 90" />
      </label>}
      {account?.currency !== "RUB" && account?.currency !== part.currency && <label>1 {account?.currency} в RUB
        <input inputMode="decimal" value={part.accountRate} onChange={e => onChange({ accountRate: e.target.value })} placeholder="Например, 90" />
      </label>
      }
      {canDelete && (
        <button type="button" className="delete part-delete" onClick={onDelete} aria-label="Удалить часть">
          <Trash2 size={16} />
        </button>
      )}
    </div>
  );
}

function TransferFields({
  accounts,
  fromPart,
  toPart,
  rate,
  lastInput,
  onFromChange,
  onRateChange,
  onToChange,
  hideFromAmount=false
}: {
  accounts: Account[];
  fromPart: DraftPart;
  toPart: DraftPart;
  rate: string;
  lastInput: "from" | "to" | "rate";
  onFromChange: (patch: Partial<DraftPart>) => void;
  onRateChange: (value: string) => void;
  onToChange: (patch: Partial<DraftPart>) => void;
  hideFromAmount?:boolean;
}) {
  const fromAccount = accounts.find(item => item.id === fromPart.accountId);
  const toAccount = accounts.find(item => item.id === toPart.accountId);
  const sameCurrency = Boolean(fromAccount && toAccount && fromAccount.currency === toAccount.currency);
  const calculated = calculateTransferDraft(fromPart, toPart, rate, accounts, lastInput);

  return (
    <div className="transfer-box">
      <div className="operation-part transfer-part">
        <label>Списать со счёта
          <select value={fromPart.accountId} onChange={e => onFromChange({ accountId: e.target.value })}>
            {accounts.map(account => <option key={account.id} value={account.id}>{account.icon} {account.name}</option>)}
          </select>
        </label>
        {!hideFromAmount&&<label>Сумма списания {fromAccount?.currency ? `(${fromAccount.currency})` : ""}
          <input inputMode="decimal" value={calculated.fromAmount} onChange={e => onFromChange({ amount: e.target.value })} placeholder="0,00" />
        </label>}
      </div>

      <div className="operation-part transfer-part">
        <label>Зачислить на счёт
          <select value={toPart.accountId} onChange={e => onToChange({ accountId: e.target.value })}>
            {accounts.map(account => <option key={account.id} value={account.id}>{account.icon} {account.name}</option>)}
          </select>
        </label>
        <label>Сумма получения {toAccount?.currency ? `(${toAccount.currency})` : ""}
          <input inputMode="decimal" value={calculated.toAmount} onChange={e => onToChange({ amount: e.target.value })} placeholder="0,00" />
        </label>
      </div>

      {!sameCurrency && (
        <div className="transfer-rate">
          <label>Курс
            <input inputMode="decimal" value={calculated.rate} onChange={e => onRateChange(e.target.value)} placeholder="0,00" />
          </label>
          <span>1 {toAccount?.currency ?? "вал."} = {calculated.rate || "0"} {fromAccount?.currency ?? "вал."}</span>
        </div>
      )}
    </div>
  );
}

function toOperationPart(part: DraftPart, accounts: Account[]): OperationPart | undefined {
  const account = accounts.find(item => item.id === part.accountId);
  const amount = Number(part.amount.replace(",", "."));
  const sourceRate = part.currency === "RUB" ? 1 : Number(part.sourceRate.replace(",", "."));
  const accountRate = account?.currency === "RUB"
    ? 1
    : account?.currency === part.currency
      ? sourceRate
      : Number(part.accountRate.replace(",", "."));

  if (!account || !amount || amount <= 0 || !sourceRate || sourceRate <= 0 || !accountRate || accountRate <= 0) return undefined;
  const accountAmount = amount * sourceRate / accountRate;

  return {
    id: part.id,
    accountId: account.id,
    currency: account.currency,
    amount: accountAmount,
    inputAmount: amount,
    inputCurrency: part.currency,
    conversionRate: sourceRate / accountRate,
    exchangeRate: accountRate,
    baseAmount: amount * sourceRate,
    direction: part.direction
  };
}

function calculatedTransferParts(
  fromPart: DraftPart,
  toPart: DraftPart,
  rate: string,
  accounts: Account[],
  lastInput: "from" | "to" | "rate"
) {
  const calculated = calculateTransferDraft(fromPart, toPart, rate, accounts, lastInput);
  const fromAccount = accounts.find(item => item.id === fromPart.accountId);
  const toAccount = accounts.find(item => item.id === toPart.accountId);
  const fromAmount = calculated.fromAmount;
  const toAmount = calculated.toAmount;
  const transferRate = calculated.rate || "1";

  return [
    {
      ...fromPart,
      amount: fromAmount,
      currency: fromAccount?.currency ?? "RUB",
      sourceRate: fromAccount?.currency === "RUB" ? "1" : transferRate,
      accountRate: fromAccount?.currency === "RUB" ? "1" : transferRate,
      direction: "out" as const
    },
    {
      ...toPart,
      amount: toAmount,
      currency: toAccount?.currency ?? "RUB",
      sourceRate: toAccount?.currency === "RUB" ? "1" : transferRate,
      accountRate: toAccount?.currency === "RUB" ? "1" : transferRate,
      direction: "in" as const
    }
  ];
}

function calculateTransferDraft(
  fromPart: DraftPart,
  toPart: DraftPart,
  rate: string,
  accounts: Account[],
  lastInput: "from" | "to" | "rate"
) {
  const fromAccount = accounts.find(item => item.id === fromPart.accountId);
  const toAccount = accounts.find(item => item.id === toPart.accountId);
  const sameCurrency = Boolean(fromAccount && toAccount && fromAccount.currency === toAccount.currency);
  const fromAmount = parsePositiveNumber(fromPart.amount);
  const toAmount = parsePositiveNumber(toPart.amount);
  const exchangeRate = parsePositiveNumber(rate);

  if (sameCurrency) {
    const amount = lastInput === "to" ? toPart.amount : fromPart.amount || toPart.amount;
    return { fromAmount: amount, toAmount: amount, rate: "1" };
  }

  if (fromAmount && exchangeRate && lastInput !== "to") {
    return { fromAmount: fromPart.amount, toAmount: formatDraftNumber(fromAmount / exchangeRate), rate };
  }

  if (toAmount && exchangeRate && lastInput !== "from") {
    return { fromAmount: formatDraftNumber(toAmount * exchangeRate), toAmount: toPart.amount, rate };
  }

  if (fromAmount && toAmount) {
    return { fromAmount: fromPart.amount, toAmount: toPart.amount, rate: formatDraftNumber(fromAmount / toAmount) };
  }

  return { fromAmount: fromPart.amount, toAmount: toPart.amount, rate };
}

function parsePositiveNumber(value: string) {
  const number = Number(value.replace(",", "."));
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

function formatDraftNumber(value: number) {
  return Number.isFinite(value) ? String(Number(value.toFixed(8))) : "";
}
