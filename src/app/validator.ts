import { countries, deprecations } from "publiccode-schema";
import { VALIDATOR } from "./contents/constants";
import { latestVersion } from "./contents/latestVersion";
import { deprecationMessage } from "./lib/deprecationMessages";
import { experimentalBooleanKeys, experimentalPackages } from "./lib/sections";
import type { Result } from "./validator/wasm";

interface ValidatorParams {
  publiccode: string;
  // The object `publiccode` was serialized from: the Ajv validator checks it
  // directly instead of parsing the YAML back.
  data?: unknown;
  branch?: string;
  baseURL?: string;
}

const parse = async (publiccode: string) => {
  const YAML = await import("yaml");
  return YAML.parse(publiccode) as unknown;
};

// Deprecations from publiccode-json-schema, in the user's language: the ones
// the parser reports too get the translated message on the parser's warning
// (same key); the others (the Italian section in favour of
// `supports`) are added.
function addDeprecations(result: Result, data: unknown): Result {
  // Only up to the version the editor works with: 0.8.0's don't apply to 0.7.0.
  const found = deprecations(data, { countries, upTo: latestVersion() });
  const reported = new Map(
    found.filter((d) => d.parser).map((d) => [d.key, d]),
  );

  const warnings = result.warnings.map((w) => {
    const d = reported.get(w.key);
    return d ? { ...w, description: deprecationMessage(d) } : w;
  });
  const extra = found
    .filter((d) => !d.parser)
    .map((d) => ({
      key: d.key,
      description: deprecationMessage(d),
      line: 0,
      column: 0,
    }));

  return { ...result, warnings: [...warnings, ...extra] };
}

// VITE_VALIDATOR picks the implementation: "wasm" (libpubliccode
// compiled to WebAssembly, the default) or "ajv" (the JSON Schema validator of
// the publiccode-schema package, with the enabled experimental sections). Each
// one is loaded only when selected, so the Ajv build doesn't download main.wasm.
// The WASM one starts loading with the app, not at the first validation:
// main.wasm is large, and the e2e tests wait for IsPublicCodeYmlValid on load.
const wasm = VALIDATOR === "ajv" ? undefined : import("./validator/wasm");

export const validator = async ({
  publiccode,
  data,
  branch,
  baseURL,
}: ValidatorParams): Promise<Result> => {
  if (VALIDATOR === "ajv") {
    const [{ validate }, input] = await Promise.all([
      import("publiccode-schema/validator"),
      data === undefined ? parse(publiccode) : Promise.resolve(data),
    ]);
    const result = validate(input, {
      countries: experimentalPackages(),
      booleanKeys: experimentalBooleanKeys(),
    });

    return addDeprecations(result as Result, input);
  }

  const { validateWasm } = await (wasm ?? import("./validator/wasm"));
  const [result, input] = await Promise.all([
    validateWasm({ publiccode, branch, baseURL }),
    data === undefined ? parse(publiccode) : Promise.resolve(data),
  ]);

  return addDeprecations(result, input);
};
