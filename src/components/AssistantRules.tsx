"use client";

import { createPortal } from "react-dom";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type RefObject } from "react";
import { AlertTriangle, ArrowLeft, ChevronRight, ListChecks, Plus, Search, Trash2, X } from "lucide-react";
import { MobileSheet } from "@/components/MobileSheet";
import type { Account, CategorizationRule, Category, Transaction } from "@/lib/types";
import {
  findCategorizationRuleConflicts,
  generatedRuleName,
  resolveCategorizationRule,
  ruleHistoryMatches,
  ruleMatches,
  ruleOperatorLabel,
  sortCategorizationRules,
  type RuleOperator,
} from "@/lib/categorizationRules";
import { formatMoney } from "@/lib/money";

type Props = {
  rules: CategorizationRule[];
  categories: Category[];
  accounts: Account[];
  transactions: Transaction[];
  initialDraft?: Partial<Pick<CategorizationRule, "text" | "categoryId">>;
  onSave: (rule: Omit<CategorizationRule, "id"> | CategorizationRule) => string | void;
  onDelete: (id: string) => void;
  onApplyHistory: (rule: CategorizationRule, mode: "uncategorized" | "all") => number;
  onBack: () => void;
};

type Draft = Omit<CategorizationRule, "id">;
type SavedRule = { rule: CategorizationRule; created: boolean };
type ExtraKind = "text" | "account" | "currency" | "type" | "amount";
type AmountMode = "equals" | "minimum" | "maximum" | "range";
type PickerPosition = { top: number; left: number };

const empty = (): Draft => ({ name: "", priority: 100, enabled: true, categoryId: "", text: "", operator: "contains", matchMode: "all", textConditions: [] });
const typeLabel = (type?: CategorizationRule["transactionType"]) => type === "expense" ? "Расход" : type === "income" ? "Доход" : type === "transfer" ? "Перевод" : "";
const extraLabel: Record<ExtraKind, string> = { text: "Название / получатель", account: "Счёт", currency: "Валюта", type: "Тип операции", amount: "Сумма" };

function title(rule: CategorizationRule, category?: Category) { return rule.name || generatedRuleName(rule, category?.name ?? "Категория"); }

function conditionSummary(rule: Pick<CategorizationRule, "text" | "recipient" | "operator" | "textConditions" | "minAmount" | "maxAmount" | "accountId" | "currency" | "transactionType">, accounts: Account[]) {
  const result = [rule.text ? `Название или получатель ${ruleOperatorLabel(rule.operator)} «${rule.text}»` : rule.recipient ? `Получатель содержит «${rule.recipient}»` : ""];
  for (const condition of rule.textConditions ?? []) result.push(`Название или получатель ${ruleOperatorLabel(condition.operator)} «${condition.text}»`);
  if (rule.minAmount !== undefined || rule.maxAmount !== undefined) result.push(rule.minAmount !== undefined && rule.maxAmount !== undefined ? `Сумма от ${formatMoney(rule.minAmount)} до ${formatMoney(rule.maxAmount)}` : rule.minAmount !== undefined ? `Сумма от ${formatMoney(rule.minAmount)}` : `Сумма до ${formatMoney(rule.maxAmount!)}`);
  if (rule.accountId) result.push(`Счёт · ${accounts.find((item) => item.id === rule.accountId)?.name ?? ""}`);
  if (rule.currency) result.push(`Валюта · ${rule.currency}`);
  if (rule.transactionType) result.push(`Тип · ${typeLabel(rule.transactionType)}`);
  return result.filter(Boolean);
}

function editorExtras(draft: Draft): ExtraKind[] {
  const extras: ExtraKind[] = [];
  if (draft.textConditions?.length) extras.push("text");
  if (draft.accountId !== undefined) extras.push("account");
  if (draft.currency !== undefined) extras.push("currency");
  if (draft.transactionType !== undefined) extras.push("type");
  if (draft.minAmount !== undefined || draft.maxAmount !== undefined) extras.push("amount");
  return extras;
}

