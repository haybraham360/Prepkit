import { StatusPage } from "@/components/status-page";
import { LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <StatusPage
      code="404"
      title="Nothing here"
      body="This Prep Space, quiz or session doesn't exist in this workspace. It may have been deleted, or it belongs to another browser."
    >
      <LinkButton href="/dashboard">Back to my Prep Spaces</LinkButton>
    </StatusPage>
  );
}
