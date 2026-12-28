---
name: pce-merge-dependabot-deps-pr
description: Works through open Dependabot PRs titled "build(deps):" - production dependencies, GitHub Actions and Go modules of the WASM validator. Routes the checks by the ecosystem the PR touches, then rebase, build, test, squash merge and branch deletion. Use it when the user asks to process, verify or merge build(deps) PRs or production dependency bumps.
---

# Merging Dependabot `build(deps):` PRs

Twin of `pce-merge-dependabot-dev-deps-pr` (which covers `build(deps-dev):`), but **not the same
procedure with a different filter**: here the dependencies end up in the artifact that runs
in production, and the PRs come from three ecosystems that need different checks.

## Why this needs more care than `deps-dev`

- A broken dev dependency fails the build, and you notice right away. A broken **production
  dependency** can build just fine and misbehave at runtime, in the user's browser.
  Green build ≠ correct code: here you also need `lint` and `test`, and for core packages
  a real run of the app.
- The npm ecosystem is configured in `.github/dependabot.yml` (daily), so an npm
  `build(deps):` PR can be a routine version update or a **security update** opened for one
  of the repo's security alerts. Tell them apart by looking the package up in the open
  alerts (`gh api 'repos/{owner}/{repo}/dependabot/alerts?state=open'`). Security updates
  take priority, don't postpone them lightly. Tell the user when you find one.

## Argument

Filter on the title prefix. Default: `build(deps):`.

Select the PRs in scope, in ascending number order:

```sh
gh pr list --state open --limit 100 \
  --json number,title,headRefName,author,isDraft,files \
  --jq 'sort_by(.number)[]
        | select(.author.login == "app/dependabot")
        | select(.isDraft | not)
        | select(.title | startswith("build(deps):"))
        | "#\(.number) \(.title)\n    files: \([.files[].path] | join(", "))"'
```

