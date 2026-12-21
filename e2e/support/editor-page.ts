import { expect, type Locator, type Page } from "@playwright/test";
import YAML from "yaml";
import type { FilePayload } from "../data/files";

/**
 * Page object for the editor, built on the `data-testid` selectors from
 * specs/add-e2e/spec.md §4. Form fields are located by their `id`, which is
 * the field name (e.g. `description.en.shortDescription`).
 */
export class EditorPage {
  readonly page: Page;

  readonly submitButton: Locator;
  readonly resetButton: Locator;
  readonly yamlPreview: Locator;
  readonly warningBox: Locator;
  readonly warningItems: Locator;
  readonly languagesSelect: Locator;
  readonly uploadButton: Locator;
  readonly resetModal: Locator;
  readonly copyButton: Locator;
  readonly downloadButton: Locator;
  readonly italySection: Locator;

  constructor(page: Page) {
    this.page = page;

    this.submitButton = page.getByTestId("toolbar-submit");
    this.resetButton = page.getByTestId("toolbar-reset");
    this.yamlPreview = page.getByTestId("yaml-preview");
    this.warningBox = page.getByTestId("warning-box");
    this.warningItems = page.getByTestId("warning-item");
    this.languagesSelect = page.getByTestId("languages-select");
    this.uploadButton = page.getByTestId("preview-upload");
    this.resetModal = page.getByTestId("resetform-modal");
    this.copyButton = page.getByTestId("preview-copy");
    this.downloadButton = page.getByTestId("preview-download");
    // The Italy country-specific section, found by its legend (the UI
    // language is pinned to `en`).
    this.italySection = page
      .locator("fieldset.editor-section")
      .filter({ has: page.locator("legend", { hasText: /^Italy$/ }) });
  }

  /**
   * Opens the app with the UI language pinned to English, then waits until
   * the WASM validator is ready. `query` is appended to the query string,
   * e.g. `{ countrySpecific: "italy" }`.
   */
  async goto(query: Record<string, string> = {}): Promise<void> {
    const params = new URLSearchParams({ lang: "en", ...query });
    await this.page.goto(`/?${params.toString()}`);
    await this.waitForValidator();
  }

  /**
   * Without the WASM, validation silently passes (spec §2.3), so every test
   * must wait for it.
   */
  async waitForValidator(): Promise<void> {
    await this.page.waitForFunction(
      () => typeof window.IsPublicCodeYmlValid === "function",
    );
  }

  /** A query param of the current URL, or null if it is not set. */
  queryParam(name: string): string | null {
    return new URL(this.page.url()).searchParams.get(name);
  }

  field(name: string): Locator {
    return this.page.locator(`[id="${name}"]`);
  }

  fieldError(name: string): Locator {
    return this.page.getByTestId(`field-error-${name}`);
  }

  /**
   * A design-react-kit notification, found by its title. The `role="alert"`
   * wrapper has no height (the notification inside is `position: fixed`), so
   * the locator targets the inner `.notification` to make visibility checks
   * meaningful.
   */
  notification(title: string | RegExp): Locator {
    return this.page
      .getByRole("alert")
      .filter({ hasText: title })
      .locator("> .notification");
  }

  /**
   * Asserts that the validator reported an error on a field.
   *
   * `EditorInput` and `EditorDate` render their `field-error-*` wrapper
   * whether or not there is an error, so for those the input itself must also
   * be marked `is-invalid`. The other editors render it only on error.
   */
  async expectFieldError(name: string): Promise<void> {
    await expect(this.fieldError(name)).toBeVisible();
    const input = this.fieldError(name).locator(`[id="${name}"]`);
    if (await input.count()) {
      await expect(input).toHaveClass(/\bis-invalid\b/);
    }
  }

  /** The notification Validate (or Generate) shows when the validator reports errors. */
  get validationErrors(): Locator {
    return this.notification("Validation errors");
  }

  /** The notification Validate (or Generate) shows when the YAML is valid. */
  get validationSuccess(): Locator {
    return this.notification("Validation completed with success");
  }

  /**
   * The messages of the errors without a key, which the "Validation errors"
   * notification lists. Errors with a key are shown on their field instead
   * (see `fieldErrorKeys`); an error whose key has no field is shown nowhere.
   */
  async genericErrors(): Promise<string[]> {
    await expect(this.validationErrors).toBeVisible();
    return this.validationErrors.getByRole("listitem").allTextContents();
  }

  /**
   * The keys of the fields that currently show a validation error, with the
   * same rule as `expectFieldError`: a `field-error-*` wrapper that contains
   * the field's input counts only when the input is `is-invalid`.
   */
  async fieldErrorKeys(): Promise<string[]> {
    return this.page
      .locator('[data-testid^="field-error-"]')
      .evaluateAll((wrappers) =>
        wrappers.flatMap((wrapper) => {
          const name = (wrapper.getAttribute("data-testid") ?? "").replace(
            /^field-error-/,
            "",
          );
          const input = Array.from(wrapper.querySelectorAll("[id]")).find(
            (el) => el.id === name,
          );
          return !input || input.classList.contains("is-invalid") ? [name] : [];
        }),
      );
  }

