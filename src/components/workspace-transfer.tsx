"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Check, Copy, KeyRound, MonitorSmartphone } from "lucide-react";
import { createTransferCodeAction, redeemTransferCodeAction, type RedeemState } from "@/app/actions";
import { Button, Field, Input, Panel } from "./ui";

function useCountdown(until: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  if (!until) return null;
  const left = Math.max(0, new Date(until).getTime() - now);
  return { left, label: `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, "0")}` };
}

/** Give this workspace to another browser. */
export function ShareWorkspace() {
  const [code, setCode] = useState<{ code: string; expiresAt: string } | null>(null);
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState(false);
  const countdown = useCountdown(code?.expiresAt ?? null);
  const expired = countdown !== null && countdown.left === 0;

  const create = () =>
    start(async () => {
      setCopied(false);
      setCode(await createTransferCodeAction());
    });

  return (
    <Panel>
      <div className="flex items-center gap-2">
        <MonitorSmartphone className="size-5 text-violet" aria-hidden />
        <h2 className="text-lg font-bold">Open on another device</h2>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        Get a one-time code, then enter it in Settings on the other browser. Both browsers will share this workspace.
      </p>

      {code && !expired ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <output aria-label="Transfer code" className="rounded-2xl bg-panel-soft px-5 py-3 font-mono text-2xl font-bold tracking-[0.2em] select-all">
            {code.code}
          </output>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              await navigator.clipboard?.writeText(code.code);
              setCopied(true);
            }}
          >
            {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            {copied ? "Copied" : "Copy"}
          </Button>
          <p className="w-full text-xs text-muted" aria-live="polite">
            Works once · expires in {countdown?.label}. Anyone with this code can open your workspace, so only enter it on your own devices.
          </p>
        </div>
      ) : (
        <div className="mt-4">
          {expired && <p className="mb-2 text-sm text-coral">That code expired.</p>}
          <Button variant="soft" onClick={create} loading={pending}>
            {expired ? "Get a new code" : "Get a code"}
          </Button>
        </div>
      )}
    </Panel>
  );
}

/** Switch this browser to a workspace from another device. */
export function JoinWorkspace({ spaceCount }: { spaceCount: number }) {
  const [state, action, pending] = useActionState<RedeemState, FormData>(redeemTransferCodeAction, { error: null });
  return (
    <Panel>
      <div className="flex items-center gap-2">
        <KeyRound className="size-5 text-violet" aria-hidden />
        <h2 className="text-lg font-bold">Have a code?</h2>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-muted">Enter a code from another device to open that workspace here.</p>
      {spaceCount > 0 && (
        <p className="mt-3 rounded-2xl bg-amber-soft px-4 py-3 text-sm">
          This browser has {spaceCount} Prep Space{spaceCount === 1 ? "" : "s"}. Switching replaces this workspace here, so you&apos;ll lose access to{" "}
          {spaceCount === 1 ? "it" : "them"} unless another device already uses it. To move them instead, use “Open on another device” on this browser.
        </p>
      )}
      <form action={action} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Field label="Code" htmlFor="transfer-code">
            <Input
              id="transfer-code"
              name="code"
              placeholder="K7QM-4XPA"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={12}
              required
              className="font-mono uppercase tracking-widest"
            />
          </Field>
        </div>
        <Button type="submit" loading={pending}>
          Open workspace
        </Button>
      </form>
      {state.error && (
        <p role="alert" className="mt-3 text-sm font-medium text-coral">
          {state.error}
        </p>
      )}
    </Panel>
  );
}
