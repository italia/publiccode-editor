# End-to-end test plan for publiccode-editor (issue #655)

## 1. Scope

**In scope**, per issue #655:
- filling the form from empty;
- the three import paths (file, direct URL, GitLab);
- validation of valid and invalid files;
- copy and download;
- country-specific sections.

**Extension**: a conformance check against the **NoNetwork** fixtures of `publiccode-parser-go`.

The suite is split into two tiers, and both run on every PR:
- **Tier 1, use cases.** Hand-written tests. On its own it meets every acceptance criterion of #655.
- **Tier 2, conformance.** One test per NoNetwork fixture: 12 files, plus 2 optional ones. Small enough to need no sharding and no nightly schedule.

**No test touches the real network.** All external requests are mocked, and a network guard makes any unmocked request fail the test.

## 2. Technical constraints

1. **The validator is Go compiled to WASM** (`src/wasm/main.go`), embedding `italia/publiccode-parser-go/v5 v5.4.3`, which targets standard **0.7**. It runs with `DisableNetwork: true` and calls `ParseStream` with `BaseURL` set to the form's `url`. As a result, file and URL checks (logo, screenshots, `authorsFile`, oEmbed) never happen: there is no repository filesystem in the browser, and relative paths resolve against a remote base that is never fetched.
2. **Errors only appear after clicking Validate.** Importing shows warnings only, in `WarningBox`. Errors are mapped to form fields by key. Errors without a key, or whose key has no visible field, only appear in the "Validation errors" notification.
3. **False pass if the WASM is not loaded.** When `IsPublicCodeYmlValid` is missing, `validatorFn` swallows the exception and the resolver returns no errors. Every test must wait for the validator, and a canary test must prove that errors are reported.
4. **What gets validated is the editor's data, not the original file.** The WASM receives YAML re-serialized after the adapter, the linter and the `EditorMultiselect` filter. Assertions compare keys only, never line and column.
5. **State is persisted** in `localStorage`: `form-values` (`react-hook-form-persist`), `yaml-storage`, `warnings-storage` and `itCountrySpecific-store`.
6. **`VITE_DEFAULT_COUNTRY_SECTIONS` is read at build time.** Testing a non-default value needs a separate build. `?countrySpecific=` is read at runtime, but it only accepts `all` and `italy`.
7. **Parser version drift.** `publiccodeyml/libpubliccode@main` already targets standard 0.8. Its fixtures and expected results differ from those of v5.4.3, so fixtures must be pinned to the parser version compiled into the WASM.

## 3. Infrastructure

### 3.1 Repository layout
```
playwright.config.ts
tsconfig.e2e.json              # separate: not part of the build's `tsc -b`
e2e/
  support/
    test.ts                    # test.extend: app boot, WASM wait, ?lang=en, network guard
    editor-page.ts             # page object
    form-driver.ts             # fills the form from an object
    routes.ts                  # mocks: raw URLs, GitLab API, oEmbed providers
  data/                        # hand-written data and sample files for tier 1
  fixtures/
    SOURCE.json                # { repo, ref, commit, fetchedAt }
    LICENSE.EUPL-1.2
    NOTICE.md
    testdata/v0/
      valid/no-network/...
      invalid/no-network/...
      valid_with_warnings/no-network/...
      invalid/{description_en_screenshots_missing_file,logo_missing_url}.yml   # optional (§5.1)
  expectations.json            # hand-written expected results (§5.3)
  specs/
    usecases/*.spec.ts         # tier 1
    conformance/*.spec.ts      # tier 2
scripts/
  fetchFixtures.ts
  fixtures-source.spec.ts      # Jest guard: fixture ref == parser version in go.mod
```

### 3.2 Playwright
- Use `@playwright/test` with Chromium in CI.
- Config:
  - `retries: 1` with `failOnFlakyTests: true`: a test that only passes on retry still fails the build;
  - `trace: 'retain-on-failure'`.
