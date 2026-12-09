import { sites } from "@openai/sites-vite-plugin";
import vinext from "vinext";
import { defineConfig } from "vite";
import hostingConfig from "./.openai/hosting.json";

const SITE_CREATOR_PLACEHOLDER_DATABASE_ID =
  "00000000-0000-4000-8000-000000000000";

const { d1, r2 } = hostingConfig;

// Cloudflare Workers deployment (workers.dev / rnz.dev). Opt in with
// DEPLOY_TARGET=workers so the chatgpt.site hosting build keeps its placeholder.
const WORKERS_D1 = {
  database_name: "pure-exploration-db",
  database_id: "94047951-5230-4196-bfaa-21296922734a",
};
const deployToWorkers = process.env.DEPLOY_TARGET === "workers";
// Public (non-secret) settings for the workers deployment. Stripe Payment Links are public URLs.
const WORKERS_VARS: Record<string, string> = {
  PURE_EXPLORATION_SUPPORT_LINK: "https://buy.stripe.com/4gM8wP6YS1ae4brfEG8EM0c",
  PURE_EXPLORATION_SUPPORT_CURRENCY: "usd",
};
const WORKERS_ROUTES = [
  { pattern: "arnz.dev", custom_domain: true },
  { pattern: "www.arnz.dev", custom_domain: true },
];

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";

const localBindingConfig = {
  main: "./worker/index.ts",
  ...(deployToWorkers
    ? { routes: WORKERS_ROUTES, vars: WORKERS_VARS, workers_dev: true }
    : {}),
  compatibility_flags: ["nodejs_compat"],
  d1_databases: d1
    ? [
        {
          binding: d1,
          ...(deployToWorkers
            ? WORKERS_D1
            : {
                database_name: "site-creator-d1",
                database_id: SITE_CREATOR_PLACEHOLDER_DATABASE_ID,
              }),
          migrations_dir: "../../drizzle",
        },
      ]
    : [],
  r2_buckets: r2
    ? [
        {
          binding: r2,
          bucket_name: "site-creator-r2",
        },
      ]
    : [],
};

export default defineConfig(async () => {
  // Keep Wrangler and Miniflare state project-local. These are non-secret tool
  // settings; application environment belongs in ignored `.env*` files.
  process.env.WRANGLER_WRITE_LOGS ??= "false";
  process.env.WRANGLER_LOG_PATH ??= ".wrangler/logs";
  process.env.MINIFLARE_REGISTRY_PATH ??= ".wrangler/registry";

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import("@cloudflare/vite-plugin");

  return {
    server: isCodexSeatbeltSandbox
      ? { watch: { useFsEvents: false, usePolling: true } }
      : undefined,
    plugins: [
      vinext(),
      sites(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        config: localBindingConfig,
      }),
    ],
  };
});
