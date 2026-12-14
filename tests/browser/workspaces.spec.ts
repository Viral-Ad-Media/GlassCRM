import { expect, test } from "@playwright/test";

test("an owner can create and switch to an isolated workspace", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("browser@example.com");
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("link", { name: "Team & workspaces" }).click();
  await expect(
    page.getByRole("heading", { name: "Workspace team" }),
  ).toBeVisible();
  await page.getByLabel("New workspace name").fill("Acme Separate Workspace");
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Acme Separate Workspace" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "New lead", exact: true }).click();
  const editor = page.getByRole("dialog");
  await editor.getByLabel("Name", { exact: true }).fill("Acme Private Contact");
  await editor.getByLabel("Company").fill("Separate Company");
  await editor.getByLabel("Email").fill("private@example.com");
  await editor
    .getByLabel("Assigned to")
    .selectOption({ label: "Workspace administrator (browser@example.com)" });
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Acme Private Contact", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Assignment", exact: true })
    .selectOption("unassigned");
  await expect(
    page.getByRole("link", { name: "Acme Private Contact", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("combobox", { name: "Assignment", exact: true })
    .selectOption("mine");
  await expect(
    page.getByRole("link", { name: "Acme Private Contact", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Switch workspace" })
    .selectOption("00000000-0000-4000-8000-000000000001");
  await expect(
    page.getByRole("combobox", { name: "Switch workspace" }),
  ).toHaveValue("00000000-0000-4000-8000-000000000001");
  await page.getByRole("link", { name: "Leads", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Acme Private Contact", exact: true }),
  ).toHaveCount(0);
});
