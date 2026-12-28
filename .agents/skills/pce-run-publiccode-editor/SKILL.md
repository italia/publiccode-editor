---
name: pce-run-publiccode-editor
description: Build, run, and drive the publiccode.yml editor web app headlessly. Use when asked to start/run the editor, take a screenshot of it, fill the form, import or validate a publiccode.yml in the real app, check a UI change works, or run its unit/e2e tests.
---

Vite + React web app with a Go→WASM validator. An agent drives it by starting
the dev server and piping commands to `.agents/skills/pce-run-publiccode-editor/driver.mjs`
(a Playwright Chromium wrapper - `chromium-cli` is not installed here, but
Playwright's Chromium is, for the e2e suite). All paths are relative to the
repo root.

## Prerequisites

Node 26 and Go 1.26.0 on PATH (Go builds `public/main.wasm`). Already present in
this devcontainer (`.devcontainer/devcontainer.json` pins Go 1.26.0, Node 26); no
apt packages needed.

```bash
npm ci
npm run build:licenses          # src/generated/licenses.json, needed before dev/build
npx playwright install chromium # only if ~/.cache/ms-playwright is empty
```

## Run (agent path)

Start the dev server (its `predev` rebuilds the WASM, ~2s) and wait for the port:

```bash
npm run dev > /tmp/publiccode-dev.log 2>&1 &
timeout 90 bash -c 'until curl -sf http://localhost:3000 >/dev/null; do sleep 1; done'
```

Drive it - one command per line on stdin; each prints its result:

```bash
SHOTS_DIR=/tmp/publiccode-editor-shots node .agents/skills/pce-run-publiccode-editor/driver.mjs <<'EOF'
open
generate
field-errors
import-file publiccode.yml
generate
warnings
yaml
shot validated
validate-yaml publiccode.yml
console
EOF
```

Expected: first `generate` → `VALIDATION ERRORS` + `name`/`url` required;
after importing the repo's own `publiccode.yml`, `generate` →
`VALIDATION COMPLETED WITH SUCCESS`, `warnings` lists deprecations, `yaml`
prints the generated YAML. **Look at the PNG** in `$SHOTS_DIR` (default
`/tmp/publiccode-editor-shots/`).

| command | does |
|---|---|
| `open [query]` | goto `/?lang=en&<query>` and wait for `window.IsPublicCodeYmlValid` (e.g. `open countrySpecific=italy`) |
| `fill <fieldId> <text>` | fill the input whose `id` is the field path, e.g. `name`, `url`, `description.en.shortDescription` |
| `select <fieldId> <val>` | `selectOption` on a `<select>` |
| `click <sel>` | Playwright selector; `testid=foo` → `getByTestId("foo")` |
| `press <key>` / `wait <ms>` / `eval <js>` | as named |
| `import-file <path>` | Upload panel → file → Import (confirms overwrite if form not empty) |
| `generate` | click Generate/Validate, print the validation notification |
| `reset` | click Reset (no confirm dialog) |
| `yaml` / `warnings` / `field-errors` / `errors <fieldId>` | read the YAML preview / WarningBox / all inline field errors / one field's error |
| `validate-yaml <path> [baseURL]` | call the WASM validator directly on a file, bypassing the form; prints raw JSON |
| `shot [name]` | viewport screenshot (1600×1000) |
| `console` | page console errors, minus React dev `Warning:` noise |

For step-by-step work, run it under tmux and `send-keys` one command at a time.

Against a production build instead: `npm run build && npx vite preview --port 4173 &`,
then pass `http://localhost:4173` as the driver's first argument.

Stop: `lsof -ti:3000 -sTCP:LISTEN | xargs -r kill`

## Run (human path)

`npm run dev` → open http://localhost:3000. Useless headless.

## Test

```bash
npm run test    # jest, ~1s
npm run build   # tsc -b && vite build, ~5s (also builds wasm + licenses)
npm run e2e     # playwright; needs dist/ from npm run build. Starts its own previews on 4173/4174
npm run lint    # 5 pre-existing warnings, 0 errors
```

## Gotchas

- **Wait for the WASM before validating.** Without `window.IsPublicCodeYmlValid`,
  validation silently *passes*. The driver's `open` waits for it; any custom
  script must too.
- **Empty `url` ⇒ `no baseURL set and failed to get working directory: getwd: not implemented on js`.**
  The validator gets the form's `url` as baseURL; an empty one triggers this
  generic error. It's expected on an empty form, not a breakage. `validate-yaml`
  reads `url:` from the file for the same reason.
- **Notifications stack and never auto-close**, and overlap each other, so a
  Playwright `click()` on an older one's close button times out ("intercepted").
  The driver closes them via DOM `.click()` and filters `generate` output to the
  `/validation/i` notification, since dismissed ones linger in the DOM.
- **"Chiudi notifica"** appears in output even with `?lang=en` - it's the
  design-react-kit close-button label, not a translation bug.
- **YAML preview stays "No code generated"** after just filling fields; it fills on
  import or after a successful Generate.
- **Reset has no confirm modal.** `reset-confirm-*` test ids belong to the
  "overwrite form?" modal shown when importing over a non-empty form.
- **Field ids are the form paths** (`[id="description.en.shortDescription"]`),
  so use `[id="…"]`, not `#…` (dots break CSS id selectors).
- **Country sections** (`VITE_DEFAULT_COUNTRY_SECTIONS`) are read at build time;
  in the dev server, use `open countrySpecific=italy` instead of rebuilding.
- **State persists in localStorage** (yaml, warnings) in a real browser; each
  driver run is a fresh context, so it always starts empty.
- This skill lives in `.agents/skills/`; `.claude/skills` is a committed symlink
  to that folder, so edit it only under `.agents/`.

## Troubleshooting

- **`ERROR: locator.click: Timeout 30000ms exceeded.` on a notification close
  or the toolbar** - a stacked notification is covering it; use the driver's
  `generate` (which dismisses first) or `eval` a DOM `.click()`.
- **Console shows `Errors: {name: Object, url: Object, …}`** - react-hook-form
  logging the validation result of an earlier Generate; not a crash.
