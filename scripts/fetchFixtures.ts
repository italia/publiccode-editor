// Vendors the NoNetwork test fixtures of publiccode-parser-go into e2e/fixtures/,
// pinned to the parser version compiled into the WASM validator (src/wasm/go.mod).
//
//   npm run e2e:fixtures                      # ref read from src/wasm/go.mod
//   npm run e2e:fixtures -- --ref v5.4.4      # explicit ref
//   npm run e2e:fixtures -- --repo owner/name # fork
//
// Needs git and network access, no authentication. Writes only under e2e/fixtures/.
// CI never runs it: the output is committed.

import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { parserVersionFromGoMod } from "./parserVersion.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const GO_MOD = join(ROOT, "src/wasm/go.mod");
const OUT = join(ROOT, "e2e/fixtures");
const TESTDATA = "testdata/v0";

// Directories of the parser's _NoNetwork tests, copied whole (assets/ included)
// so the layout stays identical to the source tree.
const FIXTURE_DIRS = [
  `${TESTDATA}/valid/no-network`, // TestValidTestcasesV0_NoNetwork
  `${TESTDATA}/invalid/no-network`, // TestInvalidTestcasesV0_NoNetwork
  `${TESTDATA}/valid_with_warnings/no-network`, // TestValidWithWarningTestcasesV0_NoNetwork
];

interface Source {
  repo: string;
  ref: string;
  commit: string;
  fetchedAt: string;
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

function readSource(): Source | undefined {
  const file = join(OUT, "SOURCE.json");
  return existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8")) as Source)
    : undefined;
}

function notice(repo: string, ref: string, commit: string): string {
  return `# Vendored test fixtures

The files under \`testdata/\` come from
[${repo}](https://github.com/${repo}), at \`${ref}\`
(commit \`${commit}\`), unmodified, keeping the source tree layout.

They are the fixtures of the parser's \`_NoNetwork\` tests:

${FIXTURE_DIRS.map((d) => `- \`${d}/\``).join("\n")}

Copyright the ${repo} authors. They are licensed under the
European Union Public Licence v. 1.2 (EUPL-1.2): see \`LICENSE.EUPL-1.2\`.

Do not edit these files by hand: regenerate them with \`npm run e2e:fixtures\`
(see CONTRIBUTING.md). \`SOURCE.json\` records the origin.
`;
}

function main() {
  const { values } = parseArgs({
    options: {
      repo: { type: "string", default: "italia/publiccode-parser-go" },
      ref: { type: "string" },
    },
  });
  const repo = values.repo!;
  const ref = values.ref ?? parserVersionFromGoMod(readFileSync(GO_MOD, "utf8"));

  const tmp = mkdtempSync(join(tmpdir(), "publiccode-fixtures-"));
  try {
    console.log(`Fetching ${repo}@${ref}...`);
    git(
      tmp,
      "-c",
      "advice.detachedHead=false",
      "clone",
      "--quiet",
      "--depth",
      "1",
      "--branch",
      ref,
      "--filter=blob:none",
      "--sparse",
      `https://github.com/${repo}.git`,
      "src",
    );
    const src = join(tmp, "src");
    git(
      src,
      "sparse-checkout",
      "set",
      "--no-cone",
      "/LICENSE",
      ...FIXTURE_DIRS.map((d) => `/${d}/`),
    );
    const commit = git(src, "rev-parse", "HEAD");

    for (const dir of FIXTURE_DIRS) {
      if (!existsSync(join(src, dir))) {
        throw new Error(`${dir} not found in ${repo}@${ref}`);
      }
    }

    // Only touch e2e/fixtures/ once the clone has succeeded.
    rmSync(join(OUT, TESTDATA), { recursive: true, force: true });
    for (const dir of FIXTURE_DIRS) {
      mkdirSync(dirname(join(OUT, dir)), { recursive: true });
      cpSync(join(src, dir), join(OUT, dir), { recursive: true });
    }
    cpSync(join(src, "LICENSE"), join(OUT, "LICENSE.EUPL-1.2"));
    writeFileSync(join(OUT, "NOTICE.md"), notice(repo, ref, commit));

    // Keep fetchedAt when nothing changed, so a rerun is a no-op.
    const previous = readSource();
    const unchanged =
      previous?.repo === repo &&
      previous.ref === ref &&
      previous.commit === commit;
    const source: Source = {
      repo,
      ref,
      commit,
      fetchedAt: unchanged ? previous.fetchedAt : new Date().toISOString(),
    };
    writeFileSync(
      join(OUT, "SOURCE.json"),
      `${JSON.stringify(source, null, 2)}\n`,
    );

    console.log(`Wrote e2e/fixtures/ from ${repo}@${ref} (${commit}).`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