- Two projects, each with its own `webServer`:

  | Project | Build | Server | Specs |
  |---|---|---|---|
  | `default` | `dist/` (already produced by `npm run build`) | `vite preview --port 4173` | everything except `country-italy*` |
  | `country-italy` | `VITE_DEFAULT_COUNTRY_SECTIONS=italy vite build --outDir dist-italy` | `vite preview --outDir dist-italy --port 4174` | `country-italy*.spec.ts` |

- **Isolation.** Every test gets its own browser context, which Playwright creates by default. Pages are never reused, so no manual `localStorage` clearing is needed.
- **Shared fixture** (`e2e/support/test.ts`):
  - opens the app with `?lang=en`;
  - waits for `typeof window.IsPublicCodeYmlValid === 'function'`;
  - fails on a `Failed to load Wasm` console message;
  - installs the **network guard**: a `context.route('**')` that aborts any request not aimed at the preview server and not explicitly mocked by the test.
- The shared fixture is designed to be reused by `@axe-core/playwright` for issue #646.

### 3.3 Jest
Keep unit tests separate. In the inline Jest config in `package.json`:
```json
"testPathIgnorePatterns": ["/node_modules/", "<rootDir>/e2e/"]
```
`/node_modules/` must be listed again, because this key replaces the default.

### 3.4 npm scripts
```json
"e2e": "playwright test",
"e2e:ui": "playwright test --ui",
"e2e:fixtures": "tsx scripts/fetchFixtures.ts"
```

### 3.5 CI (`.github/workflows/test.yml`)
After `npm run test`:
1. Cache `~/.cache/ms-playwright`, then `npx playwright install --with-deps chromium`.
2. `npm run e2e`. It reuses the `dist/` already built; the `country-italy` project's `webServer` builds `dist-italy`.
3. On failure, upload `playwright-report/` and `test-results/` as artifacts.

## 4. Stable selectors

Convention: a `data-testid` attribute in kebab-case, which is what Playwright's `getByTestId` uses by default. Form fields keep `id={fieldName}`, which is already stable, and are located with `[id="description.en.shortDescription"]`.

| Component | `data-testid` |
|---|---|
| `EditorToolbar` | `toolbar-reset`, `toolbar-submit` (Generate or Validate) |
| `YamlPreview` | `yaml-preview` (the `<code>`), `preview-copy`, `preview-upload`, `preview-download` |
| `UploadPanel` | `upload-tab-file`, `upload-tab-url`, `upload-file-input`, `upload-browse`, `upload-file-submit`, `upload-file-reset`, `upload-url-input`, `upload-source`, `upload-url-submit`, `upload-back` |
| `ResetFormConfirm` | `reset-confirm-submit`, `reset-confirm-cancel` |
| `WarningBox` | `warning-box`, `warning-toggle`, `warning-item` with `data-key={key}` |
| `PubliccodeYmlLanguages` | `languages-select` |
| Repeatable `Editor*` (Features, Screenshots, Videos, Awards, Contacts, Contractors, FundedBy, UsedBy, DependsOn, Supports) | `{section}-add`, `{section}-remove-{index}`, `{section}-item-{index}` |
| `EditorInput`, `EditorRadio`, `EditorBoolean`, `EditorMultiselect`, `EditorSelect`, `EditorDate` | `field-error-{fieldName}` on the error message container |
| `EditorDescriptionInput` | `field-error-description.{lang}.{fieldName}` on the error message container |

Notifications from `design-react-kit` are located with `getByRole('alert')` and their title, with the language pinned to `en`.

These are attribute-only changes with no behaviour change. They ship in their own PR as `test:` or `chore:`, so no version bump.

## 5. Fixtures

