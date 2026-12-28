// The publiccode.yml version the editor creates files with and upgrades to.
// It depends on the validator: with the default WASM validator
// (publiccode-parser-go, up to 0.7.0) it's publiccodeYml.latestVersion in package.json, which the release workflow
// reads too; with the Ajv validator it's publiccode-schema's PARSER_LATEST.
//
// Set once at startup by lib/initSections.ts (imported first by main.tsx),
// from VITE_VALIDATOR; it stays package.json's in the tests, which can't load
// contents/constants.ts (import.meta). Read it at runtime with latestVersion().
import { PARSER_LATEST } from "publiccode-schema";
// A named import, so that the bundle gets this field and not all of package.json.
import { publiccodeYml } from "../../../package.json";

let latest: string = publiccodeYml.latestVersion;

export const latestVersion = () => latest;

export const setLatestVersionFor = (validator: string) => {
  latest = validator === "ajv" ? PARSER_LATEST : publiccodeYml.latestVersion;
};
