import { expect, login, test } from "./support/fixtures";

test("abre o calendário no desktop", async ({ page }) => {
  await login(page);
  await page.goto("/calendario");
  await expect(page.getByText(/de 2026|de 2025|de 2027/i)).toBeVisible();
});
