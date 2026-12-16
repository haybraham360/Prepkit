import { createHash, randomBytes } from "node:crypto";
import { env } from "@/lib/env";

/**
 * Google sign-in (OpenID Connect, authorization-code flow with PKCE).
 * The ID token is read from Google's token endpoint over TLS, which OpenID Connect allows
 * to be trusted without checking its signature; we still check issuer, audience, expiry
 * and that Google has verified the email.
 */
const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";

export const OAUTH_COOKIE = "prepkit_oauth";

export type GoogleIdentity = { googleId: string; email: string; name: string; image: string | null };

export const callbackUrl = (origin: string) => `${env.APP_URL ?? origin}/api/auth/google/callback`;

const b64url = (buf: Buffer) => buf.toString("base64url");

export function newOAuthState() {
  const state = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  return { state, verifier, challenge };
}

export function authorizationUrl(origin: string, state: string, challenge: string) {
  const u = new URL(AUTH_ENDPOINT);
  u.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: callbackUrl(origin),
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return u.toString();
}

/** Validate the claims in a Google ID token. Throws with a readable reason. */
export function identityFromIdToken(idToken: string, clientId: string, now = Date.now()): GoogleIdentity {
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new Error("Malformed ID token");
  let c: Record<string, unknown>;
  try {
    c = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    throw new Error("Malformed ID token");
  }
  if (c.iss !== "https://accounts.google.com" && c.iss !== "accounts.google.com") throw new Error("ID token is not from Google");
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (!aud.includes(clientId)) throw new Error("ID token is for a different app");
  if (typeof c.exp !== "number" || c.exp * 1000 < now) throw new Error("ID token has expired");
  if (typeof c.sub !== "string" || !c.sub) throw new Error("ID token has no subject");
  if (typeof c.email !== "string" || c.email_verified !== true) throw new Error("Your Google account's email isn't verified");
  return {
    googleId: c.sub,
    email: c.email.toLowerCase(),
    name: typeof c.name === "string" ? c.name.slice(0, 60) : "",
    image: typeof c.picture === "string" && c.picture.startsWith("https://") ? c.picture : null,
  };
}

export async function exchangeCode(origin: string, code: string, verifier: string): Promise<GoogleIdentity> {
  const res = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: callbackUrl(origin),
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { id_token?: string; error_description?: string; error?: string };
  if (!res.ok || !body.id_token) throw new Error(body.error_description ?? body.error ?? "Google sign-in failed");
  return identityFromIdToken(body.id_token, env.GOOGLE_CLIENT_ID!);
}