function amountModeFor(draft: Draft): AmountMode {
  if (draft.minAmount !== undefined && draft.maxAmount !== undefined) return draft.minAmount === draft.maxAmount ? "equals" : "range";
  return draft.maxAmount !== undefined ? "maximum" : "minimum";
}

function operationCount(count: number) {
  const tens = count % 100;
  const ones = count % 10;
  const noun = tens >= 11 && tens <= 14 ? "операций" : ones === 1 ? "операция" : ones >= 2 && ones <= 4 ? "операции" : "операций";
  return `${count} ${noun}`;
}

function useDesktopPointer() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 581px) and (hover: hover) and (pointer: fine)");
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return desktop;
}

function ConditionPickerOptions({ options, onSelect }: { options: ExtraKind[]; onSelect: (kind: ExtraKind) => void }) {
  return <div className="rule-condition-picker">{options.map((kind) => <button type="button" key={kind} onClick={() => onSelect(kind)}><span>{extraLabel[kind]}</span><ChevronRight size={18} /></button>)}</div>;
}

function DesktopConditionPopover({ open, anchorRef, options, onSelect, onClose }: { open: boolean; anchorRef: RefObject<HTMLButtonElement | null>; options: ExtraKind[]; onSelect: (kind: ExtraKind) => void; onClose: () => void }) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<PickerPosition>({ top: 8, left: 8 });
  const place = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const width = 320;
    const height = 320;
    const gap = 8;
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
    const opensBelow = window.innerHeight - rect.bottom >= height + gap || rect.top < height + gap;
    setPosition({ left, top: opensBelow ? Math.min(rect.bottom + gap, window.innerHeight - height - 8) : Math.max(8, rect.top - height - gap) });
  }, [anchorRef]);
  useLayoutEffect(() => {
    if (!open) return;
    place();
    const refresh = () => place();
    window.addEventListener("resize", refresh);
    return () => window.removeEventListener("resize", refresh);
  }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!popoverRef.current?.contains(target) && !anchorRef.current?.contains(target)) onClose();
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [anchorRef, onClose, open]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(<div ref={popoverRef} className="rule-condition-popover" role="dialog" aria-label="Добавить условие" style={position}><header><b>Добавить условие</b><button type="button" aria-label="Закрыть выбор условий" onClick={onClose}><X size={18} /></button></header><ConditionPickerOptions options={options} onSelect={onSelect} /></div>, document.body);
}

