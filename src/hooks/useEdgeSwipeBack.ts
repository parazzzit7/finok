"use client";

import { PointerEvent as ReactPointerEvent, useRef } from "react";

type SwipeElement = HTMLElement;

/**
 * iOS-style edge gesture. Navigation happens only after the gesture threshold.
 *
 * The former implementation translated the complete page while a pointer was
 * down. That made any component using this hook capable of exposing an empty
 * horizontal gutter during a drag. Keep the navigation affordance, but never
 * turn the page itself into a draggable surface.
 */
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
  };
  const finish=(event:ReactPointerEvent<SwipeElement>)=>{
    const state=gesture.current;if(!state||state.pointerId!==event.pointerId)return;
    const dx=Math.max(0,event.clientX-state.startX);gesture.current=null;
    if(state.dragging&&dx>=Math.min(96,window.innerWidth*.28))onBack();
  };
  return {onPointerDown,onPointerMove,onPointerUp:finish,onPointerCancel:finish};
}
