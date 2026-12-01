import { readFile } from "node:fs/promises";
import { MINIMAL_FORM } from "../../data/manual";
import type { EditorPage } from "../../support/editor-page";
import { FormDriver } from "../../support/form-driver";
import { expect, test } from "../../support/test";

// Copying and downloading the generated publiccode.yml (spec §6.6, issue #700).

const SUCCESS = "Validation completed with success";
const COPIED = "Copied to clipboard";
const IMPORTED = "File imported successfully";

/** Clicks Download and returns the suggested file name and the content. */
async function download(
  editorPage: EditorPage,
): Promise<{ name: string; content: Buffer }> {
  const downloadEvent = editorPage.page.waitForEvent("download");
  await editorPage.downloadButton.click();
  const file = await downloadEvent;
  return {
    name: file.suggestedFilename(),
    content: await readFile(await file.path()),
  };
}

test("copy and download are disabled on an empty form", async ({
  editorPage,
}) => {
  await expect(editorPage.copyButton).toBeDisabled();
  await expect(editorPage.downloadButton).toBeDisabled();
});

test.describe("after Generate", () => {
  test.beforeEach(async ({ editorPage }) => {
    await new FormDriver(editorPage).fill(MINIMAL_FORM);
    await editorPage.generate();
    await expect(editorPage.notification(SUCCESS)).toBeVisible();
  });

  test("downloads publiccode.yml with the content of the preview", async ({
    editorPage,
  }) => {
    const { name, content } = await download(editorPage);

    expect(name).toBe("publiccode.yml");
    expect(content.toString()).toBe(await editorPage.previewText());
  });

  test("re-importing the downloaded file gives the same preview", async ({
    editorPage,
    page,
  }) => {
    const preview = await editorPage.previewText();
    const { content } = await download(editorPage);

    await editorPage.importFile({
      name: "publiccode.yml",
      mimeType: "application/yaml",
      buffer: content,
    });
    // The form already has data, so the import asks to replace it.
    await page.getByTestId("reset-confirm-submit").click();

    await expect(editorPage.notification(IMPORTED)).toBeVisible();
    expect(await editorPage.previewText()).toBe(preview);
  });

  test("copies the preview to the clipboard", async ({
    editorPage,
    page,
    context,
    browserName,
  }) => {
    test.skip(
      browserName !== "chromium",
      "clipboard permissions are granted on Chromium only",
    );
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);

    await editorPage.copyButton.click();

    await expect(editorPage.notification(COPIED)).toBeVisible();
    // `copy-to-clipboard` copies through a text selection, which drops the
    // final newline that the preview and the downloaded file have.
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toBe((await editorPage.previewText()).replace(/\n$/, ""));
  });
});
