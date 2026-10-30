import { expect, test } from "@playwright/test";
test("registration, organization, project, task, kanban, checklist, comment, attachment, analytics and logout", async ({
  page,
}) => {
  const email = `flowtask-${Date.now()}@example.test`;
  const password = "FlowTaskTest!12345";
  await page.goto("/register");
  await page.getByLabel("Seu nome").fill("Alex Teste");
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Criar conta", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Seu trabalho, em um só lugar" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Criar organização", exact: true })
    .click();
  await page.getByRole("button", { name: "Nova organização" }).click();
  await page
    .getByRole("dialog")
    .getByLabel("Nome", { exact: true })
    .fill("Equipe E2E");
  await page.getByRole("button", { name: "Salvar organização" }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.getByRole("link", { name: "Projetos", exact: true }).click();
  await page.getByRole("button", { name: "Novo projeto" }).click();
  await page.getByLabel("Nome do projeto").fill("Lançamento FlowTask");
  await page
    .getByLabel("Descrição", { exact: true })
    .fill("Validar a experiência completa com dados reais.");
  await page.getByRole("button", { name: "Salvar projeto" }).click();
  await page
    .getByRole("link")
    .filter({ has: page.getByRole("heading", { name: "Lançamento FlowTask" }) })
    .click();
  await page.getByRole("link", { name: "Abrir Kanban" }).click();
  await page.getByRole("button", { name: "Nova tarefa" }).click();
  await page
    .getByLabel("Título", { exact: true })
    .fill("Entregar o primeiro fluxo");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("combobox")
    .first()
    .selectOption({ label: "Alex Teste" });
  await page.getByRole("button", { name: "Criar tarefa", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Entregar o primeiro fluxo", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: "Avançar Entregar o primeiro fluxo",
      exact: true,
    })
    .click();
  await expect(
    page
      .locator(".kanban-column")
      .filter({
        has: page.getByRole("heading", { name: "Em andamento", exact: true }),
      })
      .getByRole("link", { name: "Entregar o primeiro fluxo" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Lançamento FlowTask", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Entregar o primeiro fluxo", exact: true })
    .click();
  await page.getByLabel("Nova subtarefa").fill("Revisar critérios");
  await page
    .getByRole("button", { name: "Adicionar subtarefa", exact: true })
    .click();
  await page.getByLabel("Revisar critérios", { exact: true }).click();
  await expect(
    page.getByLabel("Revisar critérios", { exact: true }),
  ).toBeChecked();
  await page
    .getByLabel("Comentário", { exact: true })
    .fill("Fluxo validado pela equipe.");
  await page.getByRole("button", { name: "Comentar", exact: true }).click();
  await expect(
    page.getByText("Fluxo validado pela equipe.", { exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Anexar arquivo")
    .setInputFiles({
      name: "criterios.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Critérios de aceite verificados"),
    });
  await expect(page.getByText("criterios.txt", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Voltar ao quadro" }).click();
  await page
    .getByRole("button", {
      name: "Avançar Entregar o primeiro fluxo",
      exact: true,
    })
    .click();
  await expect(
    page
      .locator(".kanban-column")
      .filter({
        has: page.getByRole("heading", { name: "Em revisão", exact: true }),
      })
      .getByRole("link", { name: "Entregar o primeiro fluxo" }),
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: "Avançar Entregar o primeiro fluxo",
      exact: true,
    })
    .click();
  await expect(
    page
      .locator(".kanban-column")
      .filter({
        has: page.getByRole("heading", { name: "Concluído", exact: true }),
      })
      .getByRole("link", { name: "Entregar o primeiro fluxo" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Visão geral", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Olá, Alex/ })).toBeVisible();
  await expect(
    page
      .locator(".stat-card")
      .filter({ hasText: "Tarefas concluídas" })
      .locator(".stat-value"),
  ).toHaveText("1");
  await page.screenshot({
    path: "test-results/dashboard-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "test-results/dashboard-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  await page.getByRole("button", { name: "Abrir menu", exact: true }).click();
  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Bom ter você de volta" }),
  ).toBeVisible();
});
test("anonymous visitors are redirected to login", async ({ page }) => {
  await page.goto("/projects");
  await expect(
    page.getByRole("heading", { name: "Bom ter você de volta" }),
  ).toBeVisible();
});