export function AssistantRules(props: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "off" | "conflicts">("all");
  const [editing, setEditing] = useState<CategorizationRule | "new" | null>(props.initialDraft ? "new" : null);
  const [saved, setSaved] = useState<SavedRule | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const conflictIds = useMemo(() => findCategorizationRuleConflicts(props.rules, props.transactions, props.accounts), [props.rules, props.transactions, props.accounts]);
  const visible = sortCategorizationRules(props.rules).filter((rule) => {
    const accepted = filter === "all" || filter === "active" ? rule.enabled : filter === "off" ? !rule.enabled : conflictIds.has(rule.id);
    return accepted && title(rule, props.categories.find((category) => category.id === rule.categoryId)).toLocaleLowerCase("ru-RU").includes(query.toLocaleLowerCase("ru-RU"));
  });
  const finishSave = (next: CategorizationRule, created: boolean) => { props.onSave(next); setEditing(null); setSaved({ rule: next, created }); };
  const apply = (mode: "uncategorized" | "all") => { props.onApplyHistory(saved!.rule, mode); setSaved(null); setConfirmAll(false); };
  if (editing) return <RuleEditor {...props} rule={editing === "new" ? undefined : editing} seed={editing === "new" ? props.initialDraft : undefined} onBack={() => setEditing(null)} onSaved={finishSave} />;
  const matching = saved ? ruleHistoryMatches(saved.rule, props.transactions, props.accounts) : [];
  const safeCount = saved ? ruleHistoryMatches(saved.rule, props.transactions, props.accounts, "uncategorized").length : 0;
  const hasRules = props.rules.length > 0;

  return <section className="assistant-rules-screen" aria-label="Правила помощника">
    <header className="assistant-rules-head"><button className="icon-button" aria-label="Назад к помощнику" onClick={props.onBack}><ArrowLeft size={20} /></button><div><h1>Правила помощника</h1><small>Автоматическая обработка похожих операций</small></div></header>
    <section className="assistant-rules-overview"><div><h2>Автокатегоризация</h2><p>Правила автоматически выбирают категорию для похожих операций.</p></div>{hasRules && <button className="small-button assistant-rules-create" onClick={() => setEditing("new")}><Plus size={16} />Создать</button>}</section>
    {saved && <section className="rule-history-step" role="dialog" aria-label="Применить правило к истории"><h2>{saved.created ? "Правило создано" : "Правило сохранено"}</h2><p>{matching.length ? `Найдено ${matching.length} подходящих прошлых операций.` : "Подходящих прошлых операций нет."}</p>{matching.length > 0 && <div className="form-actions"><button className="small-button" onClick={() => apply("uncategorized")}>Только без категории ({safeCount})</button><button className="small-button" onClick={() => setConfirmAll(true)}>Ко всем подходящим</button><button className="small-button" onClick={() => setSaved(null)}>Не менять прошлые операции</button></div>}{confirmAll && <div className="rule-delete-confirm"><b>Будет изменено {matching.length} операций</b><small>Существующие категории этих операций могут быть заменены.</small><button type="button" onClick={() => setConfirmAll(false)}>Отмена</button><button type="button" className="danger" onClick={() => apply("all")}>Применить</button></div>}</section>}
    {props.rules.length > 3 && <><label className="assistant-rule-search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Найти правило" /></label><div className="assistant-rule-filters">{(["all", "active", "off", "conflicts"] as const).map((value) => <button className={filter === value ? "active" : ""} onClick={() => setFilter(value)} key={value}>{value === "all" ? "Все" : value === "active" ? "Активные" : value === "off" ? "Отключённые" : "Конфликты"}</button>)}</div></>}
    {!hasRules ? <section className="assistant-rules-empty"><ListChecks size={24} aria-hidden="true" /><div><h2>Пока нет правил</h2><small>Например: «Перекрёсток» → Продукты</small></div><button className="primary-button" onClick={() => setEditing("new")}>Создать первое правило</button></section> : <div className="assistant-rule-list">{visible.map((rule) => { const category = props.categories.find((item) => item.id === rule.categoryId); return <article key={rule.id}><button className="assistant-rule-card" onClick={() => setEditing(rule)}><span className="rule-category-dot" style={{ background: category?.color }}>{category?.icon ?? "•"}</span><span><b>{title(rule, category)}</b><small>{conditionSummary(rule, props.accounts).join(" · ")}</small>{conflictIds.has(rule.id) && <small className="rule-conflict"><AlertTriangle size={14} />Конфликт</small>}<small>Сработает для новых подходящих операций</small></span><ChevronRight size={18} /></button><label className="assistant-rule-toggle"><input type="checkbox" checked={rule.enabled} onChange={(event) => props.onSave({ ...rule, enabled: event.target.checked })} /><span>{rule.enabled ? "Активно" : "Отключено"}</span></label></article>; })}</div>}
  </section>;
}

