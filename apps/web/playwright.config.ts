import { defineConfig } from "@playwright/test";

// Expects the stack to be running: docker compose up -d, the NLP service, and `npm run dev` (or BASE_URL).
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  use: { baseURL: process.env.BASE_URL || "http://localhost:3000", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
