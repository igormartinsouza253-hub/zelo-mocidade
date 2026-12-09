import { expect, login, test } from "./support/fixtures";
import { GROUP_B } from "./support/fake-supabase";

test("troca de grupo isola membros e resultados da busca", async ({ page, fake }) => {
  await login(page);

  await page.goto("/membros");
  await expect(page.getByText("Ana Alfa", { exact: true })).toBeVisible();
  await expect(page.getByText("Bia Beta", { exact: true })).toHaveCount(0);

  await page.goto("/busca?q=Ana");
  await expect(page.getByText("Ana Alfa", { exact: true })).toBeVisible();
  await expect(page.getByText("Bia Beta", { exact: true })).toHaveCount(0);

  await page.goto("/grupo/info");
  await page.getByRole("button", { name: /Grupo Beta/ }).click();
  await expect(page.getByText("Grupo alternado com sucesso.")).toBeVisible();
  expect(fake.db.activeGroupId).toBe(GROUP_B);

  await page.goto("/membros");
  await expect(page.getByText("Bia Beta", { exact: true })).toBeVisible();
  await expect(page.getByText("Ana Alfa", { exact: true })).toHaveCount(0);

  await page.goto("/busca?q=Ana");
  await expect(page.getByText("Nenhum membro encontrado.")).toBeVisible();
  await expect(page.getByText("Ana Alfa", { exact: true })).toHaveCount(0);
});
