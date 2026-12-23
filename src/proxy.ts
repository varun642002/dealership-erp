import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Optimistic redirect only. NOT the security boundary: every page/action re-checks the session via requirePerm().
export function proxy(request: NextRequest) {
  if (!request.cookies.get("erp_session")?.value) {
    const url = new URL("/login", request.url);
    const next = request.nextUrl.pathname + request.nextUrl.search;
    if (next !== "/" && next.startsWith("/")) url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|login).*)"],
};
