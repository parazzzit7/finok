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
  const section=LEGACY_SECTIONS[request.nextUrl.pathname];
  if(!section)return NextResponse.next();
  return NextResponse.redirect(new URL(`/#${section}`,request.url));
}

export const config={matcher:["/overview","/accounts","/portfolio","/products","/archive","/transactions","/forecast","/chat","/settings"]};
