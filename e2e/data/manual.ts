import type {
  ContactData,
  ContractorData,
  FormData,
} from "../support/form-driver";

// Hand-written data for e2e/specs/usecases/manual.spec.ts (spec §6.1).

const longDescription = (lang: string): string =>
  lang === "it"
    ? "Sample Editor è un'applicazione di esempio usata dai test end-to-end " +
      "del publiccode-editor. Permette di gestire pratiche amministrative, " +
      "tracciarne lo stato e pubblicare i dati aperti che ne derivano."
    : "Sample Editor is a sample application used by the end-to-end tests of " +
      "publiccode-editor. It lets public administrations manage paperwork, " +
      "track its status and publish the resulting open data.";

/** Filled in one step each; the features are added and removed separately. */
export const FULL_FORM: FormData = {
  name: "Sample Editor",
  url: "https://github.com/example/sample-editor.git",
  description: {
    en: {
      shortDescription: "Sample application to manage paperwork",
      longDescription: longDescription("en"),
      screenshots: ["screenshots/home.png", "screenshots/list.png"],
      videos: ["https://www.youtube.com/watch?v=aaaaaaaaaaa"],
      awards: ["Sample Award 2026"],
    },
    it: {
      shortDescription: "Applicazione di esempio per gestire pratiche",
      longDescription: longDescription("it"),
      // `features` is required in every language.
      features: ["Gestione delle pratiche"],
    },
  },
  developmentStatus: "stable",
  platforms: ["web", "linux"],
  softwareType: "standalone/web",
  localisation: {
    localisationReady: true,
    availableLanguages: ["en", "it"],
  },
  legal: { license: "AGPL-3.0-or-later" },
  maintenance: { type: "internal" },
};

/** Added to `description.en.features`; the one at REMOVED_FEATURE is then removed. */
export const FEATURES = [
  "Manage paperwork",
  "Track status",
  "Publish open data",
];
export const REMOVED_FEATURE = 1;

/** Added to `maintenance.contacts`; the one at REMOVED_CONTACT is then removed. */
export const CONTACTS: ContactData[] = [
  { name: "Ada Lovelace", email: "ada@example.org" },
  { name: "Grace Hopper", email: "grace@example.org", phone: "+39 06 0000000" },
];
export const REMOVED_CONTACT = 0;

/** The preview of the full scenario, parsed. */
export const FULL_EXPECTED = {
  publiccodeYmlVersion: "0.7.0",
  name: FULL_FORM.name,
  url: FULL_FORM.url,
  platforms: FULL_FORM.platforms,
  developmentStatus: "stable",
  softwareType: "standalone/web",
  description: {
    en: {
      ...FULL_FORM.description!.en,
      features: FEATURES.filter((_, i) => i !== REMOVED_FEATURE),
    },
    it: FULL_FORM.description!.it,
  },
  legal: FULL_FORM.legal,
  maintenance: {
    type: "internal",
    contacts: CONTACTS.filter((_, i) => i !== REMOVED_CONTACT),
  },
  localisation: FULL_FORM.localisation,
};

/** Contract variant: the minimal valid form, then `maintenance.type = contract`. */
export const CONTRACT_FORM: FormData = {
  name: FULL_FORM.name,
  url: FULL_FORM.url,
  description: {
    en: {
      shortDescription: FULL_FORM.description!.en.shortDescription,
      longDescription: longDescription("en"),
      features: ["Manage paperwork"],
    },
  },
  developmentStatus: "stable",
  platforms: ["web"],
  softwareType: "standalone/web",
  localisation: { localisationReady: false, availableLanguages: ["en"] },
  legal: { license: "AGPL-3.0-or-later" },
};

/** The smallest form Generate accepts: no maintenance contacts or contractors. */
export const MINIMAL_FORM: FormData = {
  ...CONTRACT_FORM,
  maintenance: { type: "none" },
};

export const CONTRACTOR: ContractorData = {
  name: "Example Contractor S.p.A.",
  until: "2030-12-31",
  website: "https://contractor.example.org",
};

/** Required fields whose error is shown next to the field on an empty form. */
export const REQUIRED_FIELDS = [
  "name",
  "url",
  "developmentStatus",
  "softwareType",
  "platforms",
  "legal.license",
];
