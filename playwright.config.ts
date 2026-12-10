import { defineConfig, devices } from "@playwright/test";

import { FAKE_SUPABASE_URL } from "./e2e/support/fake-supabase";

// Porta dedicada ao e2e: a 8080 é usada por outros servidores locais e o
// Playwright a reutilizava (reuseExistingServer), rodando contra o app errado.
const E2E_PORT = 4173;
const E2E_BASE_URL = `http://127.0.0.1:${E2E_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  // No CI, um worker evita timeouts por disputa de CPU. Sem retries para
  // não esconder falhas reais.
  fullyParallel: !process.env.CI,
  workers: process.env.CI ? 1 : undefined,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  // O reporter html com open "on-failure" abria o relatório e prendia o processo.
  reporter: [["list"], ["html", { open: "never" }]],
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: E2E_BASE_URL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${E2E_PORT} --strictPort`,
    url: E2E_BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      VITE_SUPABASE_URL: FAKE_SUPABASE_URL,
      VITE_SUPABASE_PUBLISHABLE_KEY: "e2e-anon-key",
    },
  },
});
