"use client";

import {FormEventHandler, HTMLAttributes, ReactNode, RefObject, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore} from "react";
import {createPortal} from "react-dom";
import {X} from "lucide-react";

let lockCount=0;
let lockedScrollY=0;
let savedBodyStyle:Partial<CSSStyleDeclaration>|null=null;

export function ModalScrollLock(){
  useLayoutEffect(()=>{
    const body=document.body;const overlaySelector='[data-scroll-lock-overlay]';
    const lock=()=>{if(lockCount++!==0)return;lockedScrollY=window.scrollY;savedBodyStyle={position:body.style.position,top:body.style.top,left:body.style.left,right:body.style.right,width:body.style.width,overflow:body.style.overflow,paddingRight:body.style.paddingRight,overscrollBehavior:body.style.overscrollBehavior};const scrollbar=Math.max(0,window.innerWidth-document.documentElement.clientWidth);Object.assign(body.style,{position:"fixed",top:`-${lockedScrollY}px`,left:"0",right:"0",width:"100%",overflow:"hidden",overscrollBehavior:"none",paddingRight:scrollbar?`${scrollbar}px`:body.style.paddingRight});body.dataset.scrollLocked="true"};
    const unlock=()=>{if(lockCount===0||--lockCount!==0)return;Object.assign(body.style,savedBodyStyle??{});savedBodyStyle=null;delete body.dataset.scrollLocked;window.scrollTo({top:lockedScrollY,left:0,behavior:"instant"})};
    let observedCount=0;const sync=()=>{const next=document.querySelectorAll(overlaySelector).length;while(observedCount<next){lock();observedCount++}while(observedCount>next){unlock();observedCount--}};
    sync();const observer=new MutationObserver(sync);observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class","data-scroll-lock-overlay"]});
    return()=>{observer.disconnect();while(observedCount>0){unlock();observedCount--}};
  },[]);
  return null;
}

type ViewportMetrics={height:number;width:number;offsetTop:number;offsetLeft:number;keyboardOpen:boolean};
const serverViewport:ViewportMetrics={height:0,width:0,offsetTop:0,offsetLeft:0,keyboardOpen:false};
let viewportSnapshot=serverViewport;
let viewportFrame=0;
let stopViewportListeners:(()=>void)|null=null;
const viewportSubscribers=new Set<()=>void>();

function readViewport():ViewportMetrics{
  const viewport=window.visualViewport;
  const height=Math.round(viewport?.height??window.innerHeight);
  const width=Math.round(viewport?.width??window.innerWidth);
  const offsetTop=Math.round(viewport?.offsetTop??0);
  const offsetLeft=Math.round(viewport?.offsetLeft??0);
  return {height,width,offsetTop,offsetLeft,keyboardOpen:window.innerHeight-height>120};
}

function publishViewport(){
  cancelAnimationFrame(viewportFrame);
  viewportFrame=requestAnimationFrame(()=>{
    const next=readViewport(),current=viewportSnapshot;
    if(next.height===current.height&&next.width===current.width&&next.offsetTop===current.offsetTop&&next.offsetLeft===current.offsetLeft&&next.keyboardOpen===current.keyboardOpen)return;
    viewportSnapshot=next;viewportSubscribers.forEach(listener=>listener());
  });
}

function subscribeViewport(listener:()=>void){
  viewportSubscribers.add(listener);
  if(!stopViewportListeners){
    const viewport=window.visualViewport;
    viewportSnapshot=readViewport();
    viewport?.addEventListener("resize",publishViewport);viewport?.addEventListener("scroll",publishViewport);window.addEventListener("resize",publishViewport);window.addEventListener("orientationchange",publishViewport);
    stopViewportListeners=()=>{cancelAnimationFrame(viewportFrame);viewport?.removeEventListener("resize",publishViewport);viewport?.removeEventListener("scroll",publishViewport);window.removeEventListener("resize",publishViewport);window.removeEventListener("orientationchange",publishViewport)};
  }
  return()=>{viewportSubscribers.delete(listener);if(viewportSubscribers.size===0){stopViewportListeners?.();stopViewportListeners=null}};
}

