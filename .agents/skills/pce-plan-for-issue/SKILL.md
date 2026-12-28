---
name: pce-plan-for-issue
description: Given a GitHub issue number, read the issue and the relevant code and produce an implementation plan that ends with this repo's fixed delivery workflow (assign, linked branch, optional worktree, commit, PR, developer review, squash merge, cleanup). Use when the user asks to plan, start or work on issue #N.
---

# Plan for issue

Turns a GitHub issue of this repository into an implementation plan. Every plan ends
with the same delivery workflow, so that all issues go from "open" to "merged and
cleaned up" in the same way, whichever coding agent runs it.

## Input

One required argument: the **issue number** (e.g. `681` or `#681`). If it is missing,
ask the user for it before doing anything else.

## Hard rule: plan first, act later

This skill **only produces a plan**. Until the user explicitly approves it:

- run read-only commands only (`gh issue view`, `gh api` GETs, `git log`, reading files);
- do **not** assign the issue, create branches, edit files, commit, push or comment.

Once the plan is approved, execute the delivery workflow step by step, stopping at
every point marked **Ask the user** or **Stop**.

## 1. Gather context (read-only)

```sh
gh issue view <N> --json number,title,body,state,labels,assignees,comments,url
gh api user --jq .login        # the current user, who will become the assignee
```

- If the issue does not exist or is closed, stop and tell the user.
- If it is already assigned to someone else, point it out in the plan.
- Read `AGENTS.md` for the repo's commands, constraints and architecture, then read the
  code the issue touches. Prefer reusing existing helpers and patterns over new code.
- If the issue is ambiguous, ask the user before writing the plan instead of guessing.

## 2. Plan format

Present the plan in the chat (do not save it to a file), with these sections:

1. **Context.** What the issue asks for, why, and the intended outcome. Link the issue.
2. **Changes.** Files to create or modify, the approach, and existing functions or
   utilities to reuse (with paths). For changes that repeat a pattern across many
   files, describe the pattern once and list a few representative paths.
3. **Verification.** The checks that apply: `npm run lint`, `npm run test` (or a
   targeted `npx jest <file>`), `npm run build`, e2e tests or a manual check in the
   running app when the change touches the UI.
4. **Commit type.** Propose a Conventional Commit type (`feat`, `fix`, `chore`,
   `docs`, `test`, …). The squash-merge message is the PR title, the PR title is the
   issue title, and release-please derives versions and changelog from it (see
   `AGENTS.md` → Releases). If the issue title is **not** already a valid Conventional
   Commit, warn the user and ask whether to keep it or use an adjusted title for the PR.
5. **Delivery workflow.** The steps in section 3 below, filled in with the concrete
   issue number, branch name, PR title and worktree path.

Then stop and wait for the user's approval.

## 3. Delivery workflow (runs only after approval)

Placeholders: `<N>` issue number, `<slug>` short kebab-case summary of the title,
`<branch>` = `<N>-<slug>`, `<title>` the PR title agreed in the plan, `<PR>` PR number.

### 3.1 Assign the issue

```sh
gh issue edit <N> --add-assignee @me
```

### 3.2 Create the branch on GitHub, linked to the issue

```sh
gh issue develop <N> --base main --name <branch>
git fetch origin
```

### 3.3 Check out the branch locally

**Ask the user**: use a git worktree or a plain checkout?

- Worktree:
  ```sh
  git worktree add ../publiccode-editor-<N> <branch>
  cd ../publiccode-editor-<N>
  npm ci && npm run build:licenses   # node_modules and src/generated/ are per worktree
  ```
- Plain checkout (the working tree must be clean first):
  ```sh
  git checkout <branch>
  ```

### 3.4 Make the changes

Implement the plan, then run the verification it lists. Fix failures before going on.

### 3.5 Commit and push

```sh
git add <files>
git commit -m "<type>: <description>"
git push -u origin <branch>
```

### 3.6 Open the pull request

```sh
gh pr create --base main --head <branch> --title "<title>" --body "Closes #<N>

<short summary of the changes and how they were verified>"
```

### 3.7 Developer review

**Stop.** Share the PR URL and ask the developer to review it personally. Do not go on
until they explicitly say the review is OK.

- Apply any requested changes with new commits on the same branch, push, and ask for
  review again.
- Check that CI is green: `gh pr checks <PR> --watch`. A CodeQL `NEUTRAL` result is
  not a failure.

### 3.8 Squash merge

Only after the developer's explicit OK and with CI green:

```sh
gh pr merge <PR> --squash --subject "<title>" --body ""
```

### 3.9 Clean up

```sh
# remote branch: the repo deletes it on merge, but check
git ls-remote --heads origin <branch>
git push origin --delete <branch>          # only if the previous command printed it

# worktree, if one was used: run from the main checkout
git worktree remove ../publiccode-editor-<N>

# local branch: -D is needed, -d refuses after a squash merge
git checkout main && git pull --ff-only origin main
git branch -D <branch>
```

Report to the user: PR URL, merge commit, and that the branch and worktree are gone.

## Never

- Merge without the developer's explicit OK, or skip the review step.
- Force-push to `main` or push directly to it.
- Take any action with side effects before the plan has been approved.
