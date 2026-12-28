# Vendored test fixtures

The files under `testdata/` come from
[publiccodeyml/libpubliccode](https://github.com/publiccodeyml/libpubliccode), at `v5.4.3`
(commit `b3ea08079b3b80d49bc65d8c82d3c4f91286659f`), unmodified, keeping the source tree layout.

They are the fixtures of the parser's `_NoNetwork` tests:

- `testdata/v0/valid/no-network/`
- `testdata/v0/invalid/no-network/`
- `testdata/v0/valid_with_warnings/no-network/`

Copyright the publiccodeyml/libpubliccode authors. They are licensed under the
European Union Public Licence v. 1.2 (EUPL-1.2): see `LICENSE.EUPL-1.2`.

Do not edit these files by hand: regenerate them with `npm run e2e:fixtures`
(see CONTRIBUTING.md). `SOURCE.json` records the origin.
