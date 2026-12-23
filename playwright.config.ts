import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  use: { baseURL: "http://localhost:3100", channel: "msedge", viewport: { width: 360, height: 780 } },
  // Throwaway in-memory database with made-up test data. Never calls InvestorGain or Atlas. Needs `npm run build` first.
  webServer: { command: "npx tsx scripts/local.ts start --test-data --port=3100", url: "http://localhost:3100", timeout: 60_000 },
});
