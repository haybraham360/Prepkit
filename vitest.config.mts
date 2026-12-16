import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    // DB-backed tests spin up their own PGlite in a temp dir; give them room.
    testTimeout: 30_000,
  },
});
