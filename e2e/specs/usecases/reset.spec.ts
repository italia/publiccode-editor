import { FormDriver } from "../../support/form-driver";
import { expect, test } from "../../support/test";

// The Reset button of the toolbar erases the whole form, so it asks first
// (issue #423).

const TYPED_NAME = "Typed by hand";

test.beforeEach(async ({ editorPage }) => {
  await new FormDriver(editorPage).text("name", TYPED_NAME);
  await editorPage.resetButton.click();
  await expect(editorPage.resetModal).toBeVisible();
});

test("confirming clears the form", async ({ editorPage, page }) => {
  const confirm = page.getByTestId("reset-confirm-submit");
  await expect(confirm).toHaveText("Reset");
  await confirm.click();

  await expect(editorPage.resetModal).toBeHidden();
  await expect(editorPage.field("name")).toHaveValue("");
});

test("cancelling leaves the form unchanged", async ({ editorPage, page }) => {
  await page.getByTestId("reset-confirm-cancel").click();

  await expect(editorPage.resetModal).toBeHidden();
  await expect(editorPage.field("name")).toHaveValue(TYPED_NAME);
});
