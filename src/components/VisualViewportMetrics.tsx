"use client";

import { useEffect } from "react";

export function VisualViewportMetrics(){
  useEffect(()=>{
    const root=document.documentElement;
    const update=()=>{
      const viewport=window.visualViewport;
      const height=viewport?.height??window.innerHeight;
      const width=viewport?.width??window.innerWidth;
      root.style.setProperty("--visual-viewport-height",`${Math.round(height)}px`);
      root.style.setProperty("--visual-viewport-width",`${Math.round(width)}px`);
      root.style.setProperty("--visual-viewport-offset-top",`${Math.round(viewport?.offsetTop??0)}px`);
      root.style.setProperty("--visual-viewport-offset-left",`${Math.round(viewport?.offsetLeft??0)}px`);
      root.classList.toggle("keyboard-open",window.innerHeight-height>120);
    };
    update();window.visualViewport?.addEventListener("resize",update);window.visualViewport?.addEventListener("scroll",update);window.addEventListener("orientationchange",update);
    return()=>{window.visualViewport?.removeEventListener("resize",update);window.visualViewport?.removeEventListener("scroll",update);window.removeEventListener("orientationchange",update);root.classList.remove("keyboard-open")};
  },[]);
  return null;
}
