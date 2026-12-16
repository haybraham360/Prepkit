import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { StatusPage } from "@/components/status-page";
import { LinkButton } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <header className="py-5">
        <Logo />
      </header>
      <StatusPage code="404" title="This page isn't here" body="The link may be mistyped, or the page was deleted.">
        <LinkButton href="/dashboard">Go to my workspace</LinkButton>
        <LinkButton href="/" variant="outline">
          Home page
        </LinkButton>
      </StatusPage>
    </div>
  );
}
