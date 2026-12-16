"use client";

import { useEffect } from "react";
import { StatusPage } from "@/components/status-page";
import { Button, LinkButton } from "@/components/ui";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <StatusPage title="This page didn't load" body="Something failed on our side. Your work is saved. Try again, and if it keeps happening, reload the page.">
      <Button onClick={() => retry()}>Try again</Button>
      <LinkButton href="/dashboard" variant="outline">
        Back to my Prep Spaces
      </LinkButton>
    </StatusPage>
  );
}
