// Shared by scripts/fetchFixtures.ts and scripts/fixtures-source.spec.ts, so that both
// read the parser version out of src/wasm/go.mod the same way.
//
// The parser is publiccode-parser-go up to 5.4.x (publiccode.yml 0.7) and its
// successor libpubliccode from 5.5.0 (publiccode.yml 0.8): same repository, renamed,
// with the same tags.

/** Returns the parser version (e.g. "v5.4.3") required in a go.mod. */
export function parserVersionFromGoMod(goMod: string): string {
  const match = goMod.match(
    /github\.com\/(?:italia\/publiccode-parser-go|publiccodeyml\/libpubliccode)\/v\d+\s+(v\S+)/,
  );
  if (!match) {
    throw new Error("publiccode parser not found in go.mod");
  }
  return match[1];
}
