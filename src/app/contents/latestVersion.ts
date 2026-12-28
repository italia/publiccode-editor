// The publiccode.yml version the editor creates files with and upgrades to.
// It depends on the validator: the default WASM validator (libpubliccode)
// accepts up to PARSER_LATEST, the Ajv validator of publiccode-schema up to
// LATEST_SUPPORTED. Both are 0.8.0 now, but the library can support a version
// of the standard before the parser does.
//
// Set once at startup by lib/initSections.ts (imported first by main.tsx),
// from VITE_VALIDATOR; it stays PARSER_LATEST in the tests, which can't load
// contents/constants.ts (import.meta). Read it at runtime with latestVersion().
import { LATEST_SUPPORTED, PARSER_LATEST } from "publiccode-schema";

let latest: string = PARSER_LATEST;

export const latestVersion = () => latest;

export const setLatestVersionFor = (validator: string) => {
  latest = validator === "ajv" ? LATEST_SUPPORTED : PARSER_LATEST;
};