function RuleEditor({ rule, seed, onBack, onSaved, ...props }: Props & { rule?: CategorizationRule; seed?: Partial<Pick<CategorizationRule, "text" | "categoryId">>; onBack: () => void; onSaved: (rule: CategorizationRule, created: boolean) => void }) {
  const initialDraft = (): Draft => rule ? { ...rule, textConditions: rule.textConditions ?? [], matchMode: rule.matchMode ?? "all" } : { ...empty(), ...seed };
  const [draft, setDraft] = useState<Draft>(initialDraft);
  const [extras, setExtras] = useState<ExtraKind[]>(() => editorExtras(initialDraft()));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showName, setShowName] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showAllPreview, setShowAllPreview] = useState(false);
  const [amountMode, setAmountMode] = useState<AmountMode>(() => amountModeFor(initialDraft()));
  const addConditionRef = useRef<HTMLButtonElement>(null);
  const pickerTimer = useRef<number | null>(null);
  const isDesktop = useDesktopPointer();
  const category = props.categories.find((item) => item.id === draft.categoryId);
  const hasPreviewCondition = Boolean(draft.text?.trim());
  const previewRule = { ...draft, id: rule?.id ?? "preview" };
  const matching = useMemo(() => hasPreviewCondition ? props.transactions.filter((transaction) => ruleMatches(previewRule, transaction, props.accounts.find((account) => account.id === transaction.accountId))) : [], [hasPreviewCondition, previewRule, props.transactions, props.accounts]);
  const conflicts = useMemo(() => rule ? Array.from(new Map(matching.flatMap((transaction) => resolveCategorizationRule(props.rules, transaction, props.accounts).conflicts).filter((candidate) => candidate.id !== rule.id).map((candidate) => [candidate.id, candidate])).values()) : [], [rule, matching, props.rules, props.accounts]);
  const textConditions = draft.textConditions ?? [];
  const previewItems = showAllPreview ? matching : matching.slice(0, 3);
  const isValid = Boolean(draft.text?.trim() && draft.categoryId);
  const save = (event: FormEvent) => { event.preventDefault(); if (!isValid) return; const next = { ...draft, id: rule?.id ?? crypto.randomUUID(), name: draft.name.trim() || generatedRuleName(draft, category?.name ?? "Категория") }; onSaved(next, !rule); };
  const addExtra = (kind: ExtraKind) => { if (kind === "text") setDraft((current) => ({ ...current, textConditions: [...(current.textConditions ?? []), { text: "", operator: "contains" }] })); if (!extras.includes(kind)) setExtras((current) => [...current, kind]); setPickerOpen(false); };
  const removeExtra = (kind: Exclude<ExtraKind, "text">) => { setExtras((current) => current.filter((item) => item !== kind)); if (kind === "account") setDraft((current) => ({ ...current, accountId: undefined })); if (kind === "currency") setDraft((current) => ({ ...current, currency: undefined })); if (kind === "type") setDraft((current) => ({ ...current, transactionType: undefined })); if (kind === "amount") setDraft((current) => ({ ...current, minAmount: undefined, maxAmount: undefined })); };
  const setAmountKind = (mode: AmountMode) => { setAmountMode(mode); setDraft((current) => ({ ...current, minAmount: undefined, maxAmount: undefined })); };
  const availableExtras = (["text", "account", "currency", "type", "amount"] as ExtraKind[]).filter((kind) => kind === "text" || !extras.includes(kind));
  const closePicker = () => { if (pickerTimer.current !== null) window.clearTimeout(pickerTimer.current); pickerTimer.current = null; setPickerOpen(false); };
  const togglePicker = () => {
    if (pickerOpen) return closePicker();
    pickerTimer.current = window.setTimeout(() => { pickerTimer.current = null; setPickerOpen(true); }, 96);
  };
  useEffect(() => () => { if (pickerTimer.current !== null) window.clearTimeout(pickerTimer.current); }, []);

  return <section className="assistant-rules-screen rule-editor" aria-label={rule ? "Редактирование правила" : "Новое правило"}>
    <header className="assistant-rules-head"><button className="icon-button" aria-label="К правилам помощника" onClick={onBack}><ArrowLeft size={20} /></button><div><h1>{rule ? "Редактирование правила" : "Новое правило"}</h1></div></header>
    <form onSubmit={save} className="assistant-rule-form">
      <section className="assistant-rule-section"><span className="rule-section-label">Если</span><label className="rule-field rule-primary-condition"><span>Название или получатель</span><select value={draft.operator ?? "contains"} onChange={(event) => setDraft({ ...draft, operator: event.target.value as RuleOperator })}>{(["contains", "equals", "startsWith", "endsWith", "notContains"] as RuleOperator[]).map((value) => <option value={value} key={value}>{ruleOperatorLabel(value)}</option>)}</select><input value={draft.text ?? ""} onChange={(event) => setDraft({ ...draft, text: event.target.value })} placeholder="Перекрёсток" /></label>
        {textConditions.length > 0 && <div className="rule-text-conditions"><div className="rule-match-mode" role="group" aria-label="Совпадение условий"><span>Совпадение</span><div><button type="button" className={(draft.matchMode ?? "all") === "all" ? "active" : ""} onClick={() => setDraft({ ...draft, matchMode: "all" })}>Все условия</button><button type="button" className={draft.matchMode === "any" ? "active" : ""} onClick={() => setDraft({ ...draft, matchMode: "any" })}>Хотя бы одно</button></div></div>{textConditions.map((condition, index) => <label className="rule-field rule-secondary-condition" key={index}><span>Название или получатель</span><div className="rule-inline-fields"><select value={condition.operator ?? "contains"} onChange={(event) => setDraft({ ...draft, textConditions: textConditions.map((value, itemIndex) => itemIndex === index ? { ...value, operator: event.target.value as RuleOperator } : value) })}>{(["contains", "equals", "startsWith", "endsWith", "notContains"] as RuleOperator[]).map((value) => <option value={value} key={value}>{ruleOperatorLabel(value)}</option>)}</select><input value={condition.text} onChange={(event) => setDraft({ ...draft, textConditions: textConditions.map((value, itemIndex) => itemIndex === index ? { ...value, text: event.target.value } : value) })} placeholder="Пятёрочка" /><button type="button" className="rule-remove-icon" aria-label="Удалить условие" onClick={() => setDraft({ ...draft, textConditions: textConditions.filter((_, itemIndex) => itemIndex !== index) })}><X size={17} /></button></div></label>)}</div>}
        {extras.includes("account") && <label className="rule-field rule-extra-field"><span>Счёт</span><select value={draft.accountId ?? ""} onChange={(event) => setDraft({ ...draft, accountId: event.target.value || undefined })}><option value="">Выберите счёт</option>{props.accounts.filter((item) => !item.archived).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select><button type="button" className="rule-remove-link" onClick={() => removeExtra("account")}>Удалить</button></label>}
        {extras.includes("currency") && <label className="rule-field rule-extra-field"><span>Валюта</span><div className="rule-input-with-action"><input value={draft.currency ?? ""} onChange={(event) => setDraft({ ...draft, currency: event.target.value.toUpperCase() || undefined })} placeholder="RUB" maxLength={3} /><button type="button" className="rule-remove-icon" aria-label="Удалить валюту" onClick={() => removeExtra("currency")}><X size={17} /></button></div></label>}
        {extras.includes("type") && <label className="rule-field rule-extra-field"><span>Тип операции</span><select value={draft.transactionType ?? ""} onChange={(event) => setDraft({ ...draft, transactionType: event.target.value as CategorizationRule["transactionType"] || undefined })}><option value="">Выберите тип</option><option value="expense">Расход</option><option value="income">Доход</option><option value="transfer">Перевод</option></select><button type="button" className="rule-remove-link" onClick={() => removeExtra("type")}>Удалить</button></label>}
        {extras.includes("amount") && <div className="rule-field rule-extra-field"><span>Сумма</span><select value={amountMode} onChange={(event) => setAmountKind(event.target.value as AmountMode)}><option value="equals">Равно</option><option value="minimum">Больше или равно</option><option value="maximum">Меньше или равно</option><option value="range">От … до …</option></select>{amountMode === "range" ? <div className="rule-inline-fields amount-range"><input inputMode="decimal" value={draft.minAmount ?? ""} onChange={(event) => setDraft({ ...draft, minAmount: event.target.value ? Number(event.target.value) : undefined })} placeholder="От" /><input inputMode="decimal" value={draft.maxAmount ?? ""} onChange={(event) => setDraft({ ...draft, maxAmount: event.target.value ? Number(event.target.value) : undefined })} placeholder="До" /></div> : <input inputMode="decimal" value={amountMode === "maximum" ? draft.maxAmount ?? "" : draft.minAmount ?? ""} onChange={(event) => { const value = event.target.value ? Number(event.target.value) : undefined; setDraft({ ...draft, minAmount: amountMode === "maximum" ? undefined : value, maxAmount: amountMode === "maximum" ? value : amountMode === "equals" ? value : undefined }); }} placeholder="5 000 ₽" />}<button type="button" className="rule-remove-link" onClick={() => removeExtra("amount")}>Удалить</button></div>}
        <button ref={addConditionRef} type="button" className="rule-add-condition" onPointerDown={() => { const active = document.activeElement; if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) active.blur(); }} onClick={togglePicker}><Plus size={17} />Добавить условие</button>
      </section>
      <section className="assistant-rule-section rule-result-section"><span className="rule-section-label">То</span><label className="rule-field"><span>Категория</span><select value={draft.categoryId} onChange={(event) => setDraft({ ...draft, categoryId: event.target.value })}><option value="">Выберите категорию</option>{props.categories.filter((item) => !item.archived && item.type === "expense").map((item) => <option value={item.id} key={item.id}>{item.icon} {item.name}</option>)}</select></label></section>
      <section className="assistant-rule-preview"><span className="rule-section-label">Проверка</span><b>{!hasPreviewCondition ? "Введите условие, чтобы проверить правило" : matching.length ? `Под правило подходят ${operationCount(matching.length)}` : "Пока среди существующих операций совпадений нет."}</b>{hasPreviewCondition && previewItems.map((transaction) => <small key={transaction.id}><span>{transaction.title ?? transaction.comment ?? "Операция"}</span><strong>{transaction.type === "expense" ? "−" : "+"}{formatMoney(transaction.amount)}</strong></small>)}{matching.length > 3 && <button type="button" className="rule-show-matches" onClick={() => setShowAllPreview((value) => !value)}>{showAllPreview ? "Свернуть" : `Показать все ${matching.length}`}</button>}</section>
      {conflicts.length > 0 && <section className="rule-conflict"><b>Конфликт правил</b><small>Для одних и тех же операций также подходят: {conflicts.map((candidate) => candidate.name).join(", ")}.</small><button type="button" className="small-button" onClick={() => { const priority = Math.min(...conflicts.map((candidate) => candidate.priority), rule?.priority ?? 100) - 1; const next = { ...draft, id: rule!.id, priority, name: draft.name || rule!.name }; props.onSave(next); onSaved(next, false); }}>Это правило важнее</button></section>}
      {rule && <button type="button" className="rule-secondary-action" onClick={() => setShowName((value) => !value)}>Название правила</button>}{showName && <label className="rule-field rule-name-field"><span>Название правила</span><input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>}
      <footer className="rule-sticky-action"><button className="primary-button" disabled={!isValid}>{rule ? "Сохранить изменения" : "Создать правило"}</button></footer>
      {rule && <>{confirmDelete ? <div className="rule-delete-confirm"><b>Удалить правило?</b><small>Уже назначенные категории останутся без изменений.</small><button type="button" onClick={onBack}>Отмена</button><button type="button" className="danger" onClick={() => { props.onDelete(rule.id); onBack(); }}>Удалить</button></div> : <button type="button" className="delete-rule" onClick={() => setConfirmDelete(true)}><Trash2 size={16} />Удалить правило</button>}</>}
    </form>
    <DesktopConditionPopover open={pickerOpen && isDesktop} anchorRef={addConditionRef} options={availableExtras} onSelect={addExtra} onClose={closePicker} />
    <MobileSheet open={pickerOpen && !isDesktop} title="Добавить условие" onClose={closePicker} className="rule-condition-sheet" closeLabel="Закрыть выбор условий" initialFocus="sheet" draggable={false}><ConditionPickerOptions options={availableExtras} onSelect={addExtra} /></MobileSheet>
  </section>;
}
