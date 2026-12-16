import { NextResponse, type NextRequest } from "next/server";

export const WORKSPACE_COOKIE = "prepkit_workspace";
const MAX_AGE = 60 * 60 * 24 * 400;

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Gives every new browser its own private workspace: a random token in an httpOnly cookie.
 * No sign-in needed. The first page that needs a user creates the guest account for it
 * (requireUser), so visitors who only see the landing page leave nothing in the database.
 */
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/") || request.cookies.has(WORKSPACE_COOKIE)) {
    return NextResponse.next();
  }
  const token = newToken();
  // Pass the cookie on to this same request, so the page already sees it.
  request.cookies.set(WORKSPACE_COOKIE, token);
  const response = NextResponse.next({ request: { headers: request.headers } });
  response.cookies.set(WORKSPACE_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|robots.txt|.*\\.(?:svg|png|jpg|ico|webp)$).*)"],
};
