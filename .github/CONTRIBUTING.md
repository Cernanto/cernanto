<!-- SPDX-License-Identifier: Apache-2.0 -->

# Contributing

Cernanto grows by agents shared. The surface open to everyone is the
language's: agents, examples, interfaces, the guides, and the runtime
that runs them.

## Where contributions go

- **An agent you wrote.** Post its source in Discussions under Show and tell. A source
  is a readable post, and other people's sources are how the language
  learns what it needs next.
- **An example.** Open a proposal issue first, in a few sentences, then
  a pull request under `agents/examples/`; one that reaches an outside
  service goes under `agents/examples/connections/`, and one that serves
  mail or chat implements one of the two interfaces under
  `agents/interfaces/`. Its README shows the deploy and one call.
- **A problem.** Open an issue with the smallest source that reproduces it.
  A fix to a platform agent under `cernanto/` is a sentence in that
  agent's source, which the maintainers recompile: the package beside the
  source is the compiler's output, judged by its tests, and is never edited
  by hand.
- **A runtime, process package or cli patch.** Welcome, small and with
  its tests where the package carries them. The process package
  (`runtime/process`) with the host job is the whole of what runs a
  plane on one machine or on many, the plane's coordination, the port
  forwarding, the upgrade and the snapshots included; the maintainers
  verify a patch against the test tiers that run on their own
  infrastructure (a local tier of three hosts and a lab of two
  servers) before it lands.
- **The guides.** [The documentation index](../docs/README.md) links the
  authoring, operation, compilation, comparison and setup guides. These
  guides and the READMEs take corrections and clearer sentences by pull
  request.

## How a change lands

This repository is published from the maintainers' tree. A pull request
is reviewed here; when it is accepted it is applied to that tree with
your authorship and appears here with the next publication, and the pull
request is closed with a reference to the commit that carries it.

Every contributor signs the Contributor License Agreement in
`.github/CLA.md` before their first change is merged.

## Style

- Every source file begins with the two-line header of its folder's
  license. The root `LICENSE` is the map.
- Commit subjects read `type(scope): what changed`, lowercase, under 72
  characters. Types: feat, fix, refactor, test, docs, perf, build, ci,
  chore.
- English, plain words, no emoji. A comment states a constraint the code
  cannot express; the code says the rest.
- `pnpm run build && pnpm run typecheck && pnpm run lint && pnpm test` is
  what CI runs on every pull request.
