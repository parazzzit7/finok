"use client";

import { FormEvent, useState } from "react";
import { Trash2 } from "lucide-react";
import { Account, ExchangeRate } from "@/lib/types";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import {FinokDateField} from "@/components/FinokDateWheelPicker";
import {todayDateOnly} from "@/lib/dateOnly";

type Props = { baseCurrency: string; rates: ExchangeRate[]; accounts: Account[]; reserveAccountIds: string[]; onBaseCurrency: (currency: string) => void; onRate: (rate: Omit<ExchangeRate, "id">) => void; onDeleteRate: (id: string) => void; onReserveAccounts: (ids: string[]) => void };

export function CurrencySettings(props: Props) {
  const [currency, setCurrency] = useState("USD");
  const [date, setDate] = useState(todayDateOnly());
  const [value, setValue] = useState("");
  function submit(event: FormEvent) { event.preventDefault(); const rateToRub = Number(value.replace(",", ".")); if (!rateToRub || rateToRub <= 0 || currency === "RUB") return; props.onRate({ currency, date, rateToRub }); setValue(""); }
  return <>
    <section className="panel settings-panel currency-settings"><div className="panel-title"><div><h2>Валютная модель</h2><small>Все сводные показатели пересчитываются в выбранную валюту</small></div></div>
      <label>Базовая валюта<select value={props.baseCurrency} onChange={e => props.onBaseCurrency(e.target.value)}>{SUPPORTED_CURRENCIES.map(item => <option key={item}>{item}</option>)}</select></label>
      <form className="rate-form" onSubmit={submit}><label>Валюта<select value={currency} onChange={e => setCurrency(e.target.value)}>{SUPPORTED_CURRENCIES.filter(item => item !== "RUB").map(item => <option key={item}>{item}</option>)}</select></label><label>Дата курса<FinokDateField value={date} onChange={setDate} label="Дата курса" /></label><label>1 {currency} в RUB<input inputMode="decimal" value={value} onChange={e => setValue(e.target.value)} placeholder="Например, 90" /></label><button className="primary">Сохранить курс</button></form>
      <div className="rate-list">{[...props.rates].sort((a,b)=>b.date.localeCompare(a.date)).map(rate => <div key={rate.id}><span><b>{rate.currency}</b><small>{rate.date}</small></span><strong>{rate.rateToRub} RUB</strong><button className="delete" onClick={() => props.onDeleteRate(rate.id)}><Trash2 size={16}/></button></div>)}{!props.rates.length && <div className="empty">Добавьте курсы валют. Для RUB курс всегда равен 1.</div>}</div>
    </section>
    <section className="panel settings-panel settings-archive"><div className="panel-title"><div><h2>Финансовая подушка</h2><small>Выберите счета, которые считаются резервом</small></div></div><div className="reserve-grid">{props.accounts.filter(account=>!account.archived).map(account=><label key={account.id}><input type="checkbox" checked={props.reserveAccountIds.includes(account.id)} onChange={e=>props.onReserveAccounts(e.target.checked?[...props.reserveAccountIds,account.id]:props.reserveAccountIds.filter(id=>id!==account.id))}/><span>{account.icon} {account.name}</span></label>)}</div></section>
  </>;
}
