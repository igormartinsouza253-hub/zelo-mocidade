import { test as base, expect, type Page } from "@playwright/test";

import {
  createFakeSupabase,
  FAKE_SUPABASE_URL,
  TEST_USER,
  type FakeSupabase,
} from "./fake-supabase";

export const test = base.extend<{ fake: FakeSupabase }>({
  // auto: todo teste fala com o backend falso, mesmo os que não leem o estado.
  fake: [
    async ({ page }, use) => {
      const fake = createFakeSupabase();
      await page.addInitScript((userId) => {
        // Evita prompts de instalação/tutorial bloqueando os fluxos.
        localStorage.setItem(`zelo_mobile_prompt_v1:${userId}`, "already-using-mobile");
        localStorage.setItem(`zelo_tutorial_seen:${userId}`, "1");
      }, TEST_USER.id);
      await page.route(`${FAKE_SUPABASE_URL}/**`, (route) => fake.handle(route));
      await use(fake);
    },
    { auto: true },
  ],
});

export { expect };

/** Faz login pela própria tela de autenticação e espera o app carregar. */
export async function login(page: Page) {
  await page.goto("/auth");
  await page.locator("#identifier").fill(TEST_USER.email);
  await page.locator("#password").fill(TEST_USER.password);
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", { name: "Membros", exact: true })).toBeVisible();
}
