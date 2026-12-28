import YAML from "yaml";
import {
  sampleBuffer,
  sampleFile,
  VALID_SAMPLES,
  WITH_WARNINGS_KEYS,
  type SampleFile,
} from "../../data/files";
import { FormDriver } from "../../support/form-driver";
import { expect, test } from "../../support/test";

// Importing a publiccode.yml from a file (spec §6.2, issue #689).

const IMPORTED = "File imported successfully";
const LOAD_ERROR = "Error loading yaml";

/** The content of a sample file, to compare the form and the preview with. */
const parseSample = (sample: SampleFile) =>
  YAML.parse(sampleBuffer(sample).toString()) as { name: string };

for (const { version, sample, warnings } of VALID_SAMPLES) {
  test(`imports a valid ${version} file`, async ({ editorPage }) => {
    const valid = parseSample(sample);
    await editorPage.importFile(sampleFile(sample));

    await expect(editorPage.notification(IMPORTED)).toBeVisible();
    expect(await editorPage.previewObject()).toEqual({
      ...valid,
      publiccodeYmlVersion: version,
    });
    await expect(editorPage.field("name")).toHaveValue(valid.name);
  });

  test(`a valid ${version} file shows ${warnings.length ? "only the version warning" : "no warnings"}`, async ({
    editorPage,
  }) => {
    await editorPage.importFile(sampleFile(sample));

    await expect(editorPage.notification(IMPORTED)).toBeVisible();
    if (warnings.length) {
      await editorPage.expectWarnings(warnings);
    } else {
      await expect(editorPage.warningBox).toHaveCount(0);
    }
    // `expectWarnings` allows other items: the count rules them out.
    await expect(editorPage.warningItems).toHaveCount(warnings.length);
  });
}

test("the preview keeps the formatting of the file, except for what is edited", async ({
  editorPage,
}) => {
  const source =
    "# Read by the catalogue\n" +
    sampleBuffer("valid")
      .toString()
      .replace("name: Sample Editor", "name: 'Sample Editor' # display name");
  await editorPage.importFile({
    name: "publiccode.yml",
    mimeType: "application/yaml",
    buffer: Buffer.from(source),
  });
  await expect(editorPage.notification(IMPORTED)).toBeVisible();
  expect(await editorPage.previewText()).toBe(source);

  await editorPage.field("name").fill("Renamed Editor");
  await editorPage.validate();

  await editorPage.expectValidationSuccess();
  await expect
    .poll(() => editorPage.previewText())
    .toBe(source.replace("'Sample Editor'", "Renamed Editor"));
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

for (const { version, sample } of VALID_SAMPLES) {
  test.describe(`importing a ${version} file with the form already filled in`, () => {
    const TYPED_NAME = "Typed by hand";

    test.beforeEach(async ({ editorPage }) => {
      await new FormDriver(editorPage).text("name", TYPED_NAME);
      await editorPage.importFile(sampleFile(sample));
      await expect(editorPage.resetModal).toBeVisible();
    });

    test("confirming replaces the form with the file", async ({
      editorPage,
      page,
    }) => {
      await page.getByTestId("reset-confirm-submit").click();

      await expect(editorPage.resetModal).toBeHidden();
      await expect(editorPage.notification(IMPORTED)).toBeVisible();
      await expect(editorPage.field("name")).toHaveValue(
        parseSample(sample).name,
      );
    });

    test("cancelling leaves the form unchanged", async ({
      editorPage,
      page,
    }) => {
      await page.getByTestId("reset-confirm-cancel").click();

      await expect(editorPage.resetModal).toBeHidden();
      await expect(editorPage.field("name")).toHaveValue(TYPED_NAME);
      await expect(editorPage.notification(IMPORTED)).toHaveCount(0);
    });
  });
}

test.describe("on Linux", () => {
  // The "Desktop Chrome" device sends a Windows user agent, and `isYamlFile`
  // accepts an empty MIME type only when the user agent says Windows.
  test.use({
    userAgent:
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
  });

  for (const { version, sample } of VALID_SAMPLES) {
    test(`a ${version} file with an empty MIME type is imported`, async ({
      editorPage,
    }) => {
      await editorPage.importFile(sampleFile(sample, ""));

      await expect(editorPage.notification(IMPORTED)).toBeVisible();
    });
  }
});