### 5.1 Source and selection
- **Repository:** `italia/publiccode-parser-go`.
- **Ref:** the parser version in `src/wasm/go.mod`, currently `v5.4.3`.
- **Selection: NoNetwork tests only.**

  | Path | Files | Go test |
  |---|---|---|
  | `valid/no-network/` | `valid.yml`, `valid_with_supports.yml` | `TestValidTestcasesV0_NoNetwork` |
  | `invalid/no-network/` | `landingURL_invalid`, `localisation_localisationReady_yaml11_{yes,no,on,off}`, `logo_invalid_png`, `logo_missing_file`, `monochromeLogo_invalid_png`, `supports_unknown_alias` | `TestInvalidTestcasesV0_NoNetwork` |
  | `valid_with_warnings/no-network/` | `authorsFile.yml` | `TestValidWithWarningTestcasesV0_NoNetwork` |
  | `invalid/` (optional) | `description_en_screenshots_missing_file.yml`, `logo_missing_url.yml` | `TestRelativePathsOrURLsNoNetworkRemoteChecks` |

  The `assets/` folders are vendored too, so the tree stays identical to the source.
- **Optional pair.** `TestRelativePathsOrURLsNoNetworkRemoteChecks` is the only parser test that reproduces the WASM's exact condition: remote file, network disabled, relative paths not checked. Including it is recommended.
- **Excluded:** `TestRelativePathsOrURLsNoNetwork`, because it checks paths on the local filesystem, which the browser does not have.

### 5.2 `scripts/fetchFixtures.ts`
- **Arguments:** `--repo` (default `italia/publiccode-parser-go`) and `--ref` (default: the version read from `src/wasm/go.mod`).
- **Steps:**
  1. `git clone --depth 1 --branch <ref> --filter=blob:none --sparse` into a temporary directory;
  2. `git sparse-checkout` restricted to the paths in §5.1;
  3. copy into `e2e/fixtures/testdata/v0/`, replacing what is there;
  4. copy `LICENSE` as `LICENSE.EUPL-1.2`;
  5. write `NOTICE.md` (origin and attribution) and `SOURCE.json` (repo, ref, resolved commit SHA, date).
- It needs no authentication and touches nothing else in the repo.
- **The output is committed.** CI never downloads fixtures.
- **Guard:** `scripts/fixtures-source.spec.ts` (Jest) fails if `SOURCE.json.ref` differs from the `publiccode-parser-go` version in `src/wasm/go.mod`. It follows the same pattern as `publiccode.spec.ts` for `latestVersion`.
- **Bump procedure,** documented in `CONTRIBUTING.md`:
  1. `npm run e2e:fixtures -- --ref vX.Y.Z`;
  2. review `e2e/expectations.json` against the new `_NoNetwork` tables;
  3. commit together with the parser bump.

### 5.3 Expected results (`e2e/expectations.json`)
- Hand-written, one entry per fixture:
  ```jsonc
  {
    "invalid/no-network/logo_missing_file.yml": {
      "source": "v0_test.go#TestInvalidTestcasesV0_NoNetwork",
      "import": "ok",
      "errors": [],
      "warnings": [],
      "deviation": {
        "parser": { "errors": ["logo"] },
        "reason": "No repository filesystem in the browser: relative paths are not checked with a remote BaseURL and the network disabled"
      }
    }
  }
  ```
- A spec checks that fixtures and expected results match one to one.
- **Expected outcomes**, to be confirmed empirically at the start of T10:

  | Fixture | Parser (Go `_NoNetwork`) | Editor (expected) | Deviation |
  |---|---|---|---|
  | `valid/no-network/valid.yml` | valid | valid | — |
  | `valid/no-network/valid_with_supports.yml` | valid | valid | — |
  | `valid_with_warnings/no-network/authorsFile.yml` | warning `legal.authorsFile` | same | — |
  | `invalid/no-network/landingURL_invalid.yml` | error `landingURL` | same | — |
  | `invalid/no-network/supports_unknown_alias.yml` | error `supports[0].id` | same | — |
  | `invalid/no-network/localisation_localisationReady_yaml11_{yes,no,on,off}.yml` | errors `localisation.localisationReady`, `localisation.availableLanguages` | error `localisation.localisationReady`; the secondary error is to be confirmed | possible, see note |
  | `invalid/no-network/logo_missing_file.yml` | error `logo` | valid | structural |
  | `invalid/no-network/logo_invalid_png.yml` | error `logo` | valid | structural |
  | `invalid/no-network/monochromeLogo_invalid_png.yml` | warning + error `monochromeLogo` | warning `monochromeLogo` only | structural |
  | `invalid/description_en_screenshots_missing_file.yml` (opt.) | valid (remote, no network) | valid | — |
  | `invalid/logo_missing_url.yml` (opt.) | valid (remote, no network) | valid | — |

  **Note on `yaml11_*`:** js-yaml 4 parses `yes`, `no`, `on` and `off` as strings. The boolean field therefore shows "unset", and the value is re-serialized as a string that the parser rejects.

  **Structural deviations** are limits of the browser environment, not bugs. They are recorded with their `reason` and are not marked `test.fail()`.

