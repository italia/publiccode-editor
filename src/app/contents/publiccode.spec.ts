import { isSupportedByParser } from "publiccode-schema";
import packageJson from "../../../package.json";
import { formSchemaFor } from "../lib/formSchema";

// publiccodeYml.latestVersion in package.json is both the version the editor
// uses with the WASM validator (latestVersion.ts) and the one the release
// workflow builds the optional `publiccode-x.y.z` tag from. These tests make a bad
// value fail on the pull request instead of halfway through a release.
describe("supported publiccode.yml standard version", () => {
  const { latestVersion } = packageJson.publiccodeYml;

  it("is declared in package.json in the x.y.z form the release tag needs", () => {
    expect(latestVersion).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("is a version the parser accepts and the form has a schema for", () => {
    expect(isSupportedByParser(latestVersion)).toBe(true);
    expect(formSchemaFor(latestVersion).version).toBe(latestVersion);
  });
});
