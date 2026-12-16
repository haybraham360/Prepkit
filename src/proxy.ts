import { NextResponse, type NextRequest } from "next/server";

export const WORKSPACE_COOKIE = "prepkit_workspace";

/** Pages anyone can see. Everything else needs an account. */
const PUBLIC = new Set(["/", "/login"]);

/**
 * Cheap first gate: a visitor without a session cookie is sent to sign in, remembering where
 * they were going. The cookie itself is checked against the database by the page (requireUser)
 * or the API route (requireApiUser), which return to /login or 401 when it isn't valid.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC.has(pathname) || pathname.startsWith("/api/") || request.cookies.has(WORKSPACE_COOKIE)) {
    return NextResponse.next();
  }
  const login = new URL("/login", request.url);
  login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|.*\\.(?:svg|png|jpg|ico|webp)$).*)"],
};
