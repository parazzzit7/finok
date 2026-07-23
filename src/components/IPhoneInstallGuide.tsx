"use client";

import { useEffect, useState } from "react";

const DISMISSED_KEY = "finok-install-guide-dismissed";

export function IPhoneInstallGuide() {
  const [visible,setVisible]=useState(false);
  const [expanded,setExpanded]=useState(false);

  useEffect(()=>{
    const navigatorWithStandalone=navigator as Navigator&{standalone?:boolean};
    const isIOS=/iPhone|iPad|iPod/i.test(navigator.userAgent);
    const isStandalone=window.matchMedia("(display-mode: standalone)").matches||navigatorWithStandalone.standalone===true;
    if(isIOS&&!isStandalone&&localStorage.getItem(DISMISSED_KEY)!=="1")setVisible(true);
  },[]);

  if(!visible)return null;
  const close=()=>{localStorage.setItem(DISMISSED_KEY,"1");setVisible(false)};
  return <><aside className="iphone-install-banner"><span className="install-app-icon">💳</span><div><strong>Установить FinOK</strong><small>Открывайте как отдельное приложение</small></div><button onClick={()=>setExpanded(true)}>Как установить</button><button className="install-dismiss" aria-label="Закрыть" onClick={close}>×</button></aside>{expanded&&<div className="install-guide-backdrop" onMouseDown={()=>setExpanded(false)}><section className="install-guide-sheet" onMouseDown={event=>event.stopPropagation()}><i/><button className="install-guide-close" onClick={()=>setExpanded(false)}>×</button><span className="install-guide-logo">💳</span><h2>FinOK на экране iPhone</h2><ol><li>Откройте эту страницу именно в Safari.</li><li>Нажмите кнопку <b>Поделиться</b> <span className="share-symbol">↥</span> в панели Safari.</li><li>Выберите <b>«На экран Домой»</b>.</li><li>Нажмите <b>«Добавить»</b>.</li></ol><p>После установки FinOK откроется без адресной строки Safari и сможет запускаться с последними загруженными данными без интернета.</p><button className="primary" onClick={close}>Понятно</button></section></div>}</>;
}
