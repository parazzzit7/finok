import { NextResponse } from "next/server";
import { QuoteRequestAsset } from "@/lib/quotes";
import { cachedQuote, clearQuoteCache } from "@/server/quotes/providers";

export const dynamic="force-dynamic";
export async function POST(request:Request){try{const body=await request.json() as {assets?:QuoteRequestAsset[];force?:boolean};if(!Array.isArray(body.assets)||body.assets.length>50)return NextResponse.json({error:"Передайте массив не более чем из 50 активов."},{status:400});const assets=body.assets.filter(item=>item&&typeof item.id==="string");const results=await Promise.all(assets.map(asset=>cachedQuote(asset,fetch,Boolean(body.force))));return NextResponse.json({results});}catch{return NextResponse.json({error:"Не удалось обработать запрос котировок."},{status:400});}}
export async function DELETE(){return NextResponse.json({cleared:clearQuoteCache()})}
