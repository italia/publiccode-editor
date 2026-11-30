import { sampleBuffer, sampleFile } from "../../data/files";
import { mockRawFile, RAW_URL } from "../../support/routes";
import { expect, test } from "../../support/test";

// Importing a publiccode.yml from a direct URL (spec §6.3, issue #690).

const IMPORTED = "File imported successfully";
const LOAD_ERROR = "Error loading yaml";
const NOT_A_URL = "Not a valid url";
const NOT_SUPPORTED = "File type not supported";

test("imports a file from a URL, as from disk", async ({
  editorPage,
  page,
}) => {
  await mockRawFile(page, RAW_URL, { body: sampleBuffer("valid") });

  await editorPage.importUrl(RAW_URL, { source: "Other" });

  await expect(editorPage.notification(IMPORTED)).toBeVisible();
  const fromUrl = await editorPage.previewObject();

  // The same file, imported from disk over the URL import.
  await editorPage.importFile(sampleFile("valid"));
  await page.getByTestId("reset-confirm-submit").click();
  await expect(editorPage.resetModal).toBeHidden();

  expect(await editorPage.previewObject()).toEqual(fromUrl);
});

// The negatives below register no mock: the network guard would fail the
// test if the app fetched anything.

test("an invalid URL is rejected", async ({ editorPage }) => {
  // The input is `type="url"`, so the value must pass the browser's own check
  // to reach the app's: `validator.isURL` rejects a host with no TLD.
  await editorPage.importUrl("https://example/publiccode.yml", {
    source: "Other",
  });

  await expect(editorPage.notification(NOT_A_URL)).toBeVisible();
  await expect(editorPage.notification(IMPORTED)).toHaveCount(0);
});

test("a URL that is not a .yml/.yaml file is rejected", async ({
  editorPage,
}) => {
  await editorPage.importUrl(RAW_URL.replace(/\.yml$/, ".json"), {
    source: "Other",
  });

  await expect(editorPage.notification(NOT_SUPPORTED)).toBeVisible();
  await expect(editorPage.notification(IMPORTED)).toHaveCount(0);
});

for (const status of [404, 500]) {
  test(`a ${status} response is reported`, async ({ editorPage, page }) => {
    // #696: `importStandard` ignores `res.ok`, so the error body
    // ("404: Not Found") is parsed as YAML and reported as "File imported
    // successfully". Remove test.fail() with the fix.
    test.fail();

    await mockRawFile(page, RAW_URL, { status });

    await editorPage.importUrl(RAW_URL, { source: "Other" });

    await expect(editorPage.notification(LOAD_ERROR)).toBeVisible();
    await expect(editorPage.notification(IMPORTED)).toHaveCount(0);
  });
}
