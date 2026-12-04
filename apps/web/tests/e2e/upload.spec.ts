import { expect, test } from "@playwright/test";
import path from "node:path";

const SAMPLE = path.resolve(__dirname, "../../../../samples/invoice_001.pdf");

test("upload a PDF, wait for processing, see entities and invoice fields", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles(SAMPLE);

  const row = page.getByTestId("document-row").filter({ hasText: "invoice_001.pdf" }).first();
  await expect(row.locator('[data-status="processed"]')).toBeVisible({ timeout: 45_000 });
  await expect(row.locator('[data-doc-type="invoice"]')).toBeVisible();

  await row.getByRole("link", { name: "invoice_001.pdf" }).click();
  await expect(page.getByTestId("doc-type")).toHaveText("Invoice");
  await expect(page.getByTestId("field-invoice_number")).toHaveText("INV008118");
  await expect(page.getByTestId("field-total")).toHaveText("€24,643.62");
  await expect(page.locator('mark[data-label="ORG"]').first()).toBeVisible();
  await expect(page.locator('mark[data-label="MONEY"]').first()).toBeVisible();

  // Toggling a label hides its highlights
  await page.getByRole("button", { name: "Money", pressed: true }).click();
  await expect(page.locator('mark[data-label="MONEY"]')).toHaveCount(0);
});

test("search finds documents by content", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Search documents").fill("invoice");
  await expect(page).toHaveURL(/q=invoice/);
  await expect(page.getByTestId("document-row").first()).toBeVisible();
});
