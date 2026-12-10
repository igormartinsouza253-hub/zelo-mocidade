import { expect, login, test } from "./support/fixtures";
import { GROUP_A } from "./support/fake-supabase";

test("cria e edita uma nota no grupo ativo", async ({ page, fake }) => {
  await login(page);
  await page.goto("/notas/nova");

  await page.locator("#desktop-note-title").fill("Nota E2E");
  await page.locator(".ProseMirror").first().click();
  await page.keyboard.type("Conteúdo da nota E2E");

  await page.getByRole("button", { name: "Salvar", exact: true }).first().click();
  await expect(page).toHaveURL(/\/notas$/);
  await expect(page.getByText("Nota E2E").first()).toBeVisible();

  const nota = fake.db.tables.notas[0];
  expect(nota?.titulo).toBe("Nota E2E");
  expect(nota?.group_id).toBe(GROUP_A);
  expect(String(nota?.conteudo)).toContain("Conteúdo da nota E2E");

  await page.goto(`/notas/editar/${nota?.id}`);
  await page.locator("#desktop-note-title").fill("Nota E2E editada");
  await page.getByRole("button", { name: "Salvar", exact: true }).first().click();

  await expect.poll(() => fake.db.tables.notas[0]?.titulo).toBe("Nota E2E editada");
});
