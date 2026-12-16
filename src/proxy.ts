import { NextResponse, type NextRequest } from "next/server";

export const WORKSPACE_COOKIE = "prepkit_workspace";

/**
 * No accounts: every browser gets an anonymous, private workspace identified by a random
 * httpOnly cookie. The proxy issues the cookie on the first visit (and forwards it on the
 * same request so the page can use it immediately).
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(WORKSPACE_COOKIE)) return NextResponse.next();

  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  request.cookies.set(WORKSPACE_COOKIE, token);
  const res = NextResponse.next({ request: { headers: request.headers } });
  res.cookies.set(WORKSPACE_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
  });
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico|webp)$).*)"],
};
