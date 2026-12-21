import i18n from "i18next";
import { formatLanguageLabel, getSupportedLanguages } from ".";

// The real module reads import.meta.env, which Jest cannot parse
jest.mock("../app/contents/constants", () => ({ FALLBACK_LANGUAGE: "en" }));

describe("formatLanguageLabel", () => {
  afterEach(() => i18n.changeLanguage("en"));

  it.each(["en", "it", "de"])(
    "names each supported language in the language itself when the UI is in %s",
    async (uiLanguage) => {
      await i18n.changeLanguage(uiLanguage);

      const labels = Object.fromEntries(
        getSupportedLanguages().map((l) => [l, formatLanguageLabel(l)]),
      );

      expect(labels).toEqual({
        it: "Italiano",
        en: "English",
        fr: "Français",
        de: "Deutsch",
        nl: "Nederlands",
      });
    },
  );
});
