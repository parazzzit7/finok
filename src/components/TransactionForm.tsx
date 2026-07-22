"use client";

import { FormEvent, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Account, Category, OperationPart, Transaction, TransactionType } from "@/lib/types";
import { formatMoney } from "@/lib/money";

type DraftPart = {
  id: string;
  accountId: string;
  amount: string;
  exchangeRate: string;
  direction: "in" | "out";
};

type Props = {
  accounts: Account[];
  categories: Category[];
  initialTransaction?: Transaction;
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
  }) => void;
  onClose: () => void;
};

export function TransactionForm({ accounts, categories, initialTransaction, onSubmit, onClose }: Props) {
  const firstAccount = accounts[0]?.id ?? "";
  const secondAccount = accounts[1]?.id ?? firstAccount;
  const initialType = initialTransaction?.type === "investment" ? "expense" : initialTransaction?.type ?? "expense";
  const initialParts = initialTransaction?.parts?.map(part => ({
    id: part.id,
    accountId: part.accountId,
    amount: String(part.amount),
    exchangeRate: String(part.exchangeRate),
    direction: part.direction
  }));
  const [type, setType] = useState<Exclude<TransactionType, "investment">>(initialType);
  const [parts, setParts] = useState<DraftPart[]>(
    initialParts?.filter(part => part.direction !== "in" || initialType !== "transfer") ?? [
      { id: crypto.randomUUID(), accountId: firstAccount, amount: "", exchangeRate: "1", direction: "out" }
    ]
  );
  const [destinationPart, setDestinationPart] = useState<DraftPart>(
    initialParts?.find(part => part.direction === "in") ?? {
      id: crypto.randomUUID(),
      accountId: secondAccount,
      amount: "",
      exchangeRate: "1",
      direction: "in"
    }
  );
  const [transferRate, setTransferRate] = useState(initialTransaction?.transferExchangeRate ? String(initialTransaction.transferExchangeRate) : "");
  const [lastTransferInput, setLastTransferInput] = useState<"from" | "to" | "rate">("from");
  const [categoryId, setCategoryId] = useState(initialTransaction?.categoryId ?? "");
  const [title, setTitle] = useState(initialTransaction?.title ?? "");
  const [date, setDate] = useState(initialTransaction?.date ?? new Date().toISOString().slice(0, 10));
  const [comment, setComment] = useState(initialTransaction?.comment ?? "");

  const filteredCategories = useMemo(
    () => categories.filter(c => c.type === type),
    [categories, type]
  );

  const normalizedParts = useMemo(() => {
    const activeParts = type === "transfer" ? calculatedTransferParts(parts[0], destinationPart, transferRate, accounts, lastTransferInput) : parts;
    return activeParts
      .map(part => toOperationPart(part, accounts))
      .filter((part): part is OperationPart => Boolean(part));
  }, [accounts, destinationPart, lastTransferInput, parts, transferRate, type]);

  const baseAmount = normalizedParts
    .filter(part => type !== "transfer" || part.direction === "out")
    .reduce((sum, part) => sum + Math.abs(part.baseAmount), 0);

  function updatePart(id: string, patch: Partial<DraftPart>) {
    setParts(items => items.map(item => item.id === id ? { ...item, ...patch } : item));
  }

  function addPart() {
    setParts(items => [...items, { id: crypto.randomUUID(), accountId: firstAccount, amount: "", exchangeRate: "1", direction: type === "income" ? "in" : "out" }]);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!normalizedParts.length || !baseAmount || baseAmount <= 0) return;
    if (type === "transfer" && normalizedParts[0]?.accountId === normalizedParts[1]?.accountId) return;

    const savedTransferRate = type === "transfer"
      ? parsePositiveNumber(calculateTransferDraft(parts[0], destinationPart, transferRate, accounts, lastTransferInput).rate)
      : undefined;

    onSubmit({
      type,
      amount: baseAmount,
      baseAmount,
      accountId: normalizedParts[0].accountId,
      destinationAccountId: type === "transfer" ? normalizedParts[1]?.accountId : undefined,
      categoryId: type !== "transfer" ? categoryId || filteredCategories[0]?.id : undefined,
      title: title.trim() || undefined,
      date,
      comment: comment.trim() || undefined,
      transferExchangeRate: savedTransferRate,
      parts: normalizedParts
    });
    onClose();
  }

  function setOperationType(value: Exclude<TransactionType, "investment">) {
    setType(value);
    setParts(items => items.map(item => ({ ...item, direction: value === "income" ? "in" : "out" })));
    setDestinationPart(item => ({ ...item, direction: "in" }));
  }

  const visibleParts = type === "transfer" ? parts.slice(0, 1) : parts;

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form className="modal wide-modal" onSubmit={submit} onMouseDown={e => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{initialTransaction ? "Редактировать операцию" : "Новая операция"}</h2>
          <button type="button" className="icon-button" onClick={onClose}>×</button>
        </div>

        <div className="segmented">
          {(["expense", "income", "transfer"] as const).map(value => (
            <button
              type="button"
              className={type === value ? "active" : ""}
              onClick={() => setOperationType(value)}
              key={value}
            >
              {value === "expense" ? "Расход" : value === "income" ? "Доход" : "Перевод"}
            </button>
          ))}
        </div>

        <label>Название
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Необязательно" />
        </label>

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
          />
        ) : (
          <>
            <label>Категория
              <select value={categoryId} onChange={e => setCategoryId(e.target.value)}>
                <option value="">Выберите категорию</option>
                {filteredCategories.map(c => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
              </select>
            </label>

          <div className="operation-parts">
            <div className="panel-title">
              <h2>Части операции</h2>
              <button type="button" className="small-button" onClick={addPart}><Plus size={16} /> Часть</button>
            </div>
            {visibleParts.map((part, index) => (
              <PartFields
                accounts={accounts}
                canDelete={parts.length > 1}
                key={part.id}
                part={part}
                title={`Часть ${index + 1}`}
                onChange={patch => updatePart(part.id, patch)}
                onDelete={() => setParts(items => items.filter(item => item.id !== part.id))}
              />
            ))}
          </div>
          </>
        )}

        <div className="form-grid">
          <label>Дата
            <input type="date" value={date} onChange={e => setDate(e.target.value)} />
          </label>
          <label>Комментарий
            <input value={comment} onChange={e => setComment(e.target.value)} placeholder="Необязательно" />
          </label>
        </div>

        {type !== "transfer" && (
          <div className="base-total">
            <span>Сумма для аналитики</span>
            <strong>{formatMoney(baseAmount)}</strong>
          </div>
        )}

        <button className="primary" type="submit">Сохранить</button>
      </form>
    </div>
  );
}