## 6. Tier 1: use cases

### 6.1 Filling from empty (`usecases/manual.spec.ts`)
Hand-written data in `e2e/data/`, with no dependency on the fixtures.

- **Full scenario:**
  - Generate is disabled until a language is chosen.
  - Add 2 languages (en, it), each with `shortDescription` and a `longDescription` of at least 150 characters.
  - Repeatable sections:
    - **features**: add 3, then remove 1;
    - **screenshots**: 2;
    - **videos**: 1, with the YouTube oEmbed endpoint mocked;
    - **awards**: 1.
  - Then platforms, developmentStatus, softwareType, license, localisation.
  - `maintenance.type = internal` with 2 contacts, one of them removed afterwards.
  - **Checks:** Generate shows the success notification; the preview, read with `YAML.parse`, equals the expected object; Validate succeeds.
- **Contract variant:** `maintenance.type = contract` with contractors. Switching from internal to contract clears the contacts.
- **Negative:** with required fields empty, Validate shows "Validation errors", and `field-error-*` appears on `name`, `url`, `developmentStatus`, `softwareType`, `platforms` and `legal.license`.

### 6.2 Import from file (`usecases/import-file.spec.ts`)
- `setInputFiles` with `{ name, mimeType: 'application/yaml', buffer }`.
- **Cases:**
  - a valid file: "File imported successfully", no warnings;
  - a file with warnings: the expected `warning-item`s appear;
  - malformed YAML: "Error loading yaml";
  - form already filled in: `ResetFormConfirm` appears, and both confirm and cancel are checked.
- **Empty MIME type:** the file is currently rejected outside Windows. The test is `test.fail()`, linked to B4.

### 6.3 Import from direct URL (`usecases/import-url.spec.ts`)
- **URL:** `https://raw.githubusercontent.com/<org>/<repo>/<ref>/...`, served from a file in `e2e/data/` via `page.route`, with `access-control-allow-origin: *`.
- **Flow:** the source combobox opens, pick "Other", then Import.
- **Check:** the preview equals the one obtained by importing the same file from disk.
- **Negatives:** invalid URL, extension other than `.yml`/`.yaml`, 404 response, 500 response.

### 6.4 Import from GitLab (`usecases/import-gitlab.spec.ts`)
- **URL:** `https://gitlab.com/<group>/<project>/-/raw/<branch>/publiccode.yml`. The GitLab source is selected automatically.
- **Mock:** `gitlab.com/api/v4/projects/**` responds with `{ "content": base64(file) }`. The test also checks that the requested URL is the one produced by `adaptToGitlabAPIUrl`.
- **UTF-8 case:** a file with non-ASCII characters, to exercise `atobUTF8`.
- **Negative:** 404 response.

### 6.5 Validation (`usecases/validate.spec.ts`)
- **Canary:** an invalid file produces errors. This proves the WASM is active.
- **Valid file:** import, then Validate, then the success notification.
- **Invalid file:** import, then Validate:
  - the error notification appears;
  - `field-error-*` appears on the expected field, when that field is visible;
  - errors without a key appear as items in the notification.
- **File with warnings:** Validate succeeds and the warnings stay visible.

### 6.6 Copy and download (`usecases/export.spec.ts`)
- With an empty form, `preview-copy` and `preview-download` are disabled.
- **Download**, after Generate:
  - `page.waitForEvent('download')`;
  - `suggestedFilename() === 'publiccode.yml'`;
  - the content equals `yaml-preview`.
