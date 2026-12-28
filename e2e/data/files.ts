import { readFileSync } from "node:fs";

// Sample publiccode.yml files for the import specs (spec §6.2–6.5). They are
// plain files, so the URL and GitLab specs can serve the same bytes through
// `page.route`.

export type SampleFile =
  | "valid"
  | "with-warnings"
  | "invalid"
  | "malformed"
  | "utf8"
  | "with-italy";

/** What `setInputFiles` takes for an in-memory file. */
export interface FilePayload {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

/** The raw bytes of a sample file. */
export const sampleBuffer = (sample: SampleFile): Buffer =>
  readFileSync(new URL(`./${sample}.yml`, import.meta.url));

/**
 * A sample file as the browser would upload it. Pass `mimeType: ""` for a
 * system that maps no MIME type to `.yml` (see `EditorPage.importFile`).
 */
export const sampleFile = (
  sample: SampleFile,
  mimeType = "application/yaml",
): FilePayload => ({
  name: "publiccode.yml",
  mimeType,
  buffer: sampleBuffer(sample),
});

/** `data-key`s of the parser warnings `with-warnings.yml` produces. */
export const WITH_WARNINGS_KEYS = [
  "description.en.genericName",
  "legal.authorsFile",
];

/**
 * Keys of the parser errors `invalid.yml` produces after Validate, each shown
 * on its form field: the missing `url`, the invalid `landingURL` and the
 * `shortDescription` longer than 150 characters. The missing `url` also
 * produces an error without a key ("no baseURL set ..."), listed in the
 * notification instead.
 */
export const INVALID_FIELD_KEYS = [
  "url",
  "landingURL",
  "description.en.shortDescription",
];