**The author filter is mandatory**, not decorative: this repo has human PRs whose titles
start with `build(deps):` (e.g. #622 "remove unused deps.", a draft with changes to `src/`).
Never touch them. Always exclude drafts too.

Show the list to the user before starting, with the ecosystem detected for each PR.

## Routing by ecosystem

Look at **which files the PR touches** and follow the matching path. Don't mechanically run
`npm run build` on everything: on a GitHub Actions PR it proves nothing.

### A. Production npm dependency — touches `package.json` and/or `package-lock.json`

Past examples: `js-yaml`, `@xmldom/xmldom`, `postcss`, `uuid`, `bootstrap-italia`.

```sh
npm i
rm -rf dist
npm run build
npm run lint
npm run test
```

**All four**, not just the build: `npm run test` is what catches regressions in the pure
helpers in `src/app/` (adapter, serializer, linter, semver, YAML/URL utils).

If the package is **core to the runtime** — `js-yaml` (parsing/serialization of the whole
publiccode.yml), `design-react-kit`/`bootstrap-italia` (the entire UI), `@uiw/react-md-editor`,
`react*` — the build is not enough: **actually run the app** (the `pce-run-publiccode-editor`
skill, or `npm run preview` after the build) and check the full import → edit → YAML
preview round trip. Tell the user what you tried.

If the PR also touches `package.json` (not just the lockfile) it is changing a **declared
range**: report the range diff to the user, it is a more invasive change than a plain lock bump.

### B. GitHub Actions — touches `.github/workflows/*.yml`

`npm i` and `npm run build` **prove nothing**: the app code doesn't change. Instead:

1. Read the diff: `gh pr diff <N>`
2. For a **major** bump of the action, read the upstream release notes and look for breaking
   changes (renamed inputs, changed Node runtime, different outputs).
3. The real check is CI itself: `.github/workflows/test.yml` runs on every PR.
4. **Watch out for actions involved in releases** — `googleapis/release-please-action`,
   `italia/publiccode-parser-action`: read `RELEASE.md` and the Releases section of
   AGENTS.md before merging. A release-please major can silently break the
   `publiccode.yml` bump (the `# x-release-please-version` /
   `# x-release-please-date` comments) or the opening of the release PR, and you only
   notice at the next release. For these, **ask the user for confirmation instead of
   auto-merging.**

### C. Go module of the WASM validator — touches `src/wasm/go.mod` or `src/wasm/go.sum`

Past examples: `github.com/italia/publiccode-parser-go/v5`, `golang.org/x/crypto`,
`golang.org/x/net`.

```sh
npm run build:wasm     # go build -> public/main.wasm
npm run build
npm run test
```

Constraints specific to this boundary (see AGENTS.md, section "WASM validator boundary"):

- `src/wasm/main.go` and `src/app/validator.ts` are **the two halves of the same boundary**.
  If the bump changes the signature or return shape of `IsPublicCodeYmlValid(yaml, branch, baseUrl)`,
  the JS side must be updated too. A `publiccode-parser-go` bump that compiles does not
  guarantee that the JS-side parsing is still correct.
- A `publiccode-parser-go` bump can bring **a new version of the publiccode.yml standard**.
  The version the editor uses is `publiccodeYml.latestVersion` in `package.json`: it must
  match the latest version the parser supports. The editor is deliberately kept at 0.7
  (parser 5.4.3): **don't move to a parser that supports 0.8 unless the user asks for it.**
- After the build, try a real validation in the app (the `pce-run-publiccode-editor` skill): the
  WASM is the one piece no unit test covers.

## Majors: don't auto-merge

If the bump crosses a **major** (`4.x → 5.x`), or touches `package.json`, or is a release
action: **stop, summarize the risk to the user and ask for confirmation before merging**,
even with a green build and CI. For patch/minor bumps of non-core dependencies, proceed as
for `deps-dev`.

## Pre-flight (once)

```sh
go version && node -v && npm -v && gh auth status
git checkout main && git pull --ff-only origin main
npm i && rm -rf dist && npm run build     # baseline build
```

If the baseline fails, **stop**: the environment is broken and every later failure would be
indistinguishable from a problem in the PR.

Environment context: `npm run build` runs `prebuild` → `build:wasm` (needs **Go** on the
PATH) + `build:licenses` (needs network access to `spdx.org`). The outputs are gitignored
(`public/main.wasm`, `public/wasm_exec.js`, `src/generated/`, `dist/`). No `.env`
needed. Merge with **squash**, for the linear `… (#NNN)` history and the Conventional
Commits read by release-please. The repo has `delete_branch_on_merge: true`. **CodeQL
reports `NEUTRAL` (bucket `skipping`): that is not a failure.**

## Loop for each PR

One PR at a time: every merge invalidates the `package-lock.json` (or `go.sum`) of the others.

### 1. Rebase

```sh
BEFORE=$(git ls-remote --heads origin <branch> | cut -f1)
gh pr comment <N> --body "@dependabot rebase"
```

Wait with a **background** loop (`run_in_background: true`, poll 20s, timeout 15 min)
that exits on the first of: remote SHA different from `$BEFORE`, a new comment from
`dependabot`, or the PR no longer `OPEN`. No foreground `sleep`: the harness blocks it.

**Two traps already hit in practice:**

1. `gh pr view --json headRefOid` is **cached and lags by minutes** after the
   force-push. Use the remote ref, which is authoritative and immediate:
   `git ls-remote --heads origin <branch> | cut -f1`
2. `git ls-remote` can fail transiently and return **empty output**: empty does
   **not** mean "branch deleted". Check the exit code, ignore errors, and only conclude the
   branch is gone after ≥3 consecutive empty reads *confirmed* by
   `gh pr view <N> --json state` being something other than `OPEN`. Without this guard you
   skip good PRs.

Dependabot may respond by closing the PR (*"Looks like X is up-to-date now, so this is no
longer needed"*): that is legitimate, often because an earlier merge already brought in the
version. **Check it in the lockfile** before reporting it as done.

### 2. Local checkout

```sh
git fetch --force origin <branch>        # --force: the rebase is a force-push
git checkout -B <branch> FETCH_HEAD
git rev-parse HEAD                       # must match the PR head
```

### 3. Ecosystem checks

Follow path A, B or C from the "Routing" section. Then `git status --porcelain`:
if `npm i` rewrote `package-lock.json`, report it and restore it with
`git restore package-lock.json`.

### 4a. Green → wait for CI, then merge

```sh
gh pr checks <N> --json name,bucket,state
```

Green = no `fail`/`cancel` bucket and nothing `pending` (`skipping` is fine: it's CodeQL).
If the majors rule applies, **ask for confirmation first**.

```sh
gh pr merge <N> --squash --delete-branch
```

### 4b. Red → stop on that PR

**Don't merge.** Report the PR number, dependency, failed command and an excerpt of the
output. Go back to `main` but **keep the local branch** for inspection, say so in the
report, and move on to the next PR.

### 5. Cleanup

```sh
git checkout main && git pull --ff-only origin main
git branch -D <branch>
git ls-remote --heads origin <branch>     # must be empty
git push origin --delete <branch>         # only if it is still there
git fetch --prune origin
```

## Stop rules (non-negotiable)

- **Never** merge if build, lint, test or CI are not green.
- **Never** auto-merge a major, a PR that touches `package.json`, or an action of the
  release process: ask for confirmation.
- **Never** touch PRs not opened by `app/dependabot`, nor drafts.
- **Never** commit or push to `main`, **never** `--force` to `origin`.
- **Never** resolve conflicts on a Dependabot PR by hand: that is Dependabot's job.
- **Never** retry forcing a merge that GitHub refused.

## Facts already verified on this repo (don't rediscover them)

- `patches/js-yaml+3.14.0.patch` is **dead code**: the script is `_postinstall` (with an
  underscore), which npm never runs, and the lockfile has js-yaml 3.15.0 as a transitive
  dependency, not 3.14.0. A js-yaml bump does **not** need to worry about this patch.
- `js-yaml` is a direct production dependency (`^4.3.1`) and the heart of the app:
  always treat it as a core package (real app run, not just the build).

## Final report

| PR | Dependency | Ecosystem | Rebase | Build | Lint/Test | CI | Merge | Branch |
|----|-----------|-----------|--------|-------|-----------|----|----|--------|

plus, in plain words, **what is left to handle by hand**: skipped PRs and why, majors
awaiting confirmation, local branches kept for inspection, security updates not yet closed.
