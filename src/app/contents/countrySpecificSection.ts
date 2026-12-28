import { experimentalPackages } from "../lib/sections";
import type { CountrySection } from "../lib/store";

const BUILTIN = ["none", "all", "italy"] as CountrySection[];

// The built-in sections plus the enabled experimental ones (lib/sections.ts).
const known = (): CountrySection[] => [
  ...BUILTIN,
  ...experimentalPackages().map((c) => c.id),
];

export const parse = (input: string): CountrySection[] => {
  const splitted = input?.split(",")?.map((s) => s.trim());

  const sections: CountrySection[] = [];
  splitted.forEach((s) => {
    if (!known().includes(s as CountrySection)) {
      console.warn(`Unknown Country specific section: ${s}`);
      return;
    }

    sections.push(s as CountrySection);
  });

  return sections;
};

export const isVisible = (
  config: CountrySection[],
  country: CountrySection,
): boolean => {
  if (config.includes("all")) return true;
  if (config.includes("none")) return false;

  return config.includes(country);
};

const isSection = (value: string | null): value is CountrySection =>
  value !== null && known().includes(value);

/**
 * The sections to show at startup: the `countrySpecific` query param when it
 * is a known section (`none` included), otherwise the build default
 * (`VITE_DEFAULT_COUNTRY_SECTIONS`).
 */
export const initialSections = (
  param: string | null,
  defaults: string,
): CountrySection[] => (isSection(param) ? [param] : parse(defaults));

/**
 * The `countrySpecific` query param to write for `value`: none (null) when it
 * is the build default, since the default applies anyway; `value` otherwise,
 * so that a choice different from the default survives a reload.
 */
export const queryParamFor = (
  value: CountrySection,
  defaults: string,
): CountrySection | null =>
  value === (parse(defaults)[0] ?? "none") ? null : value;