function PartFields({
  accounts,
  canDelete,
  part,
  title,
  onChange,
  onDelete
}: {
  accounts: Account[];
  canDelete: boolean;
  part: DraftPart;
  title: string;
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
      <label>Сумма {account?.currency ? `(${account.currency})` : ""}
        <input inputMode="decimal" value={part.amount} onChange={e => onChange({ amount: e.target.value })} placeholder="0,00" />
      </label>
      <label>Курс к RUB
        <input inputMode="decimal" value={part.exchangeRate} onChange={e => onChange({ exchangeRate: e.target.value })} placeholder="1" />
      </label>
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
  onToChange
}: {
  accounts: Account[];
  fromPart: DraftPart;
  toPart: DraftPart;
  rate: string;
  lastInput: "from" | "to" | "rate";
  onFromChange: (patch: Partial<DraftPart>) => void;
  onRateChange: (value: string) => void;
  onToChange: (patch: Partial<DraftPart>) => void;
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
        <label>Сумма списания {fromAccount?.currency ? `(${fromAccount.currency})` : ""}
          <input inputMode="decimal" value={calculated.fromAmount} onChange={e => onFromChange({ amount: e.target.value })} placeholder="0,00" />
        </label>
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
  const exchangeRate = Number((part.exchangeRate || "1").replace(",", "."));

  if (!account || !amount || amount <= 0 || !exchangeRate || exchangeRate <= 0) return undefined;

  return {
    id: part.id,
    accountId: account.id,
    currency: account.currency,
    amount,
    exchangeRate,
    baseAmount: amount * exchangeRate,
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
      exchangeRate: fromAccount?.currency === "RUB" ? "1" : transferRate,
      direction: "out" as const
    },
    {
      ...toPart,
      amount: toAmount,
      exchangeRate: toAccount?.currency === "RUB" ? "1" : transferRate,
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
