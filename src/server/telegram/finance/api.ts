import 'server-only';
import { ingestionConfig } from '../config';
import { requireTelegramSession, allowedSessionOrigin } from '../webSession';
import { validateCreateAccount, validateCreateCategory, validateCreateOperation, type TelegramFinanceAccount, type TelegramFinanceCategory } from './domain';

type Env = Readonly<Record<string, string | undefined>>;
type Resource = 'accounts' | 'categories' | 'operations' | 'bootstrap' | 'analytics';
type Row = Record<string, any>;
class ApiError extends Error { constructor(public code: string, public status: number) { super(code); } }
function reject(code: string, status: number): never { throw new ApiError(code, status); }
function uuid(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value)) reject('invalid_request',400);
  return value.toLowerCase();
}
function version(value: unknown): string | null {
  if (value === undefined) return null;
  if (typeof value !== 'string' || !/^[1-9]\d{0,18}$/.test(value) || BigInt(value)>BigInt('9223372036854775807')) reject('invalid_request',400);
  return value;
}
function fields(value: unknown, allowed: string[]): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !allowed.includes(key))) reject('invalid_request',400);
  return value as Row;
}
async function body(request: Request): Promise<Row> {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') reject('unsupported_media_type',415);
  const reader=request.body?.getReader(); if(!reader) reject('invalid_request',400);
  const chunks: Uint8Array[]=[];let size=0;
  while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384){await reader.cancel();reject('payload_too_large',413);}chunks.push(value);}
  try{return fields(JSON.parse(Buffer.concat(chunks).toString('utf8')),['name','type','status','currency','opening_balance','kind','icon','color','version','client_mutation_id','category_id','description','occurred_at','parts']);}
  catch(error){if(error instanceof ApiError)throw error;return reject('invalid_request',400);}
}
function day(value: string): string {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000')||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value) reject('invalid_request',400);
  return value;
}
function range(query: URLSearchParams): Row {
  const now=new Date();const start=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1));const end=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,0));
  const from=day(query.get('from')??start.toISOString().slice(0,10));const to=day(query.get('to')??end.toISOString().slice(0,10));
  if(to<from||Date.parse(to)-Date.parse(from)>=366*86400000)reject('invalid_request',400);
  return {from,to};
}
export function historyFilters(query: URLSearchParams): Row {
  for(const key of query.keys())if(!['from','to','type','account_id','category_id','cursor','page_size'].includes(key))reject('invalid_request',400);
  const raw=query.get('page_size')??'20';if(!/^\d+$/.test(raw)||Number(raw)<1||Number(raw)>100)reject('invalid_request',400);
  const filters:Row={limit:Number(raw)+1};
  if(query.has('from')||query.has('to'))Object.assign(filters,range(query));
  if(query.has('type')){if(!['expense','income','transfer'].includes(query.get('type')!))reject('invalid_request',400);filters.type=query.get('type');}
  for(const key of ['account_id','category_id'])if(query.has(key))filters[key]=uuid(query.get(key));
  if(query.has('cursor')){
    const text=query.get('cursor')!;if(text.length>512||!/^[A-Za-z0-9_-]+$/.test(text))reject('invalid_request',400);
    try{const cursor=fields(JSON.parse(Buffer.from(text,'base64url').toString('utf8')),['id','date']);filters.cursor_id=uuid(cursor.id);
      if(typeof cursor.date!=='string'||!/^\d{4}-\d{2}-\d{2}T/.test(cursor.date)||!Number.isFinite(Date.parse(cursor.date)))reject('invalid_request',400);
      filters.cursor_date=new Date(cursor.date).toISOString();
    }catch{return reject('invalid_request',400);}
  }
  return filters;
}
export function financeRepository(owner: string, env: Env, transport: typeof fetch) {
  async function rpc(name: string, data: Row): Promise<any> {
    const config=ingestionConfig(env);
    const response=await transport(`${config.databaseUrl}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:config.databaseKey,Authorization:`Bearer ${config.databaseKey}`,'Content-Type':'application/json'},body:JSON.stringify({p_user:owner,...data}),cache:'no-store',signal:AbortSignal.timeout(5000)});
    if(!response.ok){let code='';try{code=(await response.json() as {code:string}).code;}catch{}
      if(code==='P0002')reject('not_found',404);if(code==='40001'||code==='23505')reject('conflict',409);
      if(['22023','22P02','22003','23502','23503','23514','22007','22008'].includes(code))reject('validation_error',422);
      reject('internal_error',500);
    }
    return response.json();
  }
  return {
    read: (resource: string, filters: Row={})=>rpc('telegram_finance_read',{p_resource:resource,p_filters:filters}),
    mutate: (resource:string, action:string, id:string|null, expected:string|null, value:Row)=>rpc('telegram_finance_mutate',{p_resource:resource,p_action:action,p_id:id,p_version:expected,p_body:value})
  };
}
function historyPage(rows: Row[], limit:number) {
  const items=rows.slice(0,limit);const last=items[items.length-1];
  return {items,next_cursor:rows.length>limit?Buffer.from(JSON.stringify({id:last.id,date:last.occurred_at})).toString('base64url'):null};
}
function totalBalances(accounts:Row[]) {
  const groups=new Map<string,bigint>();
  for(const account of accounts){if(account.status!=='active')continue;const text=account.balance;
    if(typeof text!=='string'||!(/^-?\d+(?:\.\d{1,4})?$/.test(text)))throw new Error('Invalid balance');
    const [whole,fraction='']=text.replace('-','').split('.');const value=(BigInt(whole)*BigInt(10000)+BigInt(fraction.padEnd(4,'0')))*(text.startsWith('-')?BigInt(-1):BigInt(1));
    groups.set(account.currency,(groups.get(account.currency)??BigInt(0))+value);
  }
  return [...groups].map(([currency,value])=>{const abs=value<BigInt(0)?-value:value;return {currency,amount:`${value<BigInt(0)?'-':''}${abs/BigInt(10000)}.${String(abs%BigInt(10000)).padStart(4,'0')}`};});
}
export async function handleFinance(request:Request,resource:Resource,id?:string,env:Env=process.env,transport:typeof fetch=fetch):Promise<Response> {
  const reply=(data:object,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
  try{
    const mutation=request.method!=='GET';
    if(mutation&&!allowedSessionOrigin(request,env))reject('invalid_origin',403);
    const session=await requireTelegramSession(request,env,transport);if(!session)reject('unauthorized',401);
    const repository=financeRepository(session.telegram_user_id,env,transport);
    const query=new URL(request.url).searchParams;
    if(request.method==='GET'){
      if(id)reject('invalid_request',400);
      if(resource==='operations'){const filters=historyFilters(query);return reply({ok:true,...historyPage(await repository.read(resource,filters),filters.limit-1)});}
      if(resource==='analytics'){for(const key of query.keys())if(!['from','to'].includes(key))reject('invalid_request',400);return reply({ok:true,...await repository.read(resource,range(query))});}
      if([...query.keys()].length)reject('invalid_request',400);
      if(resource==='bootstrap'){
        const [accounts,categories,operations,analytics]=await Promise.all([repository.read('accounts'),repository.read('categories'),repository.read('operations'),repository.read('analytics')]);
        return reply({ok:true,user:{firstName:session.first_name,username:session.username},accounts:accounts.filter((a:Row)=>a.status==='active'),categories,operations:historyPage(operations,20).items,analytics:{...analytics,total_balance:totalBalances(accounts)}});
      }
      return reply({ok:true,items:await repository.read(resource)});
    }
    if(resource==='bootstrap'||resource==='analytics')reject('invalid_request',400);
    const value=await body(request);
    if(request.method==='DELETE'){
      fields(value,['version']);return reply({ok:true,item:await repository.mutate(resource,'delete',uuid(id),version(value.version),{})});
    }
    if(request.method==='POST'){
      if(id)reject('invalid_request',400);
      const mutationId=uuid(value.client_mutation_id);
      const input={...value};delete input.client_mutation_id;
      if(resource==='operations'){
        fields(value,['type','category_id','description','occurred_at','client_mutation_id','parts']);
        if(Array.isArray(value.parts))for(const part of value.parts)fields(part,['account_id','direction','amount','currency','sort_order']);
        const previous=await repository.read('operations',{mutation_id:mutationId,limit:1});
        if(previous.length)return reply({ok:true,item:previous[0]});
        const [accounts,categories]=await Promise.all([repository.read('accounts'),repository.read('categories')]);
        const context={ownerId:session.telegram_user_id,accounts:accounts.map((a:Row)=>({...a,telegram_user_id:session.telegram_user_id})) as TelegramFinanceAccount[],categories:categories.map((c:Row)=>({...c,telegram_user_id:session.telegram_user_id})) as TelegramFinanceCategory[]};
        const validated=validateCreateOperation(value,context);if(!validated.ok)reject('validation_error',422);
        return reply({ok:true,item:await repository.mutate(resource,'create',null,null,validated.value)});
      }
      const validated=resource==='accounts'?validateCreateAccount(input):validateCreateCategory(input);
      if(!validated.ok)reject('validation_error',422);
      return reply({ok:true,item:await repository.mutate(resource,'create',null,null,{...validated.value,client_mutation_id:mutationId})});
    }
    if(request.method==='PATCH'&&resource!=='operations'){
      const allowed=resource==='accounts'?['version','name','type','status','currency','opening_balance']:['version','name','kind','icon','color'];
      fields(value,allowed);const expected=version(value.version);if(!expected||Object.keys(value).length<2)reject('invalid_request',400);
      const identifier=uuid(id);const rows:Row[]=await repository.read(resource);const current=rows.find(row=>row.id===identifier);if(!current)reject('not_found',404);
      const changes={...value};delete changes.version;
      let normalized:Row;
      if(resource==='accounts'){
        const merged:Row={name:current.name,type:current.type,currency:current.currency,opening_balance:current.opening_balance,...changes};delete merged.status;
        const validated=validateCreateAccount(merged);if(!validated.ok)reject('validation_error',422);
        if(changes.status!==undefined&&!['active','archived'].includes(changes.status))reject('validation_error',422);
        normalized={...validated.value,...(changes.status!==undefined?{status:changes.status}:{})};
      }else{
        const validated=validateCreateCategory({name:current.name,kind:current.kind,icon:current.icon,color:current.color,...changes});if(!validated.ok)reject('validation_error',422);normalized=validated.value;
      }
      return reply({ok:true,item:await repository.mutate(resource,'update',identifier,expected,normalized)});
    }
    reject('invalid_request',400);
  }catch(error){return error instanceof ApiError?reply({ok:false,error:error.code},error.status):reply({ok:false,error:'internal_error'},500);}
}
