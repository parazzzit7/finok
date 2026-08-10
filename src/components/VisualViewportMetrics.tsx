"use client";

import { useEffect, useLayoutEffect } from "react";
import {useVisualViewport} from "@/components/MobileSheet";

export function VisualViewportMetrics(){
  const metrics=useVisualViewport();
  useLayoutEffect(()=>{
    const root=document.documentElement;
    root.style.setProperty("--visual-viewport-height",`${metrics.height}px`);root.style.setProperty("--visual-viewport-width",`${metrics.width}px`);root.style.setProperty("--visual-viewport-offset-top",`${metrics.offsetTop}px`);root.style.setProperty("--visual-viewport-offset-left",`${metrics.offsetLeft}px`);root.classList.toggle("keyboard-open",metrics.keyboardOpen);
  },[metrics]);
  useEffect(()=>()=>{const root=document.documentElement;root.classList.remove("keyboard-open");root.style.removeProperty("--visual-viewport-height");root.style.removeProperty("--visual-viewport-width");root.style.removeProperty("--visual-viewport-offset-top");root.style.removeProperty("--visual-viewport-offset-left")},[]);
  return null;
}
