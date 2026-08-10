"use client";

import { useEffect, useState } from "react";
import { PWA_VALUE_EVENT, PWA_VALUE_KEY } from "@/lib/pwaInstall";

const DISMISSED_KEY = "finok-install-guide-dismissed";
const SESSION_COUNT_KEY = "finok-session-count";
const SESSION_MARKER_KEY = "finok-session-counted";

export function IPhoneInstallGuide() {
  const [visible,setVisible]=useState(false);
  const [expanded,setExpanded]=useState(false);

  useEffect(()=>{
    const navigatorWithStandalone=navigator as Navigator&{standalone?:boolean};
    const isIOS=/iPhone|iPad|iPod/i.test(navigator.userAgent);
    const isStandalone=window.matchMedia("(display-mode: standalone)").matches||navigatorWithStandalone.standalone===true;
    if(!isIOS||isStandalone||localStorage.getItem(DISMISSED_KEY)==="1")return;
    if(!sessionStorage.getItem(SESSION_MARKER_KEY)){
      sessionStorage.setItem(SESSION_MARKER_KEY,"1");
      localStorage.setItem(SESSION_COUNT_KEY,String(Number(localStorage.getItem(SESSION_COUNT_KEY)??0)+1));
    }
    const eligible=()=>Boolean(localStorage.getItem(PWA_VALUE_KEY))||Number(localStorage.getItem(SESSION_COUNT_KEY)??0)>=2;
    const reveal=()=>{if(eligible())setVisible(true)};
    const timer=window.setTimeout(reveal,900);
    window.addEventListener(PWA_VALUE_EVENT,reveal);
    return()=>{window.clearTimeout(timer);window.removeEventListener(PWA_VALUE_EVENT,reveal)};
  },[]);

  if(!visible)return null;
  const close=()=>{localStorage.setItem(DISMISSED_KEY,"1");setVisible(false)};
  return <><aside className="iphone-install-banner"><span className="install-app-icon">💳</span><div><strong>FinOK всегда под рукой</strong><small>Быстрый запуск и последние данные офлайн</small></div><button onClick={()=>setExpanded(true)}>Установить</button><button className="install-dismiss" aria-label="Закрыть" onClick={close}>×</button></aside>{expanded&&<div className="install-guide-backdrop" onMouseDown={()=>setExpanded(false)}><section data-overlay-scroll-body className="install-guide-sheet" onMouseDown={event=>event.stopPropagation()}><i/><button className="install-guide-close" onClick={()=>setExpanded(false)}>×</button><span className="install-guide-logo">💳</span><h2>FinOK на экране iPhone</h2><ol><li>Откройте эту страницу именно в Safari.</li><li>Нажмите кнопку <b>Поделиться</b> <span className="share-symbol">↥</span> в панели Safari.</li><li>Выберите <b>«На экран Домой»</b>.</li><li>Нажмите <b>«Добавить»</b>.</li></ol><p>После установки FinOK откроется без адресной строки Safari и сможет запускаться с последними загруженными данными без интернета.</p><button className="primary" onClick={close}>Понятно</button></section></div>}</>;
}
