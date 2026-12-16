import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { aiEnabled, env, googleAuthEnabled } from "@/lib/env";
import { clearWorkspace, loadSamples, signOut, updateName } from "@/app/actions";
import { Badge, Button, Field, Input, LinkButton, PageTitle, Panel } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";
import { ConfirmButton } from "@/components/confirm-button";
import { Avatar } from "@/components/app-nav";
import { displayName } from "@/lib/utils";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const ai = aiEnabled();
  return (
    <>
      <PageTitle title="Settings" />
      <div className="grid max-w-2xl gap-4">
        <Panel>
          <h2 className="text-lg font-bold">Your name</h2>
          <p className="mt-1 text-sm text-muted">Optional. Used to greet you and in mock interviews.</p>
          <form action={updateName} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Field label="Name" htmlFor="name">
                <Input id="name" name="name" defaultValue={user.name} placeholder="e.g. Tommy" maxLength={60} />
              </Field>
            </div>
            <Button type="submit">Save name</Button>
          </form>
        </Panel>

        <Panel>
          <h2 className="text-lg font-bold">Appearance</h2>
          <div className="mt-3">
            <ThemeToggle withLabel className="bg-panel-soft" />
          </div>
        </Panel>

        <Panel>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">AI engine</h2>
            {ai ? <Badge tone="mint">Claude connected</Badge> : <Badge tone="amber">Offline mode</Badge>}
          </div>
          {ai ? (
            <p className="mt-2 text-sm text-muted">
              Bulk generation uses <code>{env.AI_MODEL_FAST}</code>; interviews and grading use <code>{env.AI_MODEL_SMART}</code>.
            </p>
          ) : (
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Kits are built by the offline engine, which only reuses sentences from your material. For AI-written breakdowns, smarter grading,
              realistic interviews and kits built from a goal alone, set <code>ANTHROPIC_API_KEY</code> in <code>.env.local</code> and restart.
            </p>
          )}
        </Panel>

        <Panel>
          <h2 className="text-lg font-bold">Your space</h2>
          <div className="mt-3 flex items-center gap-3">
            <Avatar name={displayName(user)} image={user.image} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{displayName(user)}</p>
              <p className="truncate text-sm text-muted">{user.email ? `Signed in as ${user.email}` : "Private to this browser"}</p>
            </div>
            {user.email ? (
              <form action={signOut}>
                <Button variant="outline" size="sm">
                  Sign out
                </Button>
              </form>
            ) : (
              googleAuthEnabled() && (
                <LinkButton href="/login?next=/settings" variant="outline" size="sm">
                  Sign in with Google
                </LinkButton>
              )
            )}
          </div>
          <p className="mt-4 text-sm leading-relaxed text-muted">
            {user.email
              ? "Your Prep Spaces and documents are private to this account. Sign in with the same Google account on any device to pick up where you left off."
              : "Your Prep Spaces and documents are private: only this browser can open them, and nobody else sees them. They stay here as long as you keep using this browser and don't clear its cookies or site data."}
            {!user.email && googleAuthEnabled() && " To open them on another device too, sign in with Google and they move into your account."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <form action={loadSamples}>
              <Button variant="soft">Add sample spaces</Button>
            </form>
            <ConfirmButton action={clearWorkspace} label="Delete all my data" confirm="Delete every Prep Space, card and session in your account? This can't be undone." />
          </div>
        </Panel>
      </div>
    </>
  );
}
