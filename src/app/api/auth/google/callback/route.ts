import { cookies } from "next/headers";
import { signIn } from "@/lib/auth/accounts";
import { exchangeCode, OAUTH_COOKIE } from "@/lib/auth/google";
import { safeNext } from "@/lib/auth/redirect";
import { WORKSPACE_COOKIE, workspaceCookieOptions } from "@/lib/auth/session";
import { googleAuthEnabled } from "@/lib/env";

/** Google sends the browser back here after the account is chosen. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const fail = (reason: string) => Response.redirect(new URL(`/login?error=${encodeURIComponent(reason)}`, url), 303);
  if (!googleAuthEnabled()) return fail("google-not-configured");

  const store = await cookies();
  const raw = store.get(OAUTH_COOKIE)?.value;
  store.delete({ name: OAUTH_COOKIE, path: "/api/auth" });
  if (url.searchParams.get("error")) return fail("cancelled");

  let saved: { state: string; verifier: string; next: string };
  try {
    saved = JSON.parse(raw ?? "");
  } catch {
    return fail("expired");
  }
  const code = url.searchParams.get("code");
  if (!code || url.searchParams.get("state") !== saved.state) return fail("expired");

  try {
    const identity = await exchangeCode(url.origin, code, saved.verifier);
    const { token } = await signIn(identity, store.get(WORKSPACE_COOKIE)?.value ?? null);
    store.set(WORKSPACE_COOKIE, token, workspaceCookieOptions);
  } catch (err) {
    console.error("[google sign-in]", err);
    return fail("failed");
  }
  return Response.redirect(new URL(safeNext(saved.next), url), 303);
}
