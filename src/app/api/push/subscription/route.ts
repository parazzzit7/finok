import {createHash} from "node:crypto";
import {NextResponse} from "next/server";

export const dynamic="force-dynamic";

export async function PUT(request:Request){
  const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY,publicKey=process.env.VAPID_PUBLIC_KEY,syncKey=request.headers.get("x-finok-sync-key")?.trim();
  if(!syncKey||syncKey.length<8)return NextResponse.json({error:"Для push нужна настроенная облачная синхронизация"},{status:401});
  if(!url||!key||!publicKey)return NextResponse.json({error:"Push delivery server не настроен"},{status:503});
  try{const body=await request.json() as {subscription?:{endpoint?:string};preferences?:unknown};if(!body.subscription?.endpoint)return NextResponse.json({error:"Некорректная push subscription"},{status:400});const syncId=createHash("sha256").update(syncKey).digest("hex");const response=await fetch(`${url.replace(/\/$/,"")}/rest/v1/finok_push_subscriptions?on_conflict=sync_id,endpoint`,{method:"POST",headers:{apikey:key,Authorization:`Bearer ${key}`,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates"},body:JSON.stringify({sync_id:syncId,endpoint:body.subscription.endpoint,subscription:body.subscription,preferences:body.preferences,updated_at:Date.now()})});if(!response.ok)return NextResponse.json({error:"Не удалось сохранить push subscription. Проверьте server schema."},{status:502});return NextResponse.json({ok:true},{headers:{"Cache-Control":"no-store"}})}catch{return NextResponse.json({error:"Не удалось сохранить push subscription"},{status:500})}}
