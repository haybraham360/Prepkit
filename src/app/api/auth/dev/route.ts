import { cookies } from "next/headers";
import { z } from "zod";
import { devIdentity, signIn } from "@/lib/auth/accounts";
import { safeNext } from "@/lib/auth/redirect";
import { WORKSPACE_COOKIE, workspaceCookieOptions } from "@/lib/auth/session";
import { devLoginEnabled } from "@/lib/env";

/** Email-only sign-in for local development and automated tests. Disabled in production. */
export async function POST(req: Request) {
  if (!devLoginEnabled()) return new Response("Not found", { status: 404 });
  const form = await req.formData();
  const email = z.string().trim().email().safeParse(form.get("email"));
  const url = new URL(req.url);
  if (!email.success) return Response.redirect(new URL("/login?error=bad-email", url), 303);
  const store = await cookies();
  const { token } = await signIn(devIdentity(email.data), store.get(WORKSPACE_COOKIE)?.value ?? null);
  store.set(WORKSPACE_COOKIE, token, workspaceCookieOptions);
  return Response.redirect(new URL(safeNext(String(form.get("next") ?? "")), url), 303);
}