export function useVisualViewport(){return useSyncExternalStore(subscribeViewport,()=>viewportSnapshot,()=>serverViewport)}

export function useScrollIntoView(containerRef:RefObject<HTMLElement|null>){
  return useCallback((target:HTMLElement|null=document.activeElement as HTMLElement|null)=>{
    const container=containerRef.current;if(!target||!container?.contains(target))return;
    requestAnimationFrame(()=>{
      const body=containerRef.current;if(!body||!body.contains(target))return;
      const bodyRect=body.getBoundingClientRect(),targetRect=target.getBoundingClientRect(),gap=12;
      if(targetRect.top<bodyRect.top+gap)body.scrollTop+=targetRect.top-bodyRect.top-gap;
      else if(targetRect.bottom>bodyRect.bottom-gap)body.scrollTop+=targetRect.bottom-bodyRect.bottom+gap;
    });
  },[containerRef]);
}

type SheetProps={open:boolean;title:string;description?:string;children:ReactNode;footer?:ReactNode;headerAction?:ReactNode;onClose:()=>void;onExited?:()=>void;dismissible?:boolean;draggable?:boolean;className?:string;formId?:string;onSubmit?:FormEventHandler<HTMLFormElement>;closeLabel?:string;initialFocus?:"first"|"sheet";surfaceProps?:Omit<HTMLAttributes<HTMLElement>,"className">};

