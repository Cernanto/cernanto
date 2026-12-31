# The Cernanto web UI

A console for the plane, served by the plane's own gateway: the agents
on the left as the people of a chat app, each agent's calls as a
conversation with the agents it talks to, a box that calls one of its
functions, its source, its code, its settings and its accounts beside
them.

The installed UI is a client of the gateway's OpenAPI document, as
the cli is: what a screen shows is an answer of the gateway, and what it
does is an operation of the gateway. It holds no logic of the plane and
keeps no state but what a reader would lose nothing by losing: the look,
the clock, the favorites, and the drafts of sources not deployed yet,
all in the browser's own storage.

## Installed and website consoles

The website builds a second Vite target from this folder. It opens in
Demo, with no backend or account. The orange DEMO mark identifies the
browser simulation. The installed build starts on the platform that
served the UI and contains no simulator.

### Connect to a platform

Open the platform dropdown beside the Cernanto logo in either console.
Select a saved platform or choose **Add platform** and enter the platform
address, for example `https://cluster.example.com`.
Remote connections require HTTPS. HTTP is available on loopback for a
local development platform. Chrome may ask for local network access.

On the target platform, run `cernanto token create browser` and enter only
the token value. A token grants full operator access. Only enter one
on a trusted release of the console, and verify the destination first.
Revoke it with `cernanto token revoke browser`. Use a unique token name
if you connect several browsers.

The first request checks the platform's namespace list before switching.
The same tab reloads the console from its original address, with API traffic
and streams going directly to the selected platform. The platform needs
the updated Cernanto router or a compatible API front. It must accept
the exact console origin and handle OPTIONS and bearer authentication
for `/api/cernanto/api/v1/`. The built-in router allows
`https://cernanto.com`, `http://127.0.0.1:7434` and `http://localhost:7434`.
Other loopback console ports can connect to a local platform over loopback.
There is no requirement to serve UI files on the target.

The platform chooser shares its saved address book with **Other platforms**
on the same browser origin. The active platform's name and kind can be
edited below the list. Drafts, agent files and notebook runs have
separate storage per platform. The operator token stays in a shared worker
in memory. Only a tab-specific handle survives a namespace change or
reload. Switching away, token revocation or losing the worker requires
entering a token again. In the installed UI, select the original platform
to return to its usual access without a second token. The website alone
offers **Simulated platform**.

### Build and preview

After installing workspace dependencies, run `pnpm --dir infra/web run preview`
from the repository root. Open `http://127.0.0.1:4173/ui`. The website
build includes the demo in its own staging folder and leaves the installed
UI bundle alone. `pnpm --dir ui run build:demo` also creates a standalone
static tree under `ui/dist/demo` after the CLI and package format are built.
Serve its `ui.html` and `ui-reset.html` at the clean paths on one origin.

Click the Cernanto logo in the website console to return to the homepage.
Reopening the demo keeps your work. In the installed console the logo opens Agents.

The static entry pins a browser profile to a build. Keep old folders
under `assets/site/ui/` available when publishing a new one. To start over
on the current build, open the platform dropdown in Demo and select the
reset icon beside **Simulated platform**, then confirm **Reset demo**.
The website footer also offers **Reset demo**. Both clear local demo
data and preserve saved platforms and their data. A reset opens a fresh
workspace immediately. If a suspended tab keeps an old database open,
the browser finishes deleting it when the connection closes. The **×** beside an
inactive saved platform removes just its link.

### Maintaining the simulation

- `src/demo/build.mjs` checks the release notebooks and package
  records. It takes the two project snapshots from the existing branch
  builders. Review changes to executable TypeScript and its imports
  before changing the allowlist in `src/demo/programs.json`. The
  worker can only load prebuilt modules. Visitor input is data.
- `src/demo/gateway.ts` and `workspace.ts` answer the gateway requests.
  `catalog.ts` answers the four public catalog readers offline.
  `deploy.ts` selects supported source edits. Keep the matching worker
  templates and the displayed source, tests and code in sync.
- `engine.ts`, `worker.ts` and `store.ts` run the packages and journal
  calls, timers and effects. `decisions.ts` implements limited model
  decisions. `documents.json` holds text from the supplied PDFs indexed
  by file digest. Recheck the examples when a sample changes.
- Run `pnpm --dir tests/ui run test:demo --offline` to check the website
  build without starting a backend. Chrome runs offline with a fresh
  profile. The test driver supplies static files from disk and rejects
  requests outside the build. The platform comparison is skipped.
- Run `pnpm --dir tests/ui run test:demo` for the Chrome suite, including
  the comparison with a disposable local test plane. It requires the
  built workspace and Chrome. The platform switch test runs with
  `node --import tsx --test tests/ui/browser/servers.mjs`. It creates
  two disposable platforms. One serves the installed console. The other
  accepts API requests from both consoles, with its own UI blocked.
  A supplied site directory skips the site
  build. To run one case, use
  `node tests/ui/browser/demo.mjs <site-directory> damages` or replace
  `damages` with `api`, `screens`, `map`, `projects`, `edits`, `timing`, `recovery` or
  `storage`. The generated `coverage.json` lists the scope of the build.
  It is an inventory. Use test results to decide what passed.

A tagged website uses the matching clean release inputs. Tags predating
the demo keep their existing installation links. Review the reference
comparisons, language coverage, browser support and first-time user
study before promoting a release.

## How it is made

A static single-page app in React and TypeScript, built by Vite into
`dist/`: one document, its scripts under `js/` and its stylesheet under
`css/`, the font and the drawings carried inside them. Those are the
three kinds of file the gateway serves, at `/`, `/ui/js/` and
`/ui/css/`.

One more script rides with them, `js/third-party-notices.js`: the
notices of what the built files carry of other parties, every package
a script holds code of, the stylesheet's framework, the font and the
drawings, each with the license it came under. The build makes it, it
is one comment, and the document never loads it.

It ships as a platform agent, `cernanto/ui`: a module that carries the
same three kinds of file as its granted folder, `cernanto/ui/bundle/`,
and answers them to the gateway. So the UI reaches a plane as every
platform agent does, inside its package, and a plane serves the UI its
`cernanto/ui` package holds.

- `scripts/gateway-client.mjs` makes the gateway client under
  `src/gateway/` from `cernanto/api/openapi.yaml`, by the generator
  and the script the cli uses. It is made before every build, type-check
  and lint, and is never committed.
- `src/model/` reads what the plane answers: a call's records as a
  conversation, a contract as a form, a source as its labels.
- `src/api/` asks the gateway, and follows its three streams.
- `src/screens/` are the screens; `src/components/` what they share.
- `src/styles/tokens.css` holds the look: the site's tokens under the
  site's names, and the UI's own tones beside them.

## Working on it

```sh
pnpm install
pnpm --filter @cernanto/package-format run build
pnpm -C ui run dev         # Vite's own server on 5183, passing the API on to the dev plane
pnpm -C ui run build       # into ui/dist, to look at the bundle itself (vite preview)
pnpm -C ui run typecheck
pnpm -C ui run lint
```

With the dev plane up (`cernanto dev`), a screen is written and looked
at on the dev server, `http://127.0.0.1:5183/ui/`: an edit shows as the
file is saved, and every request goes on to the plane.

The plane's own address, `http://127.0.0.1:7434/`, shows the UI that
was landed last. A landing lays the bundle in the agent's folder and
deploys the agent, and the gateway restarts onto it:

```sh
pnpm -C ui run land                  # into cernanto/ui/bundle
cernanto deploy cernanto/ui
```

The bundle and the agent's package are committed with the change they
carry, so the UI is landed by the batch of work and not by the edit.