- **Round-trip:** re-importing the downloaded file gives the same preview.
- **Copy:**
  - `context.grantPermissions(['clipboard-read','clipboard-write'])`;
  - click `preview-copy`, then `navigator.clipboard.readText()` equals the preview;
  - the "copytext" notification appears.
- The clipboard steps run on Chromium only. If they are unstable in headless mode, the check falls back to the notification; decide before merging.

### 6.7 Country-specific sections (`usecases/country-*.spec.ts`)
**`default` project** (`none`):
- No Italy section by default.
- `?countrySpecific=italy` and `?countrySpecific=all` show it.
- Importing a file with `IT`:
  - the Italy section appears;
  - the query param becomes `countrySpecific=italy`;
  - the output YAML has uppercase `IT`, because the version is 0.5 or later.
- Reset: the section disappears and the query param is removed.

**`country-italy` project:**
- The Italy section is visible by default.
- `?countrySpecific=none` currently does not hide it. Depending on the B5 decision, this is either `test.fail()` or an assertion that documents the behaviour.

## 7. Tier 2: conformance (`specs/conformance/`)

- **Fixture matrix:** one test per NoNetwork fixture, importing from file, then Validate.
  - Assertions from `e2e/expectations.json`: import outcome, warning keys after import, error keys after Validate.
- **Differential filling:**
  - `FormDriver` fills the form from empty using `valid/no-network/valid.yml` and `valid_with_supports.yml`.
  - The generated YAML must equal the YAML obtained by importing the same file.
  - Hidden deprecated fields are excluded, because they cannot be filled in by hand.
- URL and GitLab import are covered in tier 1 only, since they differ only in how the file is fetched.

## 8. Known behaviours and related bug issues

These are opened as separate bug issues, not as sub-tasks of #655.

| ID | Title | Test |
|---|---|---|
| B1 | `EditorMultiselect` silently drops values not in its option list | outside e2e scope; test comes with the fix |
| B2 | Validation passes when the WASM validator is not loaded | T2 (canary) |
| B3 | Invalid `releaseDate` aborts the import instead of surfacing a validation error | outside e2e scope; test comes with the fix |
| B4 | `.yml` files with an empty MIME type are rejected outside Windows | T4 (`test.fail()`) |
| B5 | `?countrySpecific=none` is ignored when the default is `italy` (only if judged a bug) | T8 |

## 9. Sub-tasks

### T1. Add stable test selectors to editor components
**Scope:** add the `data-testid` attributes in §4. Attributes only, no behaviour change; `test:`/`chore:` commit.
**Blockers:** none.

### T2. Set up the Playwright e2e infrastructure and run it in CI
**Scope**
- `@playwright/test`, `playwright.config.ts`, the `default` and `country-italy` projects with their `webServer`s.
- `retries: 1`, `failOnFlakyTests: true`, traces on failure.
- `tsconfig.e2e.json`, ESLint rules for `e2e/`, Jest `testPathIgnorePatterns`, npm scripts `e2e` and `e2e:ui`.
- Shared fixture: `?lang=en`, WASM wait, console check, network guard.
- `EditorPage` page object and the canary test.
- CI job: Playwright browser cache, install, run, upload artifacts on failure.

**Blockers**
- T1, for the page object. Work can start in parallel and merge after T1.
- Coordinate with #646 so the fixture can be reused.

### T3. e2e: fill the form from empty to a valid publiccode.yml
**Scope:** §6.1. Introduces `FormDriver` and the oEmbed mock.
**Blockers:** T1, T2.

### T4. e2e: import from file
**Scope:** §6.2.
**Blockers:** T1, T2; issue B4 must exist.

### T5. e2e: import from direct URL and GitLab
**Scope:** §6.3 and §6.4, with sample files from `e2e/data/`.
**Blockers:** T1, T2.

### T6. e2e: validation of valid and invalid files
**Scope:** §6.5.
**Blockers:** T1, T2.

