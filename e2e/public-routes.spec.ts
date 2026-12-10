import { expect, test } from "@playwright/test";

test("authentication route loads the login form", async ({ page }) => {
  await page.goto("/auth");

  await expect(page.getByText("Bem-vindo")).toBeVisible();
  await expect(page.locator("#identifier")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Erro inesperado");
});
