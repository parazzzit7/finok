"use client";

import { useRef } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Camera, MessageCircle } from "lucide-react";
import { BottomSheet } from "@/components/BottomSheet";

type Action="expense"|"income"|"transfer"|"receipt"|"text";

export function QuickAddSheet({open,onClose,onAction}:{open:boolean;onClose:()=>void;onAction:(action:Action)=>void}){
  const pendingAction=useRef<Action|null>(null);
  const choose=(action:Action)=>{pendingAction.current=action;onClose()};
  return <BottomSheet open={open} onClose={onClose} onExited={()=>{const action=pendingAction.current;pendingAction.current=null;if(action)onAction(action)}} title="Что добавить?" description="Выберите самый быстрый способ">
    <div className="quick-add-list">
      <button onClick={()=>choose("expense")}><span className="quick-add-icon expense"><ArrowUpRight/></span><span><strong>Потратил</strong><small>Записать расход</small></span></button>
      <button onClick={()=>choose("income")}><span className="quick-add-icon income"><ArrowDownLeft/></span><span><strong>Получил</strong><small>Записать доход</small></span></button>
      <button onClick={()=>choose("transfer")}><span className="quick-add-icon transfer"><ArrowLeftRight/></span><span><strong>Перевёл</strong><small>Между своими счетами</small></span></button>
      <button onClick={()=>choose("receipt")}><span className="quick-add-icon"><Camera/></span><span><strong>Сканировать чек</strong><small>Сначала покажем результат для проверки</small></span></button>
      <button onClick={()=>choose("text")}><span className="quick-add-icon"><MessageCircle/></span><span><strong>Описать текстом</strong><small>Например: «кофе 350 рублей»</small></span></button>
    </div>
  </BottomSheet>;
}
