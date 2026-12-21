import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parserVersionFromGoMod } from "./parserVersion.ts";

// The e2e conformance tests run the NoNetwork fixtures of libpubliccode
// against the WASM validator, which embeds the parser version in src/wasm/go.mod.
// Fixtures from another version have other expected results, so a parser bump
// (Dependabot included) must refresh them: `npm run e2e:fixtures`, see
// CONTRIBUTING.md. This test is what makes a forgotten refresh fail the PR.
const ROOT = join(__dirname, "..");
const goMod = readFileSync(join(ROOT, "src/wasm/go.mod"), "utf8");
const source = JSON.parse(
  readFileSync(join(ROOT, "e2e/fixtures/SOURCE.json"), "utf8"),
);

describe("vendored libpubliccode fixtures", () => {
  it("come from libpubliccode at a resolved commit", () => {
    expect(source.repo).toBe("publiccodeyml/libpubliccode");
    expect(source.commit).toMatch(/^[0-9a-f]{40}$/);
  });

  it("are pinned to the parser version compiled into the WASM", () => {
    expect(source.ref).toBe(parserVersionFromGoMod(goMod));
  });
});
