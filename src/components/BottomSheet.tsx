"use client";

import { ReactNode, useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";

type Props = {
  open: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  onExited?: () => void;
  dismissible?: boolean;
  className?: string;
};

export function BottomSheet({open,title,description,children,onClose,onExited,dismissible=true,className=""}:Props){
  const [rendered,setRendered]=useState(open);
  const [active,setActive]=useState(false);
  const sheetRef=useRef<HTMLElement>(null);
  const openerRef=useRef<HTMLElement|null>(null);
  const closeRef=useRef(onClose);
  const exitedRef=useRef(false);
  const onExitedRef=useRef(onExited);
  const dragStartRef=useRef<number|null>(null);
  const dragDeltaRef=useRef(0);
  const titleId=useId();
  const descriptionId=useId();
  closeRef.current=onClose;
  onExitedRef.current=onExited;

  useEffect(()=>{
    if(open){
      exitedRef.current=false;
      setRendered(true);
      openerRef.current=document.activeElement as HTMLElement|null;
      requestAnimationFrame(()=>setActive(true));
      return;
    }
    setActive(false);
  },[open]);

  useEffect(()=>{
    if(!rendered)return;
    const scrollY=window.scrollY;
    const body=document.body;
    const previous={position:body.style.position,top:body.style.top,width:body.style.width,overflow:body.style.overflow};
    body.style.position="fixed";body.style.top=`-${scrollY}px`;body.style.width="100%";body.style.overflow="hidden";
    const focusTimer=window.setTimeout(()=>sheetRef.current?.querySelector<HTMLElement>("button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])")?.focus(),30);
    const onKey=(event:KeyboardEvent)=>{
      if(event.key==="Escape"&&dismissible){closeRef.current();return}
      if(event.key!=="Tab"||!sheetRef.current)return;
      const focusable=[...sheetRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
      if(!focusable.length)return;
      const first=focusable[0];const last=focusable[focusable.length-1];
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
    };
    document.addEventListener("keydown",onKey);
    return()=>{window.clearTimeout(focusTimer);document.removeEventListener("keydown",onKey);body.style.position=previous.position;body.style.top=previous.top;body.style.width=previous.width;body.style.overflow=previous.overflow;window.scrollTo(0,scrollY);openerRef.current?.focus()};
  },[rendered,dismissible]);

  useEffect(()=>{
    if(!rendered||active)return;
    const fallback=window.setTimeout(()=>{if(!exitedRef.current){exitedRef.current=true;setRendered(false);onExitedRef.current?.()}},340);
    return()=>window.clearTimeout(fallback);
  },[rendered,active]);

  if(!rendered)return null;

  function beginDrag(event:React.PointerEvent<HTMLButtonElement>){
    if(!dismissible||!sheetRef.current)return;
    dragStartRef.current=event.clientY;dragDeltaRef.current=0;
    try{event.currentTarget.setPointerCapture(event.pointerId)}catch{/* Synthetic accessibility tests do not own a native pointer. */}
  }

  function moveDrag(event:React.PointerEvent<HTMLButtonElement>){
    if(dragStartRef.current===null||!sheetRef.current)return;
    const delta=Math.max(0,event.clientY-dragStartRef.current);dragDeltaRef.current=delta;sheetRef.current.style.setProperty("--sheet-drag",`${delta}px`);
  }

  function endDrag(){
    if(dragStartRef.current===null||!sheetRef.current)return;
    const shouldClose=dragDeltaRef.current>84;dragStartRef.current=null;dragDeltaRef.current=0;sheetRef.current.style.removeProperty("--sheet-drag");if(shouldClose)closeRef.current();
  }

  return <div className={`bottom-sheet-layer ${active?"is-open":"is-closing"}`} onMouseDown={event=>{if(event.target===event.currentTarget&&dismissible)onClose()}}>
    <section ref={sheetRef} className={`bottom-sheet ${className}`} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={description?descriptionId:undefined} onTransitionEnd={event=>{if(event.target===event.currentTarget&&!active&&!exitedRef.current){exitedRef.current=true;setRendered(false);onExitedRef.current?.()}}}>
      <button className="bottom-sheet-handle" type="button" aria-label="Потянуть вниз, чтобы закрыть" onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}><span/></button>
      <header className="bottom-sheet-head"><div><h2 id={titleId}>{title}</h2>{description&&<small id={descriptionId}>{description}</small>}</div>{dismissible&&<button type="button" aria-label="Закрыть" onClick={onClose}><X size={20}/></button>}</header>
      <div className="bottom-sheet-body">{children}</div>
    </section>
  </div>;
}
