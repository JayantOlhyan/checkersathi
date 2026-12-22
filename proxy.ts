import { NextResponse, type NextRequest } from "next/server";
/** Lets the server send people back to the page they asked for after signing in. */
export function proxy(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-path", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.next({ request: { headers } });
}
export const config = { matcher: ["/app/:path*", "/admin/:path*"] };
