import { PARSER_LATEST } from "publiccode-schema";
import { publiccodeYml } from "../../../package.json";
import { formSchemaFor } from "../lib/formSchema";
import { isMinorThanLatest, toSemVerObject } from "../semver";
import { latestVersion, setLatestVersionFor } from "./latestVersion";
import { getPubliccodeYmlVersionList } from "./publiccode-yml-version";

describe("latest publiccode.yml version", () => {
  afterEach(() => setLatestVersionFor("wasm"));

  it("is package.json's with the default WASM validator", () => {
    const { latestVersion: declared } = publiccodeYml;
    expect(latestVersion()).toBe(declared);
    expect(getPubliccodeYmlVersionList("")).toEqual([
      { text: `Latest (${declared})`, value: declared },
    ]);
    expect(isMinorThanLatest(toSemVerObject(declared))).toBe(false);
    expect(formSchemaFor().version).toBe(declared);
  });

  it("is the library's PARSER_LATEST with the Ajv validator", () => {
    setLatestVersionFor("ajv");
    expect(latestVersion()).toBe(PARSER_LATEST);
    expect(getPubliccodeYmlVersionList("")).toEqual([
      { text: `Latest (${PARSER_LATEST})`, value: PARSER_LATEST },
    ]);
    expect(isMinorThanLatest(toSemVerObject("0.7.0"))).toBe(true);
    expect(formSchemaFor().version).toBe(PARSER_LATEST);
  });
});
