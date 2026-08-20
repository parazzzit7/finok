"use client";

import { PointerEvent as ReactPointerEvent, useRef } from "react";

type SwipeElement = HTMLElement;

/** iOS-style edge gesture. Navigation happens only after the gesture threshold. */
export function useEdgeSwipeBack(onBack:()=>void,enabled=true){
  const gesture=useRef<{pointerId:number;startX:number;startY:number;dragging:boolean}|null>(null);
  const onPointerDown=(event:ReactPointerEvent<SwipeElement>)=>{
    // Charts own horizontal/tap interaction. An edge gesture that starts inside a
    // chart must never translate the full detail screen.
    if(!enabled||event.clientX>24||event.button!==0||(event.target as HTMLElement).closest?.("[data-edge-swipe-ignore]"))return;
    gesture.current={pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,dragging:false};
  };
  const onPointerMove=(event:ReactPointerEvent<SwipeElement>)=>{
    const state=gesture.current;if(!state||state.pointerId!==event.pointerId)return;
    const dx=Math.max(0,event.clientX-state.startX);const dy=Math.abs(event.clientY-state.startY);
    if(!state.dragging&&dy>dx){gesture.current=null;return}
    if(dx<8)return;
    state.dragging=true;
    const node=event.currentTarget;node.classList.add("is-edge-swiping");node.style.setProperty("--edge-swipe-x",`${Math.min(dx,window.innerWidth)}px`);
  };
  const finish=(event:ReactPointerEvent<SwipeElement>)=>{
    const state=gesture.current;if(!state||state.pointerId!==event.pointerId)return;
    const dx=Math.max(0,event.clientX-state.startX);gesture.current=null;
    const node=event.currentTarget;node.classList.remove("is-edge-swiping");node.style.removeProperty("--edge-swipe-x");
    if(state.dragging&&dx>=Math.min(96,window.innerWidth*.28))onBack();
  };
  return {onPointerDown,onPointerMove,onPointerUp:finish,onPointerCancel:finish};
}
