import { NextResponse, type NextRequest } from "next/server";

/** Identifica o site perante a API. O segredo vai só no pedido repassado, nunca ao navegador. */
export function middleware(request: NextRequest): NextResponse {
  const secret = process.env["PROXY_SECRET"];
  if (!secret) return NextResponse.next();
  const headers = new Headers(request.headers);
  headers.set("x-proxy-secret", secret);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: "/v1/:path*" };
