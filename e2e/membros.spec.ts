import { expect, login, test } from "./support/fixtures";
import { GROUP_A } from "./support/fake-supabase";

test("cadastra, edita e exclui um membro do grupo ativo", async ({ page, fake }) => {
  await login(page);

  await page.getByRole("button", { name: "Membros", exact: true }).click();
  await expect(page).toHaveURL(/\/membros$/);

  await page.getByRole("button", { name: "Novo membro" }).first().click();
  await expect(page).toHaveURL(/\/membros\/novo$/);

  const createForm = page.locator("#member-desktop-upsert-form");
  await createForm.locator("#desktop-member-name").fill("Carla Teste");
  await createForm.locator("#desktop-member-birth").fill("15032000");
  await expect(page.getByText("Moças", { exact: true }).first()).toBeVisible();

  await createForm.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page).toHaveURL(/\/membros$/);
  await expect(page.getByText("Carla Teste").first()).toBeVisible();

  const created = fake.db.tables.membros.find((row) => row.nome === "Carla Teste");
  expect(created).toBeTruthy();
  expect(created?.group_id).toBe(GROUP_A);

  const memberId = String(created?.id);

  await page.goto(`/membros/visualizar/${memberId}`);
  await expect(page.getByText("Carla Teste").first()).toBeVisible();

  await page.goto(`/membros/editar/${memberId}`);
  const editForm = page.locator("#member-desktop-upsert-form");
  await editForm.locator("#desktop-member-name").fill("Carla Editada");
  await editForm.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect
    .poll(() => fake.db.tables.membros.find((row) => row.id === memberId)?.nome)
    .toBe("Carla Editada");

  await page.goto(`/membros/editar/${memberId}`);
  await page.getByRole("button", { name: "Excluir membro" }).click();
  await page.getByRole("button", { name: "Excluir permanente" }).click();

  await expect.poll(() => fake.db.tables.membros.some((row) => row.id === memberId)).toBe(false);
});
