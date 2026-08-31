import { NextRequest, NextResponse } from "next/server";

const LEGACY_SECTIONS:Record<string,string>={
  "/overview":"today",
  "/accounts":"money",
  "/portfolio":"portfolio",
  "/products":"products",
  "/archive":"archive",
  "/transactions":"operations",
  "/forecast":"forecast",
  "/chat":"chat",
  "/settings":"more"
};

export function middleware(request:NextRequest){
  if (request.nextUrl.pathname.startsWith("/api/")) {
    const headers = corsHeaders(request);
    if (request.method === "OPTIONS") return new NextResponse(null, { status: 204, headers });
    const response = NextResponse.next();
    headers.forEach((value, key) => response.headers.set(key, value));
    return response;
  }
  const section=LEGACY_SECTIONS[request.nextUrl.pathname];
  if(!section)return NextResponse.next();
  return NextResponse.redirect(new URL(`/#${section}`,request.url));
}

function corsHeaders(request: NextRequest) {
  const origin = request.headers.get("origin");
  const headers = new Headers();
  if (origin === "capacitor://localhost") {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-FinOK-Sync-Key, X-FinOK-Widget-Local-Date");
    headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    headers.set("Vary", "Origin");
  }
  return headers;
}

export const config={matcher:["/api/:path*","/overview","/accounts","/portfolio","/products","/archive","/transactions","/forecast","/chat","/settings"]};
