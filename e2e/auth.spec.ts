import { expect, login, test } from "./support/fixtures";
import { TEST_USER } from "./support/fake-supabase";

test("visitante é enviado ao login e entra no grupo ativo", async ({ page, fake }) => {
  await page.goto("/membros");
  await expect(page).toHaveURL(/\/auth$/);

  await login(page);

  expect(fake.db.activeGroupId).toBe("11111111-1111-4111-8111-111111111111");
});

test("senha incorreta mantém o usuário na tela de login", async ({ page }) => {
  await page.goto("/auth");
  await page.locator("#identifier").fill(TEST_USER.email);
  await page.locator("#password").fill("senha-errada");
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.getByText(/Email, nome de usuário ou senha incorretos/)).toBeVisible();
  await expect(page).toHaveURL(/\/auth$/);
});