  /**
   * Asserts that the last Validate reported errors: the "Validation errors"
   * notification is shown, each of `fields` shows its error (others may too),
   * and, when `generic` is given, the notification lists exactly that many
   * errors without a key. Keys only: line and column are never compared
   * (spec §2.4).
   */
  async expectValidationErrors({
    fields = [],
    generic,
  }: { fields?: string[]; generic?: number } = {}): Promise<void> {
    await expect(this.validationErrors).toBeVisible();
    await expect(this.validationSuccess).toHaveCount(0);
    for (const name of fields) await this.expectFieldError(name);
    expect(await this.fieldErrorKeys()).toEqual(expect.arrayContaining(fields));
    if (generic !== undefined) {
      await expect(this.validationErrors.getByRole("listitem")).toHaveCount(
        generic,
      );
    }
  }

  /** Asserts that the last Validate succeeded and no field shows an error. */
  async expectValidationSuccess(): Promise<void> {
    await expect(this.validationSuccess).toBeVisible();
    await expect(this.validationErrors).toHaveCount(0);
    expect(await this.fieldErrorKeys()).toEqual([]);
  }

  /**
   * Imports a file through the upload panel: opens it, picks the file in the
   * hidden input and presses Import. If the form already has data,
   * `resetModal` opens instead and the import waits for its confirmation.
   */
  async importFile(file: FilePayload): Promise<void> {
    await this.uploadButton.click();
    await this.page.getByTestId("upload-tab-file").click();
    const input = this.page.getByTestId("upload-file-input");
    if (file.mimeType) {
      await input.setInputFiles(file);
    } else {
      // `setInputFiles` replaces an empty mimeType with one guessed from the
      // name, so a File with an empty `type` has to be built in the page.
      await input.evaluate(
        (el: HTMLInputElement, { name, text }) => {
          const transfer = new DataTransfer();
          transfer.items.add(new File([text], name, { type: "" }));
          el.files = transfer.files;
          el.dispatchEvent(new Event("change", { bubbles: true }));
        },
        { name: file.name, text: file.buffer.toString() },
      );
    }
    await this.page.getByTestId("upload-file-submit").click();
  }

  /**
   * Imports a remote file through the upload panel: opens it, switches to the
   * URL tab, types `url` and presses Import. For a host other than gitlab.com
   * or github.com the panel shows the `upload-source` combobox; `source` is
   * the option to pick there (its English label). As with `importFile`,
   * `resetModal` opens instead if the form already has data.
   */
  async importUrl(
    url: string,
    { source }: { source?: "GitLab" | "Other" } = {},
  ): Promise<void> {
    await this.uploadButton.click();
    await this.page.getByTestId("upload-tab-url").click();
    await this.page.getByTestId("upload-url-input").fill(url);
    if (source) {
      // `data-testid` lands on the react-widgets wrapper. Focusing its input
      // does not open the option list: the caret button does.
      const combobox = this.page.getByTestId("upload-source");
      await combobox.getByRole("button", { name: "open combobox" }).click();
      await combobox.getByRole("option", { name: source }).click();
      await expect(combobox.getByRole("combobox")).toHaveValue(source);
    }
    await this.page.getByTestId("upload-url-submit").click();
  }

  /**
   * Asserts that the warnings box lists the given `data-key`s, in any order.
   * Other items may be there too: until #693 is fixed, every import of a file
   * with `maintenance.type` internal/community adds a spurious "Automatic
   * corrections" item. The items are inside a collapsed accordion, so it is
   * expanded first.
   */
  async expectWarnings(keys: string[]): Promise<void> {
    await this.page.getByTestId("warning-toggle").click();
    await expect(this.warningItems.first()).toBeVisible();
    const actual = await this.warningItems.evaluateAll((items) =>
      items.map((item) => item.getAttribute("data-key")),
    );
    expect(actual).toEqual(expect.arrayContaining(keys));
  }

  /**
   * The YAML preview as text, exactly as Copy and Download produce it.
   * `YamlPreview` renders a `"\n"` before the YAML inside the `<code>`, which
   * is not part of the file, so it is stripped.
   */
  async previewText(): Promise<string> {
    await expect(this.yamlPreview).not.toBeEmpty();
    const text = (await this.yamlPreview.textContent()) ?? "";
    return text.replace(/^\n/, "");
  }

  /** The YAML preview, parsed. */
  async previewObject(): Promise<unknown> {
    return YAML.parse(await this.previewText());
  }

  /** Clicks Generate (empty form) or Validate (after an import). */
  async submit(): Promise<void> {
    await this.submitButton.click();
  }

  /** Clicks Generate. Before anything is generated or imported, submit is Generate. */
  async generate(): Promise<void> {
    await expect(this.submitButton).toHaveText("Generate");
    await this.submit();
  }

  /** Clicks Validate, which replaces Generate once YAML is generated or imported. */
  async validate(): Promise<void> {
    await expect(this.submitButton).toHaveText("Validate");
    await this.submit();
  }
}
