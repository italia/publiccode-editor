import { expect, type Locator, type Page } from "@playwright/test";
import YAML from "yaml";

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

  constructor(page: Page) {
    this.page = page;

    this.submitButton = page.getByTestId("toolbar-submit");
    this.resetButton = page.getByTestId("toolbar-reset");
    this.yamlPreview = page.getByTestId("yaml-preview");
    this.warningBox = page.getByTestId("warning-box");
    this.warningItems = page.getByTestId("warning-item");
    this.languagesSelect = page.getByTestId("languages-select");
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

  /** The YAML preview, parsed. */
  async previewObject(): Promise<unknown> {
    await expect(this.yamlPreview).not.toBeEmpty();
    return YAML.parse((await this.yamlPreview.textContent()) ?? "");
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
