import {
  INVALID_FIELD_KEYS,
  sampleFile,
  VALID_SAMPLES,
  WITH_WARNINGS_KEYS,
  type SampleFile,
} from "../../data/files";
import type { EditorPage } from "../../support/editor-page";
import { expect, test } from "../../support/test";

// Validating an imported publiccode.yml (spec §6.5, issue #691).
//
// Errors only appear after Validate: importing shows warnings only (spec §2.2).
// The expected results assume the validator as built in src/wasm/main.go,
// which runs with `DisableNetwork: true` (spec §2.1): the valid and
// with-warnings files point at repositories that do not exist. Should the
// parser ever reach the network, its requests go through the browser and the
// `networkGuard` fixture fails the test.

const IMPORTED = "File imported successfully";

const importAndValidate = async (
  editorPage: EditorPage,
  sample: SampleFile,
): Promise<void> => {
  await editorPage.importFile(sampleFile(sample));
  await expect(editorPage.notification(IMPORTED)).toBeVisible();
  await editorPage.validate();
};

// Canary (spec §2.3, B2): without the WASM, Validate reports success on any
// file. This complements canary.spec.ts, which covers an empty form.
test("an imported invalid file produces validation errors from the WASM validator", async ({
  editorPage,
}) => {
  await importAndValidate(editorPage, "invalid");

  await expect(editorPage.validationErrors).toBeVisible();
  await expect(editorPage.validationSuccess).toHaveCount(0);
});

for (const { version, sample } of VALID_SAMPLES) {
  test(`a valid ${version} file passes validation`, async ({ editorPage }) => {
    await importAndValidate(editorPage, sample);

    await editorPage.expectValidationSuccess();
  });
}

// The parser stops at 0.7.0: a newer file can be imported, but not validated
// until its version is set to the latest the editor supports.
test("a 0.8.0 file is rejected until its version is set to 0.7.0", async ({
  editorPage,
  page,
}) => {
  await importAndValidate(editorPage, "valid-0-8");

  await expect(editorPage.validationErrors).toBeVisible();
  await editorPage.expectFieldError("publiccodeYmlVersion");
  await expect(
    page.getByRole("button", { name: "Update to the latest version" }),
  ).toHaveCount(0);

  // The version select is the first field of the form.
  await page.getByRole("button", { name: "open combobox" }).first().click();
  await page.getByRole("option", { name: "Latest (0.7.0)" }).click();
  await editorPage.validate();

  await editorPage.expectValidationSuccess();
});

test("an invalid file reports its errors on the fields and in the notification", async ({
  editorPage,
}) => {
  await importAndValidate(editorPage, "invalid");

  // The missing `url` also leaves the parser without a base URL, which it
  // reports as an error without a key: listed in the notification.
  await editorPage.expectValidationErrors({
    fields: INVALID_FIELD_KEYS,
    generic: 1,
  });
  expect(await editorPage.genericErrors()).toEqual([
    expect.stringContaining("no baseURL set"),
  ]);
});

test("a file with warnings passes validation and keeps its warnings", async ({
  editorPage,
}) => {
  await importAndValidate(editorPage, "with-warnings");

  await editorPage.expectValidationSuccess();
  await editorPage.expectWarnings(WITH_WARNINGS_KEYS);
});

// `isBasedOn` can be a list, so the parser reports its errors by position
// (`isBasedOn[0]`), but the form has a single input for it.
test("an invalid isBasedOn shows the reason on its field", async ({
  editorPage,
}) => {
  await editorPage.importFile(sampleFile("valid"));
  await expect(editorPage.notification(IMPORTED)).toBeVisible();
  await editorPage.field("isBasedOn").fill("not-a-url");
  await editorPage.validate();

  await editorPage.expectValidationErrors({ fields: ["isBasedOn"] });
  await expect(editorPage.fieldError("isBasedOn")).toContainText(
    "must be a valid URL",
  );
});

// The parser reports a missing list on the list itself, not on one of its rows.
for (const { type, list } of [
  { type: "internal", list: "contacts" },
  { type: "community", list: "contacts" },
  { type: "contract", list: "contractors" },
]) {
  test(`maintenance "${type}" without ${list} shows the error on the list`, async ({
    editorPage,
    page,
  }) => {
    const file = sampleFile("valid");
    const text = file.buffer
      .toString()
      .replace("type: internal", `type: ${type}`)
      .replace(/ {2}contacts:\n(?: {4}.*\n)+/, "");
    await editorPage.importFile({ ...file, buffer: Buffer.from(text) });
    await expect(editorPage.notification(IMPORTED)).toBeVisible();
    await editorPage.validate();

    const key = `maintenance.${list}`;
    await editorPage.expectValidationErrors({ fields: [key] });
    await expect(editorPage.fieldError(key)).toContainText(
      `${list} is a required field`,
    );

    // Still there after adding and removing a row, gone once the row is filled.
    await page.getByTestId(`${list}-add`).click();
    await page.getByTestId(`${list}-remove-0`).click();
    await editorPage.expectFieldError(key);

    await page.getByTestId(`${list}-add`).click();
    await page.locator(`[name="${key}.0.name"]`).fill("Grace Hopper");
    if (list === "contractors") {
      await page.locator(`[name="${key}.0.until"]`).fill("2030-01-01");
    }
    await expect(editorPage.fieldError(key)).toHaveCount(0);
    await editorPage.validate();
    await editorPage.expectValidationSuccess();
  });
}
