import { test, expect } from "@playwright/test";

test("demo user approves pending approval and sees audit event", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("demo@agentdock.local");
  await page.getByLabel("Password").fill("password123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /Welcome|AgentDock Dashboard/ })).toBeVisible();
  await page.getByText("Demo Workspace").click();
  await page.getByText("Approve demo cleanup command").click();
  await expect(page.getByText("sudo rm -rf /tmp/agentdock-demo")).toBeVisible();
  await page.getByLabel("Reason / instructions").fill("Approved by Playwright happy path");
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("approved")).toBeVisible();
  await page.getByText("Back to workspace").click();
  await page.getByText("Audit log").click();
  await expect(page.getByText("approval_decided").first()).toBeVisible();
});