### T7. e2e: copy and download
**Scope:** §6.6.
**Blockers**
- T1, T2.
- **Decision:** is clipboard reading reliable in headless Chromium in CI? Spike at the start of the task.

### T8. e2e: country-specific sections
**Scope:** §6.7.
**Blockers**
- T1, T2 (the `country-italy` project).
- **Decision:** is B5 a bug?

> Once T3–T8 are done, every acceptance criterion of #655 is met.

### T9. Vendor the NoNetwork fixtures from publiccode-parser-go
**Scope**
- `scripts/fetchFixtures.ts` (§5.2).
- Fixtures committed at `v5.4.3` (§5.1), with `SOURCE.json`, `LICENSE.EUPL-1.2` and `NOTICE.md`.
- `npm run e2e:fixtures`.
- Jest guard checking the ref against `src/wasm/go.mod`.
- Bump procedure in `CONTRIBUTING.md`.

**Blockers**
- No technical blocker.
- **Decision:** include the optional `TestRelativePathsOrURLsNoNetworkRemoteChecks` pair? Recommended: yes.
- **To check:** redistributing EUPL-1.2 test data inside an AGPL-3.0 repository, with attribution. Maintainers should confirm.
- **Side effect:** parser bump PRs fail the guard until the fixtures are refreshed.

### T10. e2e: conformance over the NoNetwork fixtures
**Scope**
- `e2e/expectations.json` (§5.3) and the one-to-one consistency spec.
- Fixture matrix (§7), run on every PR.

**Blockers**
- T2, T6 (validation helpers), T9.
- **First step:** confirm empirically the expected outcomes for `yaml11_*` and the three logo/monochromeLogo fixtures.

### T11. e2e: differential form filling from NoNetwork fixtures
**Scope:** §7, differential filling on `valid/no-network/valid.yml` and `valid_with_supports.yml`.
**Blockers:** T3 (`FormDriver`), T9.

## 10. Dependencies

```
T1 ─> T2 ─┬─> T3 ─────────────┐
          ├─> T4, T5, T7, T8  ├─> T11
          └─> T6 ─┐           │
T9 ───────────────┴─> T10     │
T9 ───────────────────────────┘
```

- **Critical path for #655:** T1 → T2 → T3…T8.
- **Fixture branch** (T9 → T10, T11): can proceed in parallel from the start.

## 11. Open decisions

| Decision | Owner | Affects |
|---|---|---|
| Is `?countrySpecific=none` with an `italy` default a bug (B5)? | product / maintainers | T8 |
| Is clipboard reading reliable in headless Chromium in CI? | implementer (spike) | T7 |
| Include the `TestRelativePathsOrURLsNoNetworkRemoteChecks` pair? | maintainers | T9, T10 |
| Licence compatibility of the vendored EUPL-1.2 test data | maintainers | T9 |

## 12. Acceptance criteria coverage (#655)

| Criterion | Where |
|---|---|
| Real browser, real build, WASM loaded | §3.2; canary in T2 and §6.5 |
| Filling from empty through to a valid file | §6.1 (T3) |
| Import from file, URL and GitLab | §6.2–6.4 (T4, T5) |
| Validation of a valid and an invalid file | §6.5 (T6); tier 2 as extension (T10) |
| Copy and download | §6.6 (T7) |
| Clean `localStorage` for each test | §3.2 (isolated context per test) |
| CI on every PR, failing build on regression | §3.5 (T2) |
| Unit tests kept separate | §3.3, `tsconfig.e2e.json` |
| No flaky tests | network guard, all external requests mocked, committed fixtures, WASM wait, `failOnFlakyTests` |

## 13. Future migration to libpubliccode

When `src/wasm/go.mod` moves to `github.com/publiccodeyml/libpubliccode/v5` (standard 0.8):
1. Set `repo` and `ref` in `SOURCE.json` and re-run `npm run e2e:fixtures`.
2. Review `e2e/expectations.json`. On `main` there are 16 NoNetwork files, including `standard_minimal_example`, `valid_with_aliases` and the deprecated SPDX licence warnings.
3. Update the Jest guard to read the new module path.
