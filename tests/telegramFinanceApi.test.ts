import test from 'node:test';
import assert from 'node:assert/strict';
import { handleFinance, historyFilters } from '../src/server/telegram/finance/api';
const env={NODE_ENV:'production',TELEGRAM_MINI_APP_URL:'https://app.test',TELEGRAM_INGEST_SUPABASE_URL:'https://ingest.test',TELEGRAM_INGEST_SUPABASE_SERVICE_ROLE_KEY:'private-key'};
const session={id:'session',telegram_user_id:'42',expires_at:new Date(Date.now()+3600000).toISOString(),revoked_at:null,first_name:'Test',username:null};
function request(method='GET',body?:unknown,headers:Record<string,string>={}){return new Request('https://app.test/api/telegram/mini-app/accounts',{method,headers:{cookie:'lavi_tg_session='+'a'.repeat(43),origin:'https://app.test','content-type':'application/json',...headers},...(method!=='GET'?{body:JSON.stringify(body??{})}:{})});}
function transport(result:unknown=[],status=200){const calls:any[]=[];return {calls,fetch:(async(url:any,init:any)=>{const body=JSON.parse(init.body);calls.push({url:String(url),body});return String(url).endsWith('telegram_web_session_get')?Response.json(session):Response.json(result,{status});}) as typeof fetch};}
test('finance read uses session owner and dedicated ingestion URL',async()=>{const f=transport();const response=await handleFinance(request(),'accounts',undefined,env,f.fetch);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(f.calls[1].body.p_user,'42');assert.ok(f.calls.every(c=>new URL(c.url).origin==='https://ingest.test'));assert.equal((await response.text()).includes(env.TELEGRAM_INGEST_SUPABASE_SERVICE_ROLE_KEY),false);});
test('missing session rejected before finance storage',async()=>{const f=transport();assert.equal((await handleFinance(request('GET',undefined,{cookie:''}),'accounts',undefined,env,f.fetch)).status,401);assert.equal(f.calls.length,0);});
for(const [label,headers,body,status] of [
 ['origin',{origin:'https://evil.test'},{},403],
 ['media',{'content-type':'text/plain'},{},415],
 ['owner',{}, {telegram_user_id:'99'},400],
 ['oversized',{}, {name:'x'.repeat(17000)},413]
] as const){test(`rejects ${label}`,async()=>{const f=transport();assert.equal((await handleFinance(request('POST',body,headers),'accounts',undefined,env,f.fetch)).status,status);assert.equal(f.calls.filter(c=>!c.url.endsWith('telegram_web_session_get')).length,0);});}
for(const [code,status] of [['P0002',404],['40001',409],['23505',409],['22023',422],['XX000',500]] as const){test(`safe database error mapping ${code}`,async()=>{const f=transport({code,message:'SQL private-key postgres'},400);const r=await handleFinance(request(),'accounts',undefined,env,f.fetch);assert.equal(r.status,status);const text=await r.text();assert.equal(text.includes('SQL'),false);assert.equal(text.includes('private-key'),false);});}
test('history validates page limits, filters, cursor and UTC ranges',()=>{
 assert.equal(historyFilters(new URLSearchParams('page_size=100')).limit,101);
 for(const value of ['page_size=101','page_size=0','type=unknown','account_id=x','telegram_user_id=99','cursor=!!!','from=2026-02-30','from=2020-01-01&to=2026-01-01'])assert.throws(()=>historyFilters(new URLSearchParams(value)));
 const cursor=Buffer.from(JSON.stringify({id:'00000000-0000-0000-0000-000000000001',date:'2026-11-16T00:00:00Z'})).toString('base64url');
 assert.equal(historyFilters(new URLSearchParams({cursor})).cursor_date,'2026-11-16T00:00:00.000Z');
});
