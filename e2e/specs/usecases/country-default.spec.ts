import { sampleFile } from "../../data/files";
import { expect, test } from "../../support/test";

// Country-specific sections with the build default `none` (spec §6.7,
// issue #701). `?countrySpecific=` is read at runtime; the build default
// (VITE_DEFAULT_COUNTRY_SECTIONS) at build time.

const PARAM = "countrySpecific";
const IMPORTED = "File imported successfully";

test("no Italy section by default", async ({ editorPage }) => {
  await expect(editorPage.italySection).toHaveCount(0);
  expect(editorPage.queryParam(PARAM)).toBeNull();
});

for (const value of ["italy", "all"]) {
  test(`?countrySpecific=${value} shows the Italy section`, async ({
    editorPage,
  }) => {
    await editorPage.goto({ [PARAM]: value });

    await expect(editorPage.italySection).toBeVisible();
    expect(editorPage.queryParam(PARAM)).toBe(value);
  });
}

test.describe("importing a file with an IT section", () => {
  test.beforeEach(async ({ editorPage }) => {
    await editorPage.importFile(sampleFile("with-italy"));
    await expect(editorPage.notification(IMPORTED)).toBeVisible();
  });

  test("shows the Italy section and sets the query param", async ({
    editorPage,
  }) => {
    await expect(editorPage.italySection).toBeVisible();
    await expect.poll(() => editorPage.queryParam(PARAM)).toBe("italy");
  });

  test("outputs an uppercase IT section, as the file is 0.5 or later", async ({
    editorPage,
  }) => {
    const output = (await editorPage.previewObject()) as Record<
      string,
      unknown
    >;
    expect(output).toHaveProperty("IT");
    expect(output).not.toHaveProperty("it");
    expect(await editorPage.previewText()).toMatch(/^IT:$/m);
  });

  test("reset hides the Italy section and removes the query param", async ({
    editorPage,
  }) => {
    await expect(editorPage.italySection).toBeVisible();

    // Reset clears the form at once: `resetModal` only guards imports.
    await editorPage.resetButton.click();

    await expect(editorPage.italySection).toHaveCount(0);
    await expect.poll(() => editorPage.queryParam(PARAM)).toBeNull();
  });
});
