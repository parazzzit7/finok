"use client";

import { useRef } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Camera, MessageCircle } from "lucide-react";
import { BottomSheet } from "@/components/BottomSheet";

type Action="expense"|"income"|"transfer"|"receipt"|"text";

export function QuickAddSheet({open,onClose,onAction}:{open:boolean;onClose:()=>void;onAction:(action:Action)=>void}){
  const pendingAction=useRef<Action|null>(null);
  const choose=(action:Action)=>{pendingAction.current=action;onClose()};
  return <BottomSheet open={open} onClose={onClose} onExited={()=>{const action=pendingAction.current;pendingAction.current=null;if(action)onAction(action)}} title="Добавить операцию" description="Выберите самый быстрый способ" className="quick-add-sheet">
    <div className="quick-add-groups">
      <section className="quick-add-group quick-add-primary" aria-labelledby="quick-add-primary-title">
        <h3 id="quick-add-primary-title">Основные действия</h3>
        <div className="quick-add-actions">
          <button type="button" onClick={()=>choose("expense")}><span className="quick-add-icon expense" aria-hidden="true"><ArrowUpRight/></span><strong>Добавить расход</strong></button>
          <button type="button" onClick={()=>choose("income")}><span className="quick-add-icon income" aria-hidden="true"><ArrowDownLeft/></span><strong>Добавить доход</strong></button>
          <button type="button" onClick={()=>choose("transfer")}><span className="quick-add-icon transfer" aria-hidden="true"><ArrowLeftRight/></span><strong>Перевод</strong></button>
        </div>
      </section>
      <section className="quick-add-group quick-add-smart" aria-labelledby="quick-add-smart-title">
        <h3 id="quick-add-smart-title">Умный ввод</h3>
        <div className="quick-add-actions">
          <button type="button" onClick={()=>choose("receipt")}><span className="quick-add-icon" aria-hidden="true"><Camera/></span><span><strong>Сканировать чек</strong><small>Сначала покажем результат для проверки</small></span></button>
          <button type="button" onClick={()=>choose("text")}><span className="quick-add-icon" aria-hidden="true"><MessageCircle/></span><span><strong>Описать текстом</strong><small>Например: «кофе 350 рублей»</small></span></button>
        </div>
      </section>
    </div>
  </BottomSheet>;
}
