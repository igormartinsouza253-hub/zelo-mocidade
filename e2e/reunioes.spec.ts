import { expect, login, test } from "./support/fixtures";
import { GROUP_A, MEMBER_ANA, MEMBER_BRUNO } from "./support/fake-supabase";

test("registra reunião com presença no grupo ativo", async ({ page, fake }) => {
  await login(page);
  await page.goto("/reunioes/nova");

  await page.locator("#data").fill("10012026");
  await page.locator("#tema").fill("Estudo E2E");

  await page.getByText("Ana Alfa", { exact: true }).click();
  await page.getByText("Bruno Alfa", { exact: true }).click();

  await page.locator('button[type="submit"]:visible').first().click();

  await expect(page).toHaveURL(/\/reunioes$/);
  await expect(page.getByText("Reunião registrada com sucesso!")).toBeVisible();

  const reuniao = fake.db.tables.reunioes[0];
  expect(reuniao?.tema).toBe("Estudo E2E");
  expect(reuniao?.data).toBe("2026-01-10");
  expect(reuniao?.group_id).toBe(GROUP_A);

  const presencas = fake.db.tables.presencas.filter((row) => row.reuniao_id === reuniao?.id);
  expect(presencas.map((row) => row.membro_id).sort()).toEqual([MEMBER_ANA, MEMBER_BRUNO].sort());

  await page.goto(`/reunioes/visualizar/${reuniao?.id}`);
  await expect(page.getByText("Ana Alfa").first()).toBeVisible();
  await expect(page.getByText("Bruno Alfa").first()).toBeVisible();
});
