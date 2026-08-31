"use client";
import {finokApiUrl} from "./apiUrl";

export type PushStatus="enabled"|"permission_required"|"denied"|"unsupported"|"server_unconfigured"|"error";
type PushConfig={available:boolean;publicKey?:string};

export async function getPushStatus():Promise<PushStatus>{
  if(typeof window==="undefined"||!window.isSecureContext||!("Notification" in window)||!("serviceWorker" in navigator)||!("PushManager" in window))return"unsupported";
  if(Notification.permission==="denied")return"denied";
  const registration=await navigator.serviceWorker.getRegistration();if(await registration?.pushManager.getSubscription())return"enabled";
  return"permission_required";
}

export async function enableWebPush(syncKey:string,preferences:unknown):Promise<PushStatus>{
  const supported=await getPushStatus();if(supported==="unsupported"||supported==="denied"||supported==="enabled")return supported;
  const permission=await Notification.requestPermission();if(permission!=="granted")return"denied";
  const config:PushConfig=await fetch(finokApiUrl("/api/push/config"),{cache:"no-store"}).then(async response=>response.ok?response.json() as Promise<PushConfig>:{available:false} as PushConfig).catch(()=>({available:false}));
  if(!config.available||!config.publicKey||!syncKey.trim())return"server_unconfigured";
  try{const registration=await navigator.serviceWorker.ready;const subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64ToUint8Array(config.publicKey)});const response=await fetch(finokApiUrl("/api/push/subscription"),{method:"PUT",headers:{"Content-Type":"application/json","x-finok-sync-key":syncKey},body:JSON.stringify({subscription,preferences})});return response.ok?"enabled":"error"}catch{return"error"}
}

function base64ToUint8Array(value:string){const padded=value.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(value.length/4)*4,"=");const raw=atob(padded);return Uint8Array.from(raw,char=>char.charCodeAt(0));}
