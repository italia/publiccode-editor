import { expect, type Locator, type Page } from "@playwright/test";
import licenses from "../../src/generated/licenses.json" with { type: "json" };
import type { EditorPage } from "./editor-page";

// Fills the editor form the way a user does: typing, clicking radios, picking
// options from the react-widgets lists, pressing the "add" buttons of the
// repeatable sections. It has two levels:
// - one method per kind of field, for scenarios that need fine-grained steps
//   (e.g. add three features, then remove one);
// - `fill(data)`, which walks a publiccode object and fills every field it
//   knows, so a whole file can be typed in (T11, differential filling).
// `fill` throws on keys it has no field for, so missing coverage is never
// silently skipped.

/** UI language the tests pin with `?lang=en`: option texts are in English. */
const UI_LOCALE = "en";

/**
 * `EditorContacts` debounces its inputs by 500 ms (src/app/components/
 * EditorContacts.tsx) and nothing on the page shows when the value lands in
 * the form, so the driver waits for the debounce to fire.
 */
const CONTACTS_DEBOUNCE_MS = 500 + 200;

export type Lang = string;

export interface DescriptionData {
  localisedName?: string;
  shortDescription?: string;
  longDescription?: string;
  documentation?: string;
  apiDocumentation?: string;
  features?: string[];
  screenshots?: string[];
  videos?: string[];
  awards?: string[];
}

export interface ContactData {
  name: string;
  email?: string;
  phone?: string;
  affiliation?: string;
}

export interface ContractorData {
  name: string;
  until: string;
  email?: string;
  website?: string;
}

/** The subset of publiccode.yml that the form can be filled with. */
export interface FormData {
  publiccodeYmlVersion?: string;
  name?: string;
  applicationSuite?: string;
  url?: string;
  landingURL?: string;
  isBasedOn?: string;
  roadmap?: string;
  softwareVersion?: string;
  releaseDate?: string;
  logo?: string;
  developmentStatus?: string;
  softwareType?: string;
  categories?: string[];
  platforms?: string[];
  description?: Record<Lang, DescriptionData>;
  organisation?: { uri?: string; name?: string };
  intendedAudience?: {
    scope?: string[];
    countries?: string[];
    unsupportedCountries?: string[];
  };
  localisation?: {
    localisationReady?: boolean;
    availableLanguages?: string[];
  };
  legal?: { license?: string };
  maintenance?: {
    type?: "internal" | "contract" | "community" | "none";
    contacts?: ContactData[];
    contractors?: ContractorData[];
  };
}

export type ListSection = "features" | "screenshots" | "videos" | "awards";
export type RowSection = "contacts" | "contractors";

const TEXT_FIELDS = [
  "name",
  "applicationSuite",
  "url",
  "landingURL",
  "isBasedOn",
  "roadmap",
  "softwareVersion",
  "releaseDate",
  "logo",
] as const;

const DESCRIPTION_TEXT_FIELDS = [
  "localisedName",
  "shortDescription",
  "documentation",
  "apiDocumentation",
  "longDescription",
] as const;

const LIST_SECTIONS: readonly ListSection[] = [
  "features",
  "screenshots",
  "videos",
  "awards",
];

const languageName = (tag: string): string =>
  new Intl.DisplayNames([UI_LOCALE], { type: "language" }).of(tag) ?? tag;

const countryName = (code: string): string =>
  new Intl.DisplayNames([UI_LOCALE], { type: "region" }).of(code) ?? code;

const licenseName = (spdx: string): string => {
  const license = licenses.find(({ value }) => value === spdx);
  if (!license) throw new Error(`FormDriver: unknown license "${spdx}"`);
  return license.text;
};

const exactly = (text: string): RegExp =>
  new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

/** Throws if `obj` has keys outside `known`, naming them with `prefix`. */
const assertKnownKeys = (
  obj: object,
  known: readonly string[],
  prefix = "",
): void => {
  const unknown = Object.keys(obj).filter((k) => !known.includes(k));
  if (unknown.length) {
    throw new Error(
      `FormDriver: no field for ${unknown.map((k) => `"${prefix}${k}"`).join(", ")}`,
    );
  }
};

export class FormDriver {
  readonly page: Page;

  constructor(readonly editor: EditorPage) {
    this.page = editor.page;
  }

  // #region field kinds

  /** `EditorInput`, `EditorDescriptionInput`, `EditorDate`. */
  async text(name: string, value: string): Promise<void> {
    const input = this.editor.field(name);
    await input.fill(value);
    await input.blur();
  }

