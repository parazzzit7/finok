"use client";

import { useEffect } from "react";
import {useVisualViewport} from "@/components/MobileSheet";

export function VisualViewportMetrics(){
  const metrics=useVisualViewport();
  useEffect(()=>{
    const root=document.documentElement;
    root.style.setProperty("--visual-viewport-height",`${metrics.height}px`);root.style.setProperty("--visual-viewport-width",`${metrics.width}px`);root.style.setProperty("--visual-viewport-offset-top",`${metrics.offsetTop}px`);root.style.setProperty("--visual-viewport-offset-left",`${metrics.offsetLeft}px`);root.classList.toggle("keyboard-open",metrics.keyboardOpen);
    return()=>root.classList.remove("keyboard-open");
  },[metrics]);
  return null;
}
