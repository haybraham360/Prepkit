"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./ui";

export function GenerateButton({ spaceId, label = "Regenerate kit", variant = "primary" }: { spaceId: string; label?: string; variant?: "primary" | "outline" | "soft" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="inline-flex flex-col items-center gap-1">
      <Button
        variant={variant}
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const res = await fetch(`/api/prep/${spaceId}/generate`, { method: "POST" });
          if (!res.ok) {
            const b = await res.json().catch(() => ({}));
            setError(b.error ?? "Couldn't start generation.");
            setBusy(false);
            return;
          }
          router.push(`/prep/${spaceId}`);
          router.refresh();
          setBusy(false);
        }}
      >
        {label}
      </Button>
      {error && <span className="text-sm text-coral">{error}</span>}
    </div>
  );
}