  /** `EditorRadio`. */
  async radio(name: string, value: string): Promise<void> {
    await this.checkRadio(`${name}-${value}`);
  }

  /** `EditorBoolean`. */
  async boolean(name: string, value: boolean | undefined): Promise<void> {
    const option = value === undefined ? "unset" : String(value);
    await this.checkRadio(`${name}-${option}`);
  }

  /**
   * `EditorMultiselect`: opens the list and clicks each option by its
   * visible text. react-widgets puts no element at `id={name}`; the input is
   * found through the listbox it controls (`{name}_listbox`).
   */
  async multiselect(
    name: string,
    values: string[],
    optionText: (value: string) => string = (v) => v,
  ): Promise<void> {
    const input = this.page.locator(`input[aria-controls="${name}_listbox"]`);
    await this.pickOptions(input, values.map(optionText));
  }

  /** `EditorSelect` (react-widgets Combobox), found by its `name`. */
  async select(name: string, optionText: string): Promise<void> {
    const input = this.page.locator(`input[name="${name}"]`);
    await input.fill(optionText);
    const listbox = this.page.locator(
      `[id="${await input.getAttribute("aria-owns")}"]`,
    );
    await listbox.getByRole("option", { name: exactly(optionText) }).click();
    await expect(input).toHaveValue(optionText);
  }

  /** `legal.license`, by SPDX identifier. */
  async license(spdx: string): Promise<void> {
    await this.select("legal.license", licenseName(spdx));
  }

  /** Adds description languages in `languages-select`, by BCP 47 tag. */
  async addLanguages(...tags: string[]): Promise<void> {
    const input = this.editor.languagesSelect.getByRole("combobox");
    await this.pickOptions(input, tags.map(languageName));
    for (const tag of tags) {
      await expect(
        this.editor.field(`description.${tag}.shortDescription`),
      ).toBeVisible();
    }
  }

  /** Clicks the remove button of a language tag in `languages-select`. */
  async removeLanguage(tag: string): Promise<void> {
    await this.editor.languagesSelect
      .getByRole("button", { name: `Remove ${languageName(tag)}` })
      .click();
  }

  /** Adds items to a chip/link list of `description.{lang}`. */
  async addToList(
    lang: Lang,
    section: ListSection,
    ...values: string[]
  ): Promise<void> {
    const block = this.languageBlock(lang);
    for (const value of values) {
      const count = await block
        .getByTestId(new RegExp(`^${section}-item-`))
        .count();
      await block.locator(`[id="description.${lang}.${section}"]`).fill(value);
      await block.getByTestId(`${section}-add`).click();
      await expect(block.getByTestId(`${section}-item-${count}`)).toBeVisible();
    }
  }

  async removeFromList(
    lang: Lang,
    section: ListSection,
    index: number,
  ): Promise<void> {
    await this.languageBlock(lang)
      .getByTestId(`${section}-remove-${index}`)
      .click();
  }

  /** Appends a row to `maintenance.{section}` and fills its inputs. */
  async addRow(
    section: RowSection,
    row: ContactData | ContractorData,
  ): Promise<void> {
    const index = await this.page
      .getByTestId(new RegExp(`^${section}-item-`))
      .count();
    await this.page.getByTestId(`${section}-add`).click();
    const item = this.page.getByTestId(`${section}-item-${index}`);
    for (const [sub, value] of Object.entries(row)) {
      if (value === undefined) continue;
      const input = item.locator(
        `[name="maintenance.${section}.${index}.${sub}"]`,
      );
      await input.fill(value);
      await input.blur();
    }
    if (section === "contacts") await this.settleContacts();
  }

  async removeRow(section: RowSection, index: number): Promise<void> {
    await this.page.getByTestId(`${section}-remove-${index}`).click();
  }

  // #endregion

