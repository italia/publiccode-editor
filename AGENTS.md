# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

## What this is

A static React/TypeScript web app that helps users create and validate `publiccode.yml`
files (the metadata standard used by Italian public administration for open source
software, see https://github.com/publiccodeyml/publiccode.yml). Users fill out a form
(left panel) which generates YAML in real time (right panel), or they import an
existing `publiccode.yml` (file upload, URL, or GitLab repo URL) to validate/fix it.

## Commands

```sh
npm ci                  # install deps
npm run build:licenses  # generate src/generated/licenses.json (required before first dev/build)
npm run build:wasm      # compile src/wasm/main.go to public/main.wasm (requires Go installed)
npm run dev             # vite dev server on :3000 (predev builds the WASM unless VITE_VALIDATOR=ajv)
npm run build           # tsc -b && vite build (prebuild: the WASM unless VITE_VALIDATOR=ajv,
                        # then build:licenses)
npm run lint            # eslint .
npm run format          # prettier --write 'src/**/*.{ts,tsx,scss,css,json}'
npm run test            # jest --passWithNoTests
npm run preview         # vite preview of the production build
npm run parity          # compare the WASM and Ajv validators on the parser's testdata
                        # (needs ../libpubliccode)

npx jest src/app/publiccode-adapter.spec.ts   # run a single test file
npx jest -t "test name"                       # run a single test by name
```

## Constraints

- Building/running requires **Go** (1.26.0) on PATH in addition to Node 24, because the
  `publiccode.yml` schema validator is a Go library compiled to WebAssembly
  (`src/wasm/main.go`, using `github.com/italia/publiccode-parser-go/v5`, pinned to
  5.4.3, the last release that stops at publiccode.yml 0.7; its successor is
  libpubliccode). If Go isn't available, `npm run dev`/`build` will fail at
  the WASM step. With
  `VITE_VALIDATOR=ajv` (environment or `.env*`, resolved like Vite does by
  `scripts/buildWasm.ts --if-needed`) the WASM isn't built and Go isn't needed.
- Tests are colocated `*.spec.ts` files next to the code they cover (mostly the pure
  helpers in `src/app/`: adapter, serializer, linter's `remove-empty`, `semver`,
  URL/YAML utils). There is no single-test-runner shortcut; use normal Jest CLI flags,
  e.g. `npx jest src/app/publiccode-adapter.spec.ts` or `npx jest -t "test name"`.
- Jest is configured inline in `package.json` (uses `@swc/jest` for ts/tsx transform;
  CSS/image imports and `worker-loader!` imports are mocked via `src/__mocks__/`).
- `src/generated/licenses.json` is gitignored: `prebuild` regenerates it from `spdx.org`
  on every build (`scripts/genLicenseList.ts`); before the first `npm run dev`, run
  `npm run build:licenses`. `src/generated/providers-oembed.json` is committed and
  not touched by the build; refresh it by hand with `npm run build:providers-oembed`
  (`scripts/getProvidersOembed.ts`). If either is missing, imports of it will fail.
- `e2e/fixtures/` holds the NoNetwork test fixtures of the parser, vendored
  and committed, pinned to the parser version in `src/wasm/go.mod`. Never edit them by
  hand: regenerate with `npm run e2e:fixtures` (`scripts/fetchFixtures.ts`).
  `scripts/fixtures-source.spec.ts` fails while `e2e/fixtures/SOURCE.json` and `go.mod`
  disagree, so a parser bump must refresh them (procedure in `CONTRIBUTING.md`).
- Config comes from Vite env vars (`.env`, see `.env-example`), all read once and
  re-exported from `src/app/contents/constants.ts` — don't sprinkle `import.meta.env`
  through the app, add to that module. Notable ones: `VITE_DEFAULT_COUNTRY_SECTIONS`
  (`none`/`all`/`italy`), `VITE_DEFAULT_COUNTRY`, `VITE_FALLBACK_LANGUAGE` (default `en`),
  `VITE_VALIDATOR_URL`/`VITE_VALIDATOR_REMOTE_URL`, `VITE_ELASTIC_URL`,
  `VITE_REPOSITORY` (header "Source code" link) and `VITE_SAMPLE_YAML_URL` (placeholder
  of the import-from-URL field); both default to the italia/publiccode-editor repo.
  `VITE_VALIDATOR` (`wasm`/`ajv`) picks the validator, `VITE_EXPERIMENTAL_SECTIONS`
  the experimental sections (see below).
- publiccode-json-schema is a dependency, the npm package `publiccode-schema`: its
  runtime library (versions, deprecations and upgrades, country packages with their
  translations), its Ajv validator (`publiccode-schema/validator`) and one form schema
  per version of the standard (`publiccode-schema/data/form-schema/…`). Change them
  there and bump the dependency; to try local changes, `npm link` the package. It's
  ESM only: Jest maps its two entrypoints to `dist/` and transforms them
  (`moduleNameMapper`, `transformIgnorePatterns` in `package.json`).
- The Go WASM side is a separate module wired through the root `go.work`
  (`use ./src/wasm`).

## Architecture

### Data flow

1. **Import** (optional) — user provides a `publiccode.yml` via file upload, a direct
   URL, or a GitLab repo URL. Handled by `src/app/importers/{file,standard,gitlab}.importer.ts`
   (GitLab import goes through `gitlab-url-adapter.ts` to turn a web URL into a GitLab
   API call and base64-decode the response), then parsed as YAML.
2. **Adapt** — `src/app/publiccode-adapter.ts` normalizes imported data into the shape
   the form/store expect: migrates deprecated fields (e.g. `riuso.codiceIPA` →
   `organisation.uri`), dedupes `usedBy`/screenshots/features, normalizes dates to
   ISO `YYYY-MM-DD`, and reshapes the `maintenance` block based on `maintenance.type`.
3. **Edit** — `src/app/components/Editor.tsx` plus the field-specific `Editor*.tsx`
   components (`EditorInput`, `EditorSelect`, `EditorMultiselect`, `EditorBoolean`,
   `EditorRadio`, `EditorDate`, `EditorAwards`, `EditorContacts`, `EditorContractors`,
   `EditorFeatures`, `EditorFundedBy`, `EditorScreenshots`, `EditorVideos`,
   `EditorUsedBy`, etc.) drive a React Hook Form bound to the publiccode schema
   defined in `src/app/contents/publiccode.ts`. Which keys exist in the declared
   `publiccodeYmlVersion` and which are deprecated in it come from the
   library's form schemas (`src/app/lib/formSchema.ts`: `hasField`, `isDeprecated`); the
   linter uses the same to drop keys the version doesn't have. Static option lists/enums live in
   `src/app/contents/` (`categories.ts`, `scopes.ts`, `platforms.ts`,
   `developmentStatus.ts`, `maintenanceTypes.ts`, `mime-types.ts`,
   `countrySpecificSection.ts`, etc.). `EditorVideos` resolves pasted video URLs
   through the oEmbed layer in `src/app/oembed/` (provider list built into
   `src/generated/providers-oembed.json`).
4. **Lint** — `src/app/linter/index.ts` (+ `remove-empty.ts`) cleans up the form data
   before serialization: filters invalid categories, sorts structured arrays, drops
   empty funding entries, handles the Italy-specific section
   (`conforme`/`piattaforme`/`riuso`), and strips empty fields recursively.
5. **Validate** — `src/app/validator.ts` picks the implementation from
   `VITE_VALIDATOR` and lazy-loads it: `wasm` (default, `src/app/validator/wasm.ts`)
   loads the Go-built WASM module (`public/main.wasm`, plus Go's `wasm_exec.js`, which it
   injects itself: it isn't in `index.html`) and calls the
   global `IsPublicCodeYmlValid` function it exposes; `ajv` (experimental,
   `publiccode-schema/validator`) validates the object `getYaml()` serializes against the
   JSON Schema from publiccode-json-schema (custom formats, warnings and the parser's
   code checks), with the enabled experimental sections. Both return the same errors/warnings shape, displayed
   in `WarningBox`; `validator.ts` adds the deprecations the parser doesn't report
   (publiccode.yml 0.8.0, the Italian section) from the library, and shows
   all deprecation messages in the user's language (`lib/deprecationMessages.ts`,
   translations from the library's `locales()`).
   When an imported file has something to migrate, the editor shows an "update to the
   latest version" button: it runs the library's `upgrade()` on the form values in
   their YAML shape (`toYamlObject`/`fromYamlObject`), without the fixes that drop
   information, and re-imports the result.
6. **Preview/Export** — `src/app/components/YamlPreview.tsx` renders the live YAML
   output and supports copy/download; `UploadPanel.tsx` is the import-side UI.

### State management

Global state is a handful of small Zustand stores in `src/app/lib/store.ts`, several
persisted to localStorage via the `persist` middleware:
- `useYamlStore` — the current YAML string and whether it was imported (persisted).
- `useLanguagesStore` — active translation languages for multi-language fields.
- `useWarningStore` — current validation warnings (persisted).
- `useCountryStore` — which country-specific section(s) are shown (`none`/`all`/`italy`),
  synced to the `countrySpecific` query param.
- `useITCountrySpecific` — toggle for showing the Italy country-extension version (persisted).
- `useQueryParamsStore` — small helper for reading/writing URL query params.

### App shell

`src/app/App.tsx` is the root component: a resizable two-panel layout
(`react-resizable-panels`) with the `Editor` on the left and `WarningBox` +
`YamlPreview` on the right, collapsing to a stacked mobile layout
(`useIsMobile` in `src/app/lib/utils.ts`). `Head.tsx` holds top nav and opens
`SettingsPanel.tsx`. UI is built on Bootstrap Italia + Design React Kit (the Italian
public-sector design system) rather than a generic component library.

### i18n

`src/i18n/index.ts` configures i18next/react-i18next for 5 UI languages
(`it`, `en`, `fr`, `de`, `nl`) with detection order: querystring (`?lang=`) →
navigator → localStorage. Translation JSON lives in `src/i18n/locales/`; the country packages' own
translations (from the library) are merged in, with the editor's strings winning.

### Country sections

Country packages come from publiccode-json-schema, identified by
ISO 3166-1 alpha-3 ids (`ita`). The standard `IT:` section (package `ita`) has
its hand-written UI in `Editor.tsx`. Experimental sections (a package's own,
keyed by its id, e.g. `nld:`) are enabled with `VITE_EXPERIMENTAL_SECTIONS=nld`
and only with `VITE_VALIDATOR=ajv`, since the Go parser rejects them:
`src/app/lib/initSections.ts` (imported first by `main.tsx`) registers them in
`src/app/lib/sections.ts`, which the Ajv validator (schema + boolean keys), the
linter (keeps the section), the settings panel and the country store read.
`EditorExperimentalSections` builds their fields from the package's form schema
with the existing field components (booleans, inputs, selects, dates; lists
aren't supported yet). Labels come from the package's own translations
(`countries.<id>.name`, `publiccodeyml.<key>.<path>`).

### WASM validator boundary

`src/wasm/main.go` is a separate Go module (build-tagged `js && wasm`) that wraps
`publiccode-parser-go` and exposes one JS-callable function,
`IsPublicCodeYmlValid(yaml, branch, baseUrl)`, returning a Promise that resolves to
JSON containing the parsed publiccode object, parser errors/warnings, and detected
schema version. Treat `src/wasm/main.go` and `src/app/validator.ts` as the two halves
of one boundary — changes to the Go function's signature or return shape must be
mirrored in `validator.ts`'s JS-side typing/parsing.

## CI

`.github/workflows/test.yml` runs `npm ci` → `npm run build` → `npm run lint` →
`npm run test` → `npm run e2e`, on Node 24 + Go 1.26.0.
`.github/workflows/publiccode-validation.yml` validates this repo's own `publiccode.yml`.
Both run on pull requests, on pushes to `main`, and by hand (`workflow_dispatch`); a push
to a PR branch triggers them only once, via `pull_request`.
`.github/workflows/deploy.yml` builds and publishes `dist/` to GitHub Pages on push to
`main` — this is a rolling deploy, unrelated to releases.

## Releases

Releases are cut with release-please and are **started by hand**; a push to `main` never
opens a release PR. `.github/workflows/release.yml` has two jobs: `release-pr`
(`workflow_dispatch`) opens the PR that bumps `package.json`, `package-lock.json`,
`publiccode.yml` and `CHANGELOG.md`; `release` (on the release PR being closed) tags
`vX.Y.Z` and publishes the GitHub release. `RELEASE.md` is the human-facing procedure —
read it before touching any of this.

Two couplings are easy to break by accident:

- `publiccode.yml` carries `# x-release-please-version` and `# x-release-please-date`
  comments on `softwareVersion` and `releaseDate`. They are how release-please finds those
  fields (`extra-files` in `release-please-config.json`); dropping them silently stops the
  bump.
- `publiccodeYml.latestVersion` in `package.json` has two readers: `release.yml`, which
  builds the optional `publiccode-x.y.z` tag from it (and rejects a value that is not a
  plain `x.y.z`), and the editor, which reads `latestVersion()` at runtime
  (`src/app/contents/latestVersion.ts`, set by `lib/initSections.ts`): that field with the
  WASM validator, the library's `PARSER_LATEST` with `VITE_VALIDATOR=ajv`. It must
  match the latest version of the parser in `src/wasm/go.mod`: the editor stays at 0.7.0
  for now, so moving to 0.8.0 means switching the module to libpubliccode >= 5.5.0 and
  raising this field together. `src/app/contents/publiccode.spec.ts` fails if the
  parser or the form schemas don't support it. A new version of the standard comes with a
  new publiccode-schema release.

Version numbers come from Conventional Commits, so commit messages are load-bearing:
`feat:` → minor, `fix:` → patch, `!`/`BREAKING CHANGE` → major, everything else no bump
and no changelog entry.

## Skills

Agent-agnostic skills (open Agent Skills format: one `SKILL.md` per folder) live in
`.agents/skills/` and are committed; this is the only copy. `.claude/skills` is a
committed symlink to `../.agents/skills` (the rest of `.claude/` stays gitignored), so
add or edit skills only under `.agents/skills/`, never in `.claude/`. Codex and OpenCode
read `.agents/skills` natively.

- `plan-for-issue <N>` — reads issue `#N` and produces an implementation plan that ends
  with the standard delivery workflow (assign, linked branch, optional worktree, commit,
  PR titled as the issue, developer review, squash merge, branch/worktree cleanup).
- `run-publiccode-editor` — builds, runs and drives the editor headlessly through
  `driver.mjs` (a Playwright Chromium wrapper): fill the form, import/validate a
  `publiccode.yml`, take screenshots, run the unit/e2e tests.
- `merge-dependabot-deps-pr` — processes open Dependabot `build(deps):` PRs (production
  npm deps, GitHub Actions, Go modules of the WASM validator): rebase, build, test,
  squash merge, branch cleanup.
- `merge-dependabot-dev-deps-pr [filter]` — same flow for `build(deps-dev):` PRs, one at
  a time, waiting for CI.
