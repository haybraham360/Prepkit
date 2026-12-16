import { aiEnabled } from "@/lib/env";
import { claudeGenerator } from "./claude";
import { offlineGenerator } from "@/lib/offline/engine";
import type { Generator } from "./types";

/** Claude when ANTHROPIC_API_KEY is set; otherwise the offline heuristic engine. */
export function getGenerator(): Generator {
  return aiEnabled() ? claudeGenerator : offlineGenerator;
}

export type { Generator } from "./types";
