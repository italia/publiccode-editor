// Shared by scripts/fetchFixtures.ts and scripts/fixtures-source.spec.ts, so that both
// read the libpubliccode version out of src/wasm/go.mod the same way.

export const PARSER_MODULE = "github.com/publiccodeyml/libpubliccode";

/** Returns the libpubliccode version (e.g. "v5.5.1") required in a go.mod. */
export function parserVersionFromGoMod(goMod: string): string {
  const match = goMod.match(
    /github\.com\/publiccodeyml\/libpubliccode\/v\d+\s+(v\S+)/,
  );
  if (!match) {
    throw new Error(`${PARSER_MODULE} not found in go.mod`);
  }
  return match[1];
}
