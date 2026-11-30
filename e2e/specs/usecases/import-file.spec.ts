import YAML from "yaml";
import { sampleBuffer, sampleFile, WITH_WARNINGS_KEYS } from "../../data/files";
import { FormDriver } from "../../support/form-driver";
import { expect, test } from "../../support/test";

// Importing a publiccode.yml from a file (spec §6.2, issue #689).

const IMPORTED = "File imported successfully";
const LOAD_ERROR = "Error loading yaml";

const VALID = YAML.parse(sampleBuffer("valid").toString()) as { name: string };

test("imports a valid file", async ({ editorPage }) => {
  await editorPage.importFile(sampleFile("valid"));

  await expect(editorPage.notification(IMPORTED)).toBeVisible();
  expect(await editorPage.previewObject()).toEqual(VALID);
  await expect(editorPage.field("name")).toHaveValue(VALID.name);
});

test("a valid file shows no warnings", async ({ editorPage }) => {
  // #693: the adapter mutates the imported object, so a file with
  // `maintenance.type: internal` always gets a spurious "Automatic
  // corrections" item. Remove test.fail() with the fix.
  test.fail();

  await editorPage.importFile(sampleFile("valid"));

  await expect(editorPage.notification(IMPORTED)).toBeVisible();
  await expect(editorPage.warningBox).toHaveCount(0);
  await expect(editorPage.warningItems).toHaveCount(0);
});

test("a file with warnings lists them", async ({ editorPage }) => {
  await editorPage.importFile(sampleFile("with-warnings"));

  await expect(editorPage.notification(IMPORTED)).toBeVisible();
  await editorPage.expectWarnings(WITH_WARNINGS_KEYS);
});

test("malformed YAML is reported", async ({ editorPage }) => {
  await editorPage.importFile(sampleFile("malformed"));

  await expect(editorPage.notification(LOAD_ERROR)).toBeVisible();
  await expect(editorPage.notification(IMPORTED)).toHaveCount(0);
});

test.describe("with the form already filled in", () => {
  const TYPED_NAME = "Typed by hand";

  test.beforeEach(async ({ editorPage }) => {
    await new FormDriver(editorPage).text("name", TYPED_NAME);
    await editorPage.importFile(sampleFile("valid"));
    await expect(editorPage.resetModal).toBeVisible();
  });

  test("confirming replaces the form with the file", async ({
    editorPage,
    page,
  }) => {
    await page.getByTestId("reset-confirm-submit").click();

    await expect(editorPage.resetModal).toBeHidden();
    await expect(editorPage.notification(IMPORTED)).toBeVisible();
    await expect(editorPage.field("name")).toHaveValue(VALID.name);
  });

  test("cancelling leaves the form unchanged", async ({ editorPage, page }) => {
    await page.getByTestId("reset-confirm-cancel").click();

    await expect(editorPage.resetModal).toBeHidden();
    await expect(editorPage.field("name")).toHaveValue(TYPED_NAME);
    await expect(editorPage.notification(IMPORTED)).toHaveCount(0);
  });
});

test.describe("on Linux", () => {
  // The "Desktop Chrome" device sends a Windows user agent, and `isYamlFile`
  // accepts an empty MIME type only when the user agent says Windows.
  test.use({
    userAgent:
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
  });

  test("a file with an empty MIME type is imported", async ({ editorPage }) => {
    // #688 (B4): an empty MIME type is accepted only on Windows, so this file
    // is rejected as "File type not supported". Remove test.fail() with the
    // fix.
    test.fail();

    await editorPage.importFile(sampleFile("valid", ""));

    await expect(editorPage.notification(IMPORTED)).toBeVisible();
  });
});
