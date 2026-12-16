import { cookies } from "next/headers";
import { authorizationUrl, newOAuthState, OAUTH_COOKIE } from "@/lib/auth/google";
import { safeNext } from "@/lib/auth/redirect";
import { googleAuthEnabled } from "@/lib/env";

/** Start Google sign-in. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!googleAuthEnabled()) return Response.redirect(new URL("/login?error=google-not-configured", url), 303);
  const { state, verifier, challenge } = newOAuthState();
  const store = await cookies();
  store.set(OAUTH_COOKIE, JSON.stringify({ state, verifier, next: safeNext(url.searchParams.get("next")) }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth",
    maxAge: 600,
  });
  return Response.redirect(authorizationUrl(url.origin, state, challenge), 303);
}
