"use client";

import { FormEvent, useMemo, useState } from "react";
import type { Account, FinancialProduct, InterestCapitalization, InterestFrequency, ProductTermsPatch } from "@/lib/types";
import { resolveProductTermsAtDate } from "@/lib/productTerms";
import { BottomSheet } from "@/components/BottomSheet";
import { interestFrequencyLabel, productTypeLabel } from "@/components/ProductForm";
import { FinokDateField } from "@/components/FinokDateWheelPicker";
import { todayDateOnly } from "@/lib/dateOnly";

type Props = {
  product: FinancialProduct;
  accounts: Account[];
  onSubmit: (patch: ProductTermsPatch, effectiveFrom: string) => { ok: boolean; error?: string };
  onClose: () => void;
};

const frequencies: InterestFrequency[] = ["daily", "monthly", "yearly"];

export function ProductTermsForm({ product, accounts, onSubmit, onClose }: Props) {
  const today = todayDateOnly();
  const current = useMemo(() => resolveProductTermsAtDate(product, product.termsChanges, today), [product, today]);
  const [name, setName] = useState("");
  const [principal, setPrincipal] = useState("");
  const [annualRate, setAnnualRate] = useState("");
  const [interestFrequency, setInterestFrequency] = useState<InterestFrequency | "">("");
  const [capitalization, setCapitalization] = useState<InterestCapitalization | "">("");
  const [endDate, setEndDate] = useState("");
  const [accountId, setAccountId] = useState("");
  const [comment, setComment] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(today);
  const [error, setError] = useState("");
  const number = (value: string) => Number(value.replace(",", "."));
  const patch: ProductTermsPatch = {
    ...(name.trim() ? { name: name.trim() } : {}),
    ...(principal.trim() ? { principal: number(principal) } : {}),
    ...(annualRate.trim() ? { annualRate: number(annualRate) } : {}),
    ...(interestFrequency ? { interestFrequency } : {}),
    ...(capitalization ? { capitalization } : {}),
    ...(endDate ? { endDate } : {}),
    ...(accountId ? { accountId } : {}),
    ...(comment.trim() ? { comment: comment.trim() } : {})
  };
  const changes = Object.entries(patch);
  const labels: Record<string, string> = { name: "название", principal: "сумма", annualRate: "ставка", interestFrequency: "начисление", capitalization: "капитализация", endDate: "дата окончания", accountId: "счёт", comment: "комментарий" };
  function submit(event: FormEvent) {
    event.preventDefault();
    const result = onSubmit(patch, effectiveFrom);
    if (!result.ok) { setError(result.error ?? "Не удалось сохранить изменения"); return; }
    onClose();
  }
  const matchingAccounts = accounts.filter(account => !account.archived && account.currency === current.currency);
  return <BottomSheet open title={`Редактировать ${productTypeLabel(product.type).toLowerCase()}`} description="Заполните только изменившиеся поля" onClose={onClose} className="product-sheet" footer={<button className="primary product-sheet-submit" type="submit" form="product-terms-form" disabled={!changes.length}>Сохранить изменения</button>}>
    <form id="product-terms-form" className="product-sheet-form" onSubmit={submit}>
      <p className="field-hint">Пустое поле не меняет условие. Сейчас: {current.name}.</p>
      <label>Название<input value={name} onChange={event=>setName(event.target.value)} placeholder={current.name}/></label>
      <div className="form-grid"><label>Сумма<input inputMode="decimal" value={principal} onChange={event=>setPrincipal(event.target.value)} placeholder={String(current.principal)}/></label><label>Ставка, %<input inputMode="decimal" value={annualRate} onChange={event=>setAnnualRate(event.target.value)} placeholder={String(current.annualRate)}/></label></div>
      <label>{product.type === "loan" ? "Счёт получения и оплаты" : "Счёт списания / зачисления"}<select value={accountId} onChange={event=>setAccountId(event.target.value)}><option value="">Сейчас: {accounts.find(account=>account.id===current.accountId)?.name ?? "не выбран"}</option>{matchingAccounts.map(account=><option key={account.id} value={account.id}>{account.icon} {account.name}</option>)}</select></label>
      <details className="form-disclosure"><summary>Дополнительные параметры <span>Начисление, срок и комментарий</span></summary><div className="disclosure-fields"><label>Начисление процентов<select value={interestFrequency} onChange={event=>setInterestFrequency(event.target.value as InterestFrequency|"")}><option value="">Сейчас: {interestFrequencyLabel(current.interestFrequency)}</option>{frequencies.map(value=><option value={value} key={value}>{interestFrequencyLabel(value)}</option>)}</select></label>{product.type === "deposit" && <label>Капитализация процентов<select value={capitalization} onChange={event=>setCapitalization(event.target.value as InterestCapitalization|"")}><option value="">Сейчас: {current.capitalization === "capitalized" ? "С капитализацией" : "Без капитализации"}</option><option value="capitalized">С капитализацией</option><option value="simple">Без капитализации</option></select></label>}<label>Дата окончания<FinokDateField value={endDate||current.endDate||today} onChange={setEndDate} label="Дата окончания"/><small className="field-hint">Сейчас: {current.endDate ?? "не указана"}</small></label><label>Комментарий<textarea value={comment} onChange={event=>setComment(event.target.value)} placeholder={current.comment ?? "Не указан"}/></label></div></details>
      <label>Дата применения изменений <FinokDateField value={effectiveFrom} onChange={setEffectiveFrom} label="Дата применения изменений"/></label>
      {effectiveFrom < today && <p className="warning">Изменение применится задним числом: прогноз пересчитается с этой даты. Реальные операции не изменятся.</p>}
      {changes.length > 0 && <div className="reconciliation-preview"><b>С {effectiveFrom}:</b>{changes.map(([key, value])=><span key={key}>{labels[key]}: {String(value)}</span>)}</div>}
      {error && <p className="warning">{error}</p>}
    </form>
  </BottomSheet>;
}