  /**
   * Fills the form from a publiccode object, in form order. Starts from the
   * state of a fresh page, where `en` is the only description language.
   */
  async fill(data: FormData): Promise<void> {
    assertKnownKeys(data, [
      "publiccodeYmlVersion",
      ...TEXT_FIELDS,
      "developmentStatus",
      "softwareType",
      "categories",
      "platforms",
      "description",
      "organisation",
      "intendedAudience",
      "localisation",
      "legal",
      "maintenance",
    ]);
    if (
      data.publiccodeYmlVersion !== undefined &&
      data.publiccodeYmlVersion !== "0.7.0"
    ) {
      throw new Error(
        "FormDriver: a new form always declares publiccodeYmlVersion 0.7.0",
      );
    }

    if (data.description) await this.fillDescriptions(data.description);

    for (const field of TEXT_FIELDS) {
      const value = data[field];
      if (value !== undefined) await this.text(field, value);
    }

    if (data.developmentStatus)
      await this.radio("developmentStatus", data.developmentStatus);
    if (data.categories) await this.multiselect("categories", data.categories);
    if (data.platforms) await this.multiselect("platforms", data.platforms);
    if (data.softwareType) await this.radio("softwareType", data.softwareType);

    if (data.organisation) {
      assertKnownKeys(data.organisation, ["uri", "name"], "organisation.");
      if (data.organisation.uri)
        await this.text("organisation.uri", data.organisation.uri);
      if (data.organisation.name)
        await this.text("organisation.name", data.organisation.name);
    }

    if (data.localisation) {
      const { localisationReady, availableLanguages } = data.localisation;
      assertKnownKeys(
        data.localisation,
        ["localisationReady", "availableLanguages"],
        "localisation.",
      );
      if (localisationReady !== undefined)
        await this.boolean("localisation.localisationReady", localisationReady);
      if (availableLanguages)
        await this.multiselect(
          "localisation.availableLanguages",
          availableLanguages,
          languageName,
        );
    }

    if (data.intendedAudience) {
      const { scope, countries, unsupportedCountries } = data.intendedAudience;
      assertKnownKeys(
        data.intendedAudience,
        ["scope", "countries", "unsupportedCountries"],
        "intendedAudience.",
      );
      if (scope) await this.multiselect("intendedAudience.scope", scope);
      if (countries)
        await this.multiselect(
          "intendedAudience.countries",
          countries,
          countryName,
        );
      if (unsupportedCountries)
        await this.multiselect(
          "intendedAudience.unsupportedCountries",
          unsupportedCountries,
          countryName,
        );
    }

    if (data.legal) {
      assertKnownKeys(data.legal, ["license"], "legal.");
      if (data.legal.license) await this.license(data.legal.license);
    }

    if (data.maintenance) {
      const { type, contacts, contractors } = data.maintenance;
      assertKnownKeys(
        data.maintenance,
        ["type", "contacts", "contractors"],
        "maintenance.",
      );
      if (type) await this.radio("maintenance.type", type);
      for (const contact of contacts ?? [])
        await this.addRow("contacts", contact);
      for (const contractor of contractors ?? [])
        await this.addRow("contractors", contractor);
    }
  }

  private async fillDescriptions(
    descriptions: Record<Lang, DescriptionData>,
  ): Promise<void> {
    const tags = Object.keys(descriptions);
    const toAdd = tags.filter((tag) => tag !== UI_LOCALE);
    if (toAdd.length) await this.addLanguages(...toAdd);
    // `en` is preselected and the last language cannot be removed, so it is
    // removed only once another language is there.
    if (!tags.includes(UI_LOCALE)) await this.removeLanguage(UI_LOCALE);

    for (const [lang, description] of Object.entries(descriptions)) {
      assertKnownKeys(
        description,
        [...DESCRIPTION_TEXT_FIELDS, ...LIST_SECTIONS],
        `description.${lang}.`,
      );
      for (const field of DESCRIPTION_TEXT_FIELDS) {
        const value = description[field];
        if (value !== undefined)
          await this.text(`description.${lang}.${field}`, value);
      }
      for (const section of LIST_SECTIONS) {
        const values = description[section];
        if (values?.length) await this.addToList(lang, section, ...values);
      }
    }
  }

  /**
   * Bootstrap Italia styles radios through their label, which covers the
   * input and intercepts the pointer, so the label is what a user clicks.
   */
  private async checkRadio(id: string): Promise<void> {
    await this.page.locator(`label[for="${id}"]`).click();
    await expect(this.page.locator(`[id="${id}"]`)).toBeChecked();
  }

  /** The block of fields of one description language. */
  languageBlock(lang: Lang): Locator {
    return this.page.locator(".languages").filter({
      has: this.editor.field(`description.${lang}.shortDescription`),
    });
  }

  /** Opens a react-widgets list and clicks the given options, then closes it. */
  private async pickOptions(input: Locator, texts: string[]): Promise<void> {
    const listbox = this.page.locator(
      `[id="${await input.getAttribute("aria-controls")}"]`,
    );
    for (const text of texts) {
      await input.click();
      await listbox.getByRole("option", { name: exactly(text) }).click();
    }
    await input.press("Escape");
  }

  private async settleContacts(): Promise<void> {
    await this.page.waitForTimeout(CONTACTS_DEBOUNCE_MS);
  }
}
