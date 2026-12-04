# Regression tests

Run the whole suite with Node 24 from the repository root:

```sh
node website/scripts/test-website.cjs
```

The existing suite entry point automatically discovers all `test-*.cjs` files in
this directory, in stable filename order. Run one directly when investigating:

```sh
node website/tests/test-flight-checkin.cjs
```

`fixtures/site.cjs` and `fixtures/schedule.cjs` contain synthetic source data only;
importing them runs no tests, builds or network requests. Isolated previews may
reuse those fixtures. Application tools must not import test cases. Production
trip captures and booking evidence stay in ignored private storage.

Keep contract tests with their feature, use synthetic data, and preserve the
separate Google/browser/release evidence requirements. A passing Node suite does
not certify deployment or rendered geometry.
