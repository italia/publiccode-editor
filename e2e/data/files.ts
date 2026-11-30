import { readFileSync } from "node:fs";

// Sample publiccode.yml files for the import specs (spec §6.2–6.5). They are
// plain files, so the URL and GitLab specs can serve the same bytes through
// `page.route`.

export type SampleFile = "valid" | "with-warnings" | "malformed" | "utf8";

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
