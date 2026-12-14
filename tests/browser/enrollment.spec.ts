import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("a verified customer creates a workspace and invites a read-only teammate", async ({
  page,
}, info) => {
  async function linkFor(email: string) {
    const message = await readFile(
      String(info.config.metadata.accountMailbox),
      "utf8",
    );
    expect(message).toContain(`To: ${email}`);
    const url = message.match(/\/join#[A-Za-z0-9_-]{43}/)?.[0];
    expect(url).toBeTruthy();
    return url!;
  }

  const email = "browser-owner@example.com";
  await page.goto("/login");
  await page.getByRole("link", { name: "Create workspace" }).click();
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: "Send verification link" }).click();
  await expect(page.getByRole("status")).toContainText("Check your inbox");
  await page.goto(await linkFor(email));
  await page.getByLabel("Your name").fill("Agency Owner");
  await page.getByLabel("Workspace name").fill("Verified Agency");
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-owner-password-123");
  await page.getByRole("checkbox").check();
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Verified Agency", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Team & workspaces" }).click();

  const teammate = "browser-viewer@example.com";
  await page.getByLabel("Invite email").fill(teammate);
  await page
    .getByRole("combobox", { name: "Invitation role" })
    .selectOption("viewer");
  await page.getByRole("button", { name: "Email invitation" }).click();
  await expect(
    page.getByRole("heading", { name: "Pending invitations" }),
  ).toBeVisible();
  const invitation = await linkFor(teammate);
  const browser = page.context().browser();
  const viewer = await browser!.newPage();
  try {
    await viewer.goto(new URL(invitation, page.url()).href);
    await viewer.getByLabel("Your name").fill("New Teammate");
    await viewer
      .getByLabel("Password", { exact: true })
      .fill("browser-viewer-password-123");
    await viewer.getByRole("checkbox").check();
    await viewer.getByRole("button", { name: "Accept invitation" }).click();
    await expect(
      viewer.getByRole("heading", { name: "Verified Agency", exact: true }),
    ).toBeVisible();
    const response = await viewer.request.get(
      new URL("/api/session", viewer.url()).href,
    );
    expect((await response.json()).workspace.role).toBe("viewer");
    await viewer.goto(new URL(invitation, page.url()).href);
    await expect(viewer.getByRole("alert")).toContainText(
      "expired or already been used",
    );
  } finally {
    await viewer.close();
  }
});