export function MobileSheet({open,title,description,children,footer,headerAction,onClose,onExited,dismissible=true,draggable=true,className="",formId,onSubmit,closeLabel="Закрыть форму",initialFocus="first",surfaceProps}:SheetProps){
  const [rendered,setRendered]=useState(open),[active,setActive]=useState(false);const layerRef=useRef<HTMLDivElement>(null),sheetRef=useRef<HTMLElement>(null),bodyRef=useRef<HTMLDivElement>(null);const openerRef=useRef<HTMLElement|null>(typeof document==="undefined"?null:document.activeElement as HTMLElement|null);const closeRef=useRef(onClose),exitedRef=useRef(false),drag=useRef<{pointerId:number;startX:number;startY:number;lastY:number;lastTime:number;delta:number;direction:"pending"|"vertical"|"horizontal"}|null>(null),dragFrame=useRef(0);const titleId=useId(),descriptionId=useId();const viewport=useVisualViewport();const reveal=useScrollIntoView(bodyRef);closeRef.current=onClose;
  useLayoutEffect(()=>{if(open&&!rendered)openerRef.current=document.activeElement as HTMLElement|null},[open,rendered]);
  useEffect(()=>{if(open){exitedRef.current=false;setRendered(true);requestAnimationFrame(()=>setActive(true))}else setActive(false)},[open]);
  useEffect(()=>{if(!rendered)return;const layer=layerRef.current;const roots=[...(layer?.parentElement?.children??[]),...document.querySelectorAll<HTMLElement>(".app-shell, .content, .sidebar")];const siblings=[...new Set(roots)].filter((element):element is HTMLElement=>element instanceof HTMLElement&&element!==layer&&!layer?.contains(element)).map(element=>({element,hidden:element.getAttribute("aria-hidden"),inert:element.hasAttribute("inert")}));siblings.forEach(({element})=>{element.setAttribute("inert","");element.setAttribute("aria-hidden","true")});const timer=window.setTimeout(()=>{const target=initialFocus==="sheet"?sheetRef.current:(bodyRef.current?.querySelector<HTMLElement>("[autofocus],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled])")??sheetRef.current);target?.focus()},30);const key=(event:KeyboardEvent)=>{if(event.key==="Escape"&&dismissible)return closeRef.current();if(event.key!=="Tab"||!sheetRef.current)return;const nodes=[...sheetRef.current.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')];if(!nodes.length)return;const first=nodes[0],last=nodes.at(-1)!;if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}};document.addEventListener("keydown",key);return()=>{clearTimeout(timer);document.removeEventListener("keydown",key);siblings.forEach(({element,hidden,inert})=>{hidden===null?element.removeAttribute("aria-hidden"):element.setAttribute("aria-hidden",hidden);if(!inert)element.removeAttribute("inert")});openerRef.current?.focus()}},[rendered,dismissible,initialFocus]);
  useEffect(()=>{if(!rendered||!viewport.keyboardOpen)return;reveal()},[viewport.height,viewport.offsetTop,viewport.keyboardOpen,rendered,reveal]);
  useEffect(()=>{const body=bodyRef.current;if(!rendered||!body)return;const focus=()=>reveal();body.addEventListener("focusin",focus);return()=>body.removeEventListener("focusin",focus)},[rendered,reveal]);
  useEffect(()=>{const sheet=sheetRef.current,body=bodyRef.current;if(!rendered||!sheet||!body)return;const toggle=(event:Event)=>{const details=event.target;if(!(details instanceof HTMLDetailsElement)||!details.open||!body.contains(details))return;const summary=details.querySelector<HTMLElement>("summary");if(summary)reveal(summary)};sheet.addEventListener("toggle",toggle,true);return()=>sheet.removeEventListener("toggle",toggle,true)},[rendered,reveal]);
  useEffect(()=>{if(!rendered||active)return;const timer=setTimeout(()=>{if(!exitedRef.current){exitedRef.current=true;setRendered(false);onExited?.()}},260);return()=>clearTimeout(timer)},[rendered,active,onExited]);
  useEffect(()=>{const layer=layerRef.current;if(!rendered||!layer)return;const blockBackdropScroll=(event:TouchEvent)=>{if(event.target===layer&&event.cancelable)event.preventDefault()};layer.addEventListener("touchmove",blockBackdropScroll,{passive:false});return()=>layer.removeEventListener("touchmove",blockBackdropScroll)},[rendered]);
  if(!rendered)return null;
  const applyDrag=(delta:number)=>{cancelAnimationFrame(dragFrame.current);dragFrame.current=requestAnimationFrame(()=>{const sheet=sheetRef.current;if(!sheet)return;sheet.style.setProperty("--sheet-drag",`${delta}px`);sheet.dataset.sheetDragging="true"})};
  const settleDrag=()=>{cancelAnimationFrame(dragFrame.current);const sheet=sheetRef.current;if(!sheet)return;delete sheet.dataset.sheetDragging;sheet.dataset.sheetSnapping="true";sheet.style.removeProperty("--sheet-drag")};
  const dragHandlers={
    onPointerDown:(event:React.PointerEvent<HTMLButtonElement>)=>{if(!dismissible||event.button!==0)return;event.currentTarget.setPointerCapture?.(event.pointerId);drag.current={pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,lastY:event.clientY,lastTime:event.timeStamp,delta:0,direction:"pending"}},
    onPointerMove:(event:React.PointerEvent<HTMLButtonElement>)=>{const gesture=drag.current;if(!gesture||gesture.pointerId!==event.pointerId)return;const dx=event.clientX-gesture.startX,dy=event.clientY-gesture.startY;if(gesture.direction==="pending"&&Math.hypot(dx,dy)>5)gesture.direction=Math.abs(dy)>=Math.abs(dx)?"vertical":"horizontal";if(gesture.direction!=="vertical")return;const raw=dy;const bounded=raw<0?Math.max(-12,raw*.14):Math.min(raw,Math.max(140,sheetRef.current?.clientHeight??0));gesture.delta=bounded;gesture.lastY=event.clientY;gesture.lastTime=event.timeStamp;applyDrag(bounded)},
    onPointerUp:(event:React.PointerEvent<HTMLButtonElement>)=>{const gesture=drag.current;if(!gesture||gesture.pointerId!==event.pointerId)return;drag.current=null;event.currentTarget.releasePointerCapture?.(event.pointerId);const releaseX=event.clientX-gesture.startX,releaseY=event.clientY-gesture.startY,isVertical=gesture.direction==="vertical"||(gesture.direction==="pending"&&Math.abs(releaseY)>Math.abs(releaseX));const distance=Math.max(gesture.delta,releaseY);const elapsed=event.timeStamp-gesture.lastTime,velocity=elapsed>=16?Math.max(0,(event.clientY-gesture.lastY)/elapsed):0;const shouldClose=isVertical&&distance>0&&(distance>=84||velocity>=.75);settleDrag();if(shouldClose)onClose()},
    onPointerCancel:(event:React.PointerEvent<HTMLButtonElement>)=>{if(drag.current?.pointerId!==event.pointerId)return;drag.current=null;event.currentTarget.releasePointerCapture?.(event.pointerId);settleDrag()}
  };
  // Content never receives a surface drag handler. Only the handle can move a
  // sheet; this keeps a long detail view from becoming a drag-to-close surface.
  const {onPointerDown:_surfacePointerDown,onPointerMove:_surfacePointerMove,onPointerUp:_surfacePointerUp,onPointerCancel:_surfacePointerCancel,...safeSurfaceProps}=surfaceProps??{};
  const content=<><SheetHeader title={title} description={description} titleId={titleId} descriptionId={descriptionId} dismissible={dismissible} onClose={onClose} closeLabel={closeLabel} headerAction={headerAction} dragHandlers={draggable?dragHandlers:undefined}/><SheetBody ref={bodyRef}>{children}</SheetBody>{footer&&<SheetFooter>{footer}</SheetFooter>}</>;
  const layer=<div ref={layerRef} data-scroll-lock-overlay className={`mobile-sheet-layer bottom-sheet-layer ${active?"is-open":"is-closing"}`} onPointerDown={event=>{if(event.target===event.currentTarget&&dismissible)onClose()}}><section {...safeSurfaceProps} ref={sheetRef} tabIndex={-1} className={`mobile-sheet bottom-sheet ${className}`} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={description?descriptionId:undefined} onTransitionEnd={()=>{if(!active&&!exitedRef.current){exitedRef.current=true;setRendered(false);onExited?.()}}}>{onSubmit?<form id={formId} className="mobile-sheet-layout" onSubmit={onSubmit}>{content}</form>:<div className="mobile-sheet-layout">{content}</div>}</section></div>;
  return typeof document==="undefined"?null:createPortal(layer,document.body);
}

export function SheetHeader({title,description,titleId,descriptionId,dismissible=true,onClose,closeLabel="Закрыть",headerAction,dragHandlers}:{title:string;description?:string;titleId?:string;descriptionId?:string;dismissible?:boolean;onClose:()=>void;closeLabel?:string;headerAction?:ReactNode;dragHandlers?:React.HTMLAttributes<HTMLButtonElement>}){return <header className={`sheet-header bottom-sheet-head ${dragHandlers?"has-sheet-handle":""}`}>{dragHandlers&&<button type="button" className="sheet-handle bottom-sheet-handle" aria-label="Потянуть вниз, чтобы закрыть" {...dragHandlers}><span/></button>}<div><h2 id={titleId}>{title}</h2>{description&&<small id={descriptionId}>{description}</small>}</div>{headerAction&&<div className="sheet-header-actions">{headerAction}</div>}{dismissible&&<button type="button" aria-label={closeLabel} onClick={onClose}><X size={20}/></button>}</header>}
export const SheetBody=({children,...props}:HTMLAttributes<HTMLDivElement>&{ref?:React.Ref<HTMLDivElement>})=><div data-overlay-scroll-body className="sheet-body bottom-sheet-body" {...props}>{children}</div>;
export function SheetFooter({children}:{children:ReactNode}){return <footer className="sheet-footer bottom-sheet-footer">{children}</footer>}
export function ScrollableChipRow({children,className="",...props}:HTMLAttributes<HTMLDivElement>){return <div className={`scrollable-chip-row ${className}`} {...props}>{children}</div>}
export function MobileFormSection({title,description,action,children,className=""}:{title?:string;description?:string;action?:ReactNode;children:ReactNode;className?:string}){return <section className={`mobile-form-section ${className}`}>{(title||description||action)&&<header className="mobile-form-section-head"><div>{title&&<h3>{title}</h3>}{description&&<small>{description}</small>}</div>{action}</header>}<div className="mobile-form-section-body">{children}</div></section>}
