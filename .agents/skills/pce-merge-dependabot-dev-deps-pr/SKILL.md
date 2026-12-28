---
name: pce-merge-dependabot-dev-deps-pr
description: Works through open Dependabot PRs one at a time - rebase, local checkout, npm i, build, wait for CI, squash merge and deletion of the local and remote branches. Takes the title filter as an argument (default "build(deps-dev):"). Use it when the user asks to process, verify or merge Dependabot PRs or dependency bumps.
---

# Merging Dependabot PRs

Procedure for safely clearing the open Dependabot PRs on this repo: each PR is rebased,
built **locally** and merged only if the build and CI are green.

**Covers only `build(deps-dev):`**, i.e. development dependencies. For
`build(deps):` — production dependencies, GitHub Actions and Go modules of the WASM
validator — use the twin skill `pce-merge-dependabot-deps-pr`, which routes the checks by
ecosystem and doesn't auto-merge majors. Don't use this skill in its place: here a green
build alone is enough because a broken dev dependency fails right away and loudly, which
is not true for a production dependency.

## Why one at a time

Almost every Dependabot npm PR touches `package-lock.json`. As soon as you merge one,
every other PR's lockfile is stale and its green CI refers to a state of `main` that no
longer exists. So: **one PR at a time**, rebase before every check, and always restart from
an up-to-date `main`. Never run the loop in parallel on several PRs.

## Argument

The filter on the title prefix. Default: `build(deps-dev):`.

- `/pce-merge-dependabot-dev-deps-pr` → only `build(deps-dev):`
- `/pce-merge-dependabot-dev-deps-pr build(deps-dev): bump @types` → a narrower subset

For `build(deps):` do **not** pass the filter here: use `pce-merge-dependabot-deps-pr`, which
applies the right checks for that ecosystem.

Select the PRs in scope, in ascending number order:

```sh
gh pr list --state open --limit 100 \
  --json number,title,headRefName,author,isDraft,mergeable,mergeStateStatus \
  --jq 'sort_by(.number)[]
        | select(.author.login == "app/dependabot")
        | select(.isDraft | not)
        | select(.title | startswith("<FILTER>"))'
```

Always exclude drafts and PRs not opened by Dependabot. Show the selected list to the user
before starting.

## Constraints of this repo (already verified, don't rediscover them)

- `npm run build` runs `prebuild` → `build:wasm` (needs **Go** on the PATH) +
  `build:licenses` (needs network access to `spdx.org`). If Go is missing or `spdx.org` is
  unreachable the build fails **for environment reasons**, not because of the PR: that is
  exactly what the baseline build is there to tell apart.
- Build outputs are gitignored (`public/main.wasm`, `public/wasm_exec.js`,
  `src/generated/`, `dist/`): they don't dirty the working tree.
- No `.env` needed: the vars in `src/app/contents/constants.ts` have defaults.
- Merge with **squash**: it keeps the linear `… (#NNN)` history and the Conventional Commits,
  which are load-bearing for release-please (see AGENTS.md).
- The repo has `delete_branch_on_merge: true`: the remote branch disappears on its own at
  merge. Check it anyway, don't take it for granted.
- **CodeQL reports a `NEUTRAL` conclusion (bucket `skipping`): that is not a failure.**

## Pre-flight (once, before the first PR)

```sh
go version && node -v && npm -v && gh auth status
git checkout main && git pull --ff-only origin main
npm i && rm -rf dist && npm run build     # baseline build
```

If the baseline build fails, **stop and report it**: the environment is broken and every
later failure would be indistinguishable from a problem in the PR. Don't touch any PR.

## Loop for each PR

### 1. Rebase

```sh
BEFORE=$(git ls-remote --heads origin <branch> | cut -f1)
gh pr comment <N> --body "@dependabot rebase"
```

Then wait with a **background** loop (`Bash` with `run_in_background: true`, poll 20s,
timeout 15 min) that exits as soon as one of these conditions holds, printing which:

