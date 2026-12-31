# Solution verification

Customer walkthroughs live in the [notebooks](../solutions/notebooks/index.md). This directory contains internal regression fixtures. Run `pnpm test:solutions` from the repository root. The runner starts a disposable runtime, verifies committed packages and exercises the workers and edge cases. Pass story numbers to `node scripts/test-solutions.mjs` for a subset.

- `workspace.mjs` creates a temporary workspace and binds simulated providers. The tests in each folder verify results against independent company records.
- `verify.mjs` dispatches numbered cases and variants for verification and stress tests. It has no interactive launcher.
- [Local systems](local/README.md) and the provider checks require separate disposable services. From `agents/` run `node solution-tests/connections/check.mjs --acme` for the local purchase API or `node solution-tests/connections/campaign-sql/check.mjs` for the isolated register. These can create test infrastructure.
- The optional [offline export utility](../tools/campaign-export/README.md) also ships as a separate download. The Solutions branch contains no JavaScript runners.

The notebook checks cover input files, provider defaults, cell structure, optional model use and printed code. A live model comparison needs an explicit run. Never point an interruption trial at an operating service.
