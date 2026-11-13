import {NextResponse} from "next/server";

export const dynamic="force-dynamic";

export async function GET(){const publicKey=process.env.VAPID_PUBLIC_KEY;return NextResponse.json({available:Boolean(publicKey&&process.env.SUPABASE_URL&&process.env.SUPABASE_SERVICE_ROLE_KEY),publicKey:publicKey??undefined},{headers:{"Cache-Control":"no-store"}})}
