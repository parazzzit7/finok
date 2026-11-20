import test from 'node:test';
import assert from 'node:assert/strict';
import { handleWebhook } from '../src/server/telegram/webhook';
import { textOperationFlow } from '../src/server/telegram/text/flow';
import type { IngestionStore } from '../src/server/telegram/store';
import type { TelegramConfig } from '../src/server/telegram/config';
const config: TelegramConfig = {token:'synthetic-token',secret:'synthetic-secret',username:'LaviTestBot',miniAppUrl:'https://app.test',databaseUrl:'https://ingest.test',databaseKey:'synthetic-key'};
const update = (text='Кофе 350') => ({update_id:1,message:{message_id:2,date:1795150800,chat:{id:42,type:'private'},from:{id:42,is_bot:false},text}});
function request(value: unknown, secret=config.secret) {return new Request('https://app.test/api/telegram/webhook',{method:'POST',headers:{'content-type':'application/json','x-telegram-bot-api-secret-token':secret},body:JSON.stringify(value)});}
function setup() {
 const events:string[]=[];
 const store:IngestionStore={ingest:async()=>{events.push('legacy');return null;},claim:async()=>null,finish:async()=>{},health:async()=>true};
 const flow={process:async(message:any)=>{events.push(message.text);assert.equal(message.date,1795150800);return [];}};
 return {events,run:(value:unknown,secret?:string)=>handleWebhook(request(value,secret),config,store,{sendMessage:async()=>{}},flow)};
}
test('private text reaches flow with verified identity/time',async()=>{const s=setup();assert.equal((await s.run(update())).status,200);assert.deepEqual(s.events,['Кофе 350']);});
test('wrong secret rejects before text flow/storage',async()=>{const s=setup();assert.equal((await s.run(update(),'wrong')).status,401);assert.deepEqual(s.events,[]);});
for(const kind of ['group','bot','edited','photo','callback'] as const)test(`ignore ${kind} as financial message`,async()=>{const s=setup();const u:any=update();if(kind==='group')u.message.chat.type='group';if(kind==='bot')u.message.from.is_bot=true;if(kind==='edited'){u.edited_message=u.message;delete u.message;}if(kind==='photo')u.message.photo=[];if(kind==='callback'){u.callback_query={data:'unknown',from:u.message.from,message:u.message};delete u.message;}assert.equal((await s.run(u)).status,200);assert.deepEqual(s.events,['legacy']);});
test('start continues through legacy ingestion',async()=>{const s=setup();await s.run(update('/start'));assert.deepEqual(s.events,['legacy']);});
test('flow database errors return safe retryable 503',async()=>{const s=setup();const r=await handleWebhook(request(update()),config,{ingest:async()=>null,claim:async()=>null,finish:async()=>{},health:async()=>true},{sendMessage:async()=>{}},{process:async()=>{throw new Error('SQL synthetic-token stack');}});assert.equal(r.status,503);assert.deepEqual(await r.json(),{error:'INGESTION_UNAVAILABLE'});});
test('routing commands/controls/long input avoids parser/context',async()=>{
 for(const text of ['/unknown','Подтвердить','Отменить','Изменить','x'.repeat(1001)]){
  const calls:any[]=[];
  const transport=(async(url:any,init:any)=>{const body=JSON.parse(init.body);calls.push({url:String(url),body});return Response.json(String(url).endsWith('telegram_text_gate')?'allowed':[]);}) as typeof fetch;
  const flow=textOperationFlow(config,transport,()=>{throw new Error('Parser should not be called');});
  await flow.process({updateId:1,userId:42,chatId:42,messageId:2,date:1795150800,text});
  assert.equal(calls.length,2);const action=text==='Подтвердить'?'confirm':text==='Отменить'?'cancel':text==='Изменить'?'edit':'reply';assert.equal(calls[1].body.p_action,action);
 }
});
test('duplicate gate recovers pending replies without processing again',async()=>{let calls=0;const flow=textOperationFlow(config,(async()=>{calls++;return Response.json(calls===1?'duplicate':[]);}) as typeof fetch);assert.deepEqual(await flow.process({updateId:1,userId:42,chatId:42,messageId:2,date:1795150800,text:'Кофе 350'}),[]);assert.equal(calls,2);});
test('rate gate prepares safe response without context',async()=>{const calls:any[]=[];const flow=textOperationFlow(config,(async(url:any,init:any)=>{calls.push(JSON.parse(init.body));return Response.json(String(url).endsWith('telegram_text_gate')?'limited':[]);}) as typeof fetch);await flow.process({updateId:1,userId:42,chatId:42,messageId:2,date:1795150800,text:'Кофе 350'});assert.equal(calls.length,2);assert.match(calls[1].p_reply.text,/через минуту/);});
