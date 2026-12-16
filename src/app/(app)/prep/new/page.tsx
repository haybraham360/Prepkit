import type { Metadata } from "next";
import { aiEnabled } from "@/lib/env";
import { NewPrepWizard } from "./wizard";

export const metadata: Metadata = { title: "New Prep Space" };

export default function NewPrepPage() {
  return <NewPrepWizard aiEnabled={aiEnabled()} />;
}
