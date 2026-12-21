# Contributing to this standard

🙇‍♀️ Thank you for contributing!

We – the maintainers and contributors of this project – understand that
a standard like this can only be set in collaboration with as many public
technologists, policy makers and interested folk as possible. Thus we
appreciate your input, enjoy feedback and welcome improvements to this project
and are very open to collaboration.

We love issues and pull requests from everyone.

## Problems, suggestions and questions in Issues

Please help development by reporting problems, suggesting changes and asking
questions. To do this, you can [create a GitHub
Issue](https://help.github.com/articles/creating-an-issue/) for this project in
the [GitHub Issues for
  publiccode.yml Editor](https://github.com/italia/publiccode-editor/issues).

You don't need to change any of our code or documentation to be a contributor!

## Documentation and code in Pull Requests

If you want to add to the documentation or code of one of our projects you
should make a Pull Request. 

If you never used GitHub, get up to speed with [Understanding the GitHub
Flow](https://guides.github.com/introduction/flow/).

This project is [licenced AGPL-3.0-or-later](LICENSE.md), which means you are
granted the freedoms to read, execute, change and redistributed the code with
the same license. 

### 1. Make your changes

Add your changes in commits [with a message that explains
them](https://robots.thoughtbot.com/5-useful-tips-for-a-better-commit-message).
Document choices or decisions you make in the commit message, this will enable
everyone to be informed of your choices in the future.

If you are adding code, make sure you've added and updated the relevant
documentation and tests before you submit your pull request. Make sure to write
tests that show the behaviour of the newly added or changed code.

#### Bumping publiccode-parser-go

The validator embeds `github.com/italia/publiccode-parser-go` (see
`src/wasm/go.mod`), and the e2e suite vendors that parser's NoNetwork test
fixtures in `e2e/fixtures/`, pinned to the same version. A Jest test
(`scripts/fixtures-source.spec.ts`) fails while the two differ, so a parser bump,
Dependabot's included, fails until the fixtures are refreshed:

1. `npm run e2e:fixtures -- --ref vX.Y.Z` (without `--ref` it uses the version in
   `src/wasm/go.mod`);
2. review `e2e/expectations.json` against the new `_NoNetwork` tables of the
   parser's tests;
3. commit the result together with the parser bump.

Never edit the files in `e2e/fixtures/` by hand.

### 2. Pull Request

When submitting the pull request, please accompany it with a description of the
problem you are trying to address and the issue numbers that this Pull Request
fixes/addresses.

### 3. Improve

All contributions have to be reviewed by someone.

It could be that your contribution can be merged immediately by a maintainer.
However, usually, a new Pull Request needs some improvements before it can be
merged. Other contributors (or helper robots) might have feedback. If this is
the case the reviewing maintainer will help you improve your documentation and
code.

If your documentation and code have passed human review, it is merged.

### 4. Celebrate

Your ideas, documentation and code have become an integral part of this
project. You are the Open Source hero we need! 

In fact, feel free to open a PR to add your name to the [`AUTHORS`](AUTHORS.md)
file and get eternal attribution.

---

For more information on how to use and contribute to this project, please read
the [`README`](README.md).

Maintainers: see [`RELEASE`](RELEASE.md) for how a new version is cut.
