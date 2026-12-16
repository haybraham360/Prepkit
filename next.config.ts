import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite ships WASM + data files that must be loaded from node_modules at runtime.
  serverExternalPackages: ["@electric-sql/pglite", "unpdf", "mammoth"],
  // No framework branding: hide the dev-mode badge and the X-Powered-By header.
  devIndicators: false,
  // Database migrations are read from disk at startup, so ship them with every server route.
  outputFileTracingIncludes: { "/**": ["./drizzle/**/*"] },
  poweredByHeader: false,
  turbopack: {
    // Pin the root to this project; a stray lockfile in the home directory
    // would otherwise make Turbopack guess the wrong workspace root.
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
      },
    },
  },
  experimental: {
    serverActions: { bodySizeLimit: "20mb" },
  },
};

export default nextConfig;
