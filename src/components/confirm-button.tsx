"use client";

import { useTransition } from "react";
import { Button } from "./ui";

export function ConfirmButton({ action, label, confirm }: { action: () => Promise<void>; label: string; confirm: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="danger"
      loading={pending}
      onClick={() => {
        if (window.confirm(confirm)) start(() => action());
      }}
    >
      {label}
    </Button>
  );
}
