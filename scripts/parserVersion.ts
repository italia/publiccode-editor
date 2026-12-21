// Shared by scripts/fetchFixtures.ts and scripts/fixtures-source.spec.ts, so that both
// read the publiccode-parser-go version out of src/wasm/go.mod the same way.

export const PARSER_MODULE = "github.com/italia/publiccode-parser-go";

/** Returns the publiccode-parser-go version (e.g. "v5.4.3") required in a go.mod. */
export function parserVersionFromGoMod(goMod: string): string {
  const match = goMod.match(
    /github\.com\/italia\/publiccode-parser-go\/v\d+\s+(v\S+)/,
  );
  if (!match) {
    throw new Error(`${PARSER_MODULE} not found in go.mod`);
  }
  return match[1];
}
