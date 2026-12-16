import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { safeNext } from "@/lib/auth/redirect";
import { devLoginEnabled, googleAuthEnabled } from "@/lib/env";
import { HeroDeck } from "@/components/hero-deck";
import { Logo } from "@/components/logo";
import { Button, Input } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  cancelled: "Sign-in was cancelled. Choose a Google account to continue.",
  expired: "That sign-in link expired. Try again.",
  failed: "Google sign-in didn't work. Try again in a moment.",
  "bad-email": "Enter a valid email address.",
  "google-not-configured": "Google sign-in isn't set up on this server yet.",
};

function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : null);
  if ((await getCurrentUser())?.email) redirect(next);
  const error = typeof sp.error === "string" ? (ERRORS[sp.error] ?? ERRORS.failed) : null;
  const google = googleAuthEnabled();
  const dev = devLoginEnabled();
  // Signing in is optional; with no way to sign in configured, just go to your private space.
  if (!google && !dev) redirect(next);

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 sm:px-6">
      <header className="flex items-center justify-between py-5">
        <Logo />
        <ThemeToggle />
      </header>
      <main className="grid flex-1 items-center gap-10 pb-16 md:grid-cols-2">
        <div className="mx-auto w-full max-w-sm">
          <h1 className="text-4xl font-bold tracking-tight">Sign in to PrepKit</h1>
          <p className="mt-3 leading-relaxed text-muted">
            Your Prep Spaces, documents and progress belong to your account, so nobody else using this computer sees them. No password needed.
          </p>

          {error && (
            <p role="alert" className="mt-6 rounded-2xl bg-coral-soft px-4 py-3 text-sm font-medium text-coral">
              {error}
            </p>
          )}

          <div className="mt-8 space-y-3">
            {google ? (
              <a
                href={`/api/auth/google?next=${encodeURIComponent(next)}`}
                className="flex h-14 w-full items-center justify-center gap-3 rounded-full bg-panel font-semibold text-ink shadow-soft ring-1 ring-line transition hover:ring-violet/50"
              >
                <GoogleG /> Continue with Google
              </a>
            ) : (
              <p className="rounded-2xl bg-panel-soft px-4 py-3 text-sm leading-relaxed text-ink-soft">
                To turn on Google sign-in, set <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> in <code>.env.local</code> and restart. See the README.
              </p>
            )}

            {dev && (
              <form action="/api/auth/dev" method="post" className="rounded-[24px] border border-dashed border-line p-4">
                <p className="text-sm font-semibold text-ink-soft">Development sign-in</p>
                <p className="mb-3 text-xs text-muted">Only available locally and in tests. Any email works; each email is its own account.</p>
                <input type="hidden" name="next" value={next} />
                <div className="flex gap-2">
                  <Input name="email" type="email" required placeholder="you@example.com" aria-label="Email" autoComplete="email" />
                  <Button type="submit" variant="outline">
                    Sign in
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
        <div className="hidden md:block">
          <HeroDeck />
        </div>
      </main>
    </div>
  );
}