- the remote branch SHA differs from `$BEFORE` → rebase done;
- a new comment from `dependabot` appeared after yours (e.g. *"already up-to-date"*,
  or a conflict error) → read it and decide;
- the PR is no longer `OPEN` → Dependabot closed it (sometimes it closes and recreates):
  **report it and move on to the next PR**, don't merge anything.

No foreground `sleep`: the harness blocks it.

**Two traps already hit, don't fall into them again:**

1. `gh pr view --json headRefOid` is **cached and lags**, even by minutes, after
   Dependabot's force-push. To detect the rebase use the remote ref, which is authoritative
   and immediate:
   ```sh
   git ls-remote --heads origin <branch> | cut -f1
   ```
2. `git ls-remote` can fail transiently and return **empty output**: empty does
   **not** mean "branch deleted". Check the exit code, ignore errors,
   and only conclude the branch is gone after ≥3 consecutive empty reads *confirmed*
   by `gh pr view <N> --json state` being something other than `OPEN`. Without this guard
   the loop exits with a false "PR closed" and makes you skip a good PR.

If nothing happens after 15 minutes, or if Dependabot reports a conflict it cannot
resolve: **report it, don't merge, move on.**

### 2. Local checkout

```sh
git fetch --force origin <branch>
git checkout -B <branch> FETCH_HEAD
git rev-parse HEAD        # must match the PR's current headRefOid
```

`--force` is mandatory: Dependabot's rebase is a force-push, and without `--force` the
fetch of the remote ref is rejected or lags behind.

### 3. Build

```sh
npm i
rm -rf dist
npm run build
```

Then `git status --porcelain`: if `npm i` modified `package-lock.json` (a sign that
Dependabot's lockfile is not the one npm would regenerate) **mention it in the report** and
restore it with `git restore package-lock.json`, so the working tree stays clean.

### 4a. Build OK → wait for CI, then merge

Wait in the background (poll 30s, timeout 20 min) until the checks of the **new** SHA are
complete:

```sh
gh pr checks <N> --json name,bucket,state
```

Green = no check in the `fail` or `cancel` bucket and nothing `pending` (`skipping` is fine:
it's CodeQL's bucket). If a check fails → **don't merge**, report it, move on.

```sh
gh pr merge <N> --squash --delete-branch
```

### 4b. Build failed → stop on that PR

**Don't merge.** Tell the user: PR number, dependency, failed command and the relevant
excerpt of the output. It needs to be handled by hand.

Go back to `main` (`git checkout main`) but **keep the local branch** so the user can
inspect it — say so explicitly in the report — and move on to the next PR.

### 5. Cleanup

```sh
git checkout main && git pull --ff-only origin main
git branch -D <branch>
git ls-remote --heads origin <branch>     # must be empty
# only if the remote branch is still there:
git push origin --delete <branch>
git fetch --prune origin
```

Then restart from step 1 with the next PR, from an up-to-date `main`: that way the next
PR's rebase is real and not a no-op.

## Stop rules (non-negotiable)

- **Never** merge a PR whose local build failed or whose CI checks are not green.
- **Never** commit or push directly to `main`.
- **Never** use `--force` towards `origin`.
- **Never** retry forcing a merge that GitHub refused: just report it.
- **Never** resolve conflicts on a Dependabot PR by hand: that is Dependabot's job, request
  a rebase or report it.
- Don't touch PRs outside the requested filter, nor drafts, nor human PRs.

## Final report

Always end with a table, one row per PR:

| PR | Dependency | Rebase | Build | CI | Merge | Branch |
|----|-----------|--------|-------|----|----|--------|

plus, in plain words, the list of **what is left to handle by hand** (skipped PRs and why,
local branches kept for inspection, lockfiles that `npm i` rewrote).

Closing checks:

```sh
git log --oneline -8                              # one squash commit per merged PR
gh pr list --state open --json number,title       # no PR left within the filter
git branch --list 'dependabot/*'
git ls-remote --heads origin 'dependabot/*'
```
