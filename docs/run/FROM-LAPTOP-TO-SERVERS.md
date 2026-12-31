<a id="from-your-laptop-to-your-servers-production-runs-the-package-that-passed-its-tests"></a>

# Deploy a tested package from your laptop to your servers

[Documentation](../README.md) · [Project README](../../README.md)

Your bus alert agent works on your laptop. What has to change before you put it into production on Monday? Over two evenings you've taught it to turn a dispatcher's note about a detour on route 14 into a text message for riders on that route. A model reads the note and chooses the tools to send the alerts.

Now suppose production needs a Dockerfile, a queue for the morning rush, a scheduler for the 5 a.m. summary and a deployment pipeline. You also move the messaging provider's key from a `.env` file into a secrets manager. None of those pieces ran in your laptop tests. The model still chooses its steps on each run. One morning it takes a path you never saw in testing, and riders on route 41 get a text saying their bus isn't coming.

Each of those parts is standard, and a team that already runs them knows where to look when one fails. But the tests you trust ran on the first program, and production runs the second. I don't trust a test that passed on a program production doesn't run.

A deploy checks the package beside each source. If it is current and verified, the CLI can send that exact file to another plane. The file digest lets you check that the server received the same bytes. A local deployment can demonstrate this step. Testing a server installation also requires checking the remote context, network, accounts and storage.

The [late-fee example](../inside/INSIDE-A-COMPILE.md#three-more-deploys-and-what-each-one-kept) shows what changes when you edit a rule. The compiler updates code and tests as needed. A deploy of the unchanged result can report `nothing to compile`.

For route 14, the same tested code runs on your laptop and on the servers. It decides which tools to call and which riders to contact. The code can ask a model to identify the route in the note. A model might still mistake route 14 for route 41, but its answer can only select a branch the code already contains.

Each plane uses its configured engine to assess a new note. On replay, the runtime reuses any answer already recorded ([Judgments](../write/JUDGMENTS.md#the-model-decided-once)). If the dispatcher's form has a field for the route, the code can read route 14 directly without a model call.

Your servers run the same host job as your laptop: the release's `cernanto/host` package, which starts the copies the plane places on each machine. npm supplies the CLI and the runtime. The runtime lists the platform packages for its release. The installer downloads them from the Cernanto registry and checks them against the list ([Install the release](../RUNNING-A-PLANE.md#install-the-release)). Setting up the servers is the operator's work. The server guide, [Running a plane on your own servers](../RUNNING-A-PLANE.md), says it fits an afternoon. After that, moving an agent to the servers is a deploy of its committed package.

<a id="where-the-second-programs-parts-went"></a>

## What the runtime already provides

Each part the scene added already has a place on a plane, the same on your laptop and on your servers:

- **The Dockerfile.** A package that uses npm carries its lock. Each plane lays the package out into the folder its copies run from and installs the npm packages at the lock's versions ([What the plane makes from it](../inside/THE-PACKAGE.md#what-the-plane-makes-from-it)). The host job starts the copies as processes.
- **The queue.** A task, service or worker records an outgoing call in its journal before sending it. If the receiving copy is busy, it asks the sender to try again. The sender keeps retrying until it records an answer ([The road between two copies](../inside/A-CALL-IS-A-FUNCTION-CALL.md#the-road-between-two-copies)). After a crash, replay uses the answers already in the journal ([The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md)).
- **The scheduler.** The 5 a.m. summary is a worker, an agent that keeps its own time. Its timer is the runtime's own and is recorded in its journal, so a crash doesn't lose it ([The clock](../write/WAITING.md#the-clock)).
- **The secrets manager.** The provider's key is the agent's account. The first call that needs it asks you for it, and the plane's auth agent keeps it sealed ([Accounts and sign-ins](../write/ACCOUNTS-AND-SIGN-INS.md)).
- **The pipeline.** It runs `cernanto deploy`, the same command you run on the laptop, under a context and an operator token of its own. The rest of this guide shows how.

<a id="give-the-servers-a-name-on-your-laptop"></a>

## Connect your CLI to the servers

Your current CLI context selects the plane you're working with. When you ran `cernanto dev`, it saved the plane on your laptop as `local`. The first server startup creates the initial operator token once. Run these commands as root on the server. The first follows startup and the second prints the token.

```sh
journalctl -u cernanto-host -f
cat /var/lib/cernanto/secrets/operator-token
```

Run the remaining commands on your own machine. They come from the server guide ([The first start](../RUNNING-A-PLANE.md#the-first-start)):

```sh
cernanto login https://plane.example.com --token <the operator token> --name prod
cernanto ls -n cernanto       # the platform's agents
cernanto cluster hosts        # the hosts, their memory and their pressure
```

Use the HTTPS address of your proxy, described in the next section. A bare hostname selects plain HTTP on port 7434. Before saving anything, `login` checks the plane's health endpoint using your machine's certificate trust settings. If the endpoint doesn't respond, it saves nothing ([`login.ts`](../../cli/src/login.ts)). This check doesn't test the token. An invalid token fails on the next command.

After the check, the CLI saves the URL and token as `prod` in `~/.cernanto/contexts.json` and selects that context. Check that `cernanto ls -n cernanto` shows the platform agents as ready and `cernanto cluster hosts` shows every host as ready. A server has no machine login, so you need to configure the coding assistant and its credentials yourself. It compiles agents there and handles judgments by default ([The engines and their keys](../RUNNING-A-PLANE.md#the-engines-and-their-keys)).

Run `cernanto context` to list the planes this machine knows. A star marks the current context. Use `cernanto context local` to switch back or `cernanto --context prod ls` to query production once without switching.

<a id="the-front-is-yours"></a>

## Set up TLS in front of the runtime

You provide the TLS endpoint. The server guide explains where to put it ([Reaching the plane from outside](../RUNNING-A-PLANE.md#reaching-the-plane-from-outside)), "The plane speaks plain http on port 7434, on every server, and nothing of the plane terminates TLS. Put in front of it what you already use for that: a load balancer of your cloud under a certificate of your own name, or a reverse proxy. Your laptops and pipelines reach the plane there, by its https address."

The proxy address determines whether the runtime requires a token. The proxy "comes to the plane at a server's private address, never at the loopback. A request made on the server itself, at `127.0.0.1:7434`, is the operator's with no token, which is how you work at the server's own terminal; every other request carries an operator token." The router handles requests on the plane’s port. For the router to treat a request as local, the peer must use loopback and the `Host` header must name a loopback host. The request must have neither a `Forwarded` nor an `X-Forwarded-For` header, and it can’t come from a page on another site ([Who may come in](../../cernanto/router.cern.md#who-may-come-in)).

If your proxy sets either forwarding header, the token rule applies wherever the proxy runs. Requests through the proxy need an operator token with three exceptions. The `login` command reads the health route `/healthz`, and browsers need the OAuth landing page and the web UI’s files. The next rule keeps port 7434 "open to the front alone and never to the world: an operator token would travel in clear". The plane keeps a request open for the whole call. If the proxy measures activity only by bytes transferred, set its idle timeout long enough for a quiet call to finish.

Check the proxy from outside the server. The command `curl -s -o /dev/null -w '%{http_code}\n' https://plane.example.com/api/cernanto/api/v1/ls` answers `401`, and the same request with the header `Authorization: Bearer <the operator token>` answers `200`.

<a id="what-a-deploy-to-the-servers-does"></a>

## What happens when you deploy to a server

From the workspace, with `prod` current, a bare `cernanto deploy` takes every agent the workspace holds a source for. It checks whether each package is current before it uploads anything (`packageCurrency` in [`landing.ts`](../../cli/src/deploy/landing.ts)). A package is current when it names its agent and nothing it was compiled from has moved:

- the source's SHA-256 hash is the `sourceHash` its manifest records
- the source's `License:` and `Copyright:` lines match the manifest's
- the files the source is granted are the ones the package carries
- every agent it pins that the workspace holds still offers the contract it was compiled against

The CLI uploads each current package the plane doesn't already have. It identifies each file by its digest, `sha256:` followed by the file's SHA-256 hash. The CLI then sends one request to deploy the workspace packages in dependency order. A package taken from the registry lands on its own ([Taking an agent from the registry](../write/SEARCH-AND-REGISTRY.md#taking-an-agent-from-the-registry)). If the plane rejects the batch, the CLI retries one package at a time to identify which package needs compilation.

The plane in your current context compiles any outdated packages with its configured coding assistant. The CLI sends the workspace files, excluding `node_modules` and names that start with a dot. It identifies packages by their digests. The log says why, as in `its source moved since the package was compiled; compiling it`. The coding assistant also helps diagnose failures if a test fails during verification.

For a source package deployed with `--no-verify`, a subsequent normal deploy can run the gates and live tests before recording the verification stamp. Workers, interfaces and loops have no live verification stamp. Packages from another publisher land as provided. Check their provenance before trusting them.

## Staging and production on one plane

The author's guide puts promotion in one line: "a deploy of the same commit onto another plane, or into another namespace of the same one: the bytes the first verified land as they are, in dependency order" ([Your project](../WRITING-AGENTS.md#your-project)). So the servers' plane can hold staging beside production, each as a namespace under the same agent ids. With `prod` current:

```sh
cernanto namespace create staging
cernanto deploy -n staging
cernanto deploy -n default
```

Run both commands from the same checkout without editing anything between them. Both deployments use the same package files. An ID in `staging` resolves to an agent in that namespace or to a shared platform agent. Each namespace keeps its own settings and logins, so staging can use a provider's test account while production uses its live one. `cernanto context prod -n staging` sets `staging` as the namespace a command acts in when it names none. `-n default` still sends a deploy to production, whatever the context keeps ([Run staging beside production with namespaces](../NAMESPACES.md)).

## A token for each laptop and each pipeline

With `prod` current, `cernanto token create ci` mints a token on that plane. It prints the line to paste on the other machine once, `cernanto login https://plane.example.com --token <the token>`, with the url your context names. That line has no `--name`, so the context on the other machine is named after the plane's host. The auth agent's [source](../../cernanto/auth.cern.md#the-operator-tokens) asks for "32 bytes of strong randomness in base64url" and a record that "keeps `{name, sha256, createdAt}`". The record holds the token's hash alone, so the printed line is the only time you see the token. A colleague's laptop gets its own token the same way, under its own name. A pipeline keeps its token among its secrets and deploys the way you do, from a checkout of the commit, packages included:

```sh
npm install -g cernanto
cernanto login https://plane.example.com --token <the pipeline's token> --name prod
cernanto deploy -n default
```

`-n default` names production explicitly. Logging in again under an existing context's name leaves that context's saved namespace in place, so a bare deploy could land somewhere else.

`cernanto token list` shows token names, creation times and revocation status. The auth agent does not track use, so the LAST USED column cannot establish whether someone used a token. `cernanto token revoke ci` revokes the named token. A subsequent request using it receives HTTP 401.

The [router](../../cernanto/router.cern.md#who-may-come-in) checks each operator token against the auth agent using its hash. The check has a twenty-second deadline from receipt of the headers. If the check times out, the request is refused with HTTP 503 and `Retry-After: 1`. The plane treats the bootstrap token separately.

`bootstrapToken` reads the plane's first token from its file, `secrets/operator-token`, and the bearer is compared with that file. For every token minted since, the router asks the auth agent by the token's hash, and the auth agent reads its records afresh each time. The first token isn't one of those records, so `token list` doesn't show it and `token revoke` can't end it. Use it for the first login, then give each laptop and pipeline a token of its own that you can revoke. Every operator token acts in every namespace, since a namespace is a name with no permissions of its own ([Limits of a namespace](../NAMESPACES.md#limits-of-a-namespace)). Publishing to the registry takes a registry token instead. Mint one with `cernanto registry token create <name>`, and the pipeline passes it to `cernanto registry login --token-stdin` ([Publishing an agent of yours](../write/SEARCH-AND-REGISTRY.md#publishing-an-agent-of-yours)).

<a id="recorded-packages-landed-as-they-stood"></a>

## Two deployments that reused the tested package

Compare two deployments of an unchanged package. In the [late-fee example](../inside/INSIDE-A-COMPILE.md#three-more-deploys-and-what-each-one-kept) the last deploy reused the previous compile. In the [Stripe example](../write/ACCOUNTS-AND-SIGN-INS.md#recorded-the-ask-whole) the package was already verified, but the first call still needed credentials in its new namespace. Verification travels with the package. Accounts stay on their own plane.

## Where it stops

The plane provides neither TLS nor an address that still answers when a server dies. Both belong to the front you put before the plane. Behind the front the plane speaks plain http, so a token sent straight to port 7434 from outside would travel in clear. That's why the server guide opens that port to the front alone.

A plane's records also stay on that plane. The packages travel, but everything the first plane kept stays in its store. You set the settings and logins again on the servers, and the counter there starts at 1 ([The store](../inside/THE-STORE.md#where-it-stops)). A sign-in by consent in the browser also needs the plane's callback pointed at your front, a setup we haven't tested on servers ([Accounts and sign-ins](../write/ACCOUNTS-AND-SIGN-INS.md#where-it-stops)).

## Try it

With `cernanto dev` running ([Quickstart](../../README.md#quickstart)), try the check on your laptop's plane first. Use a namespace of its own, so this deploy is the counter's first there:

```sh
git clone https://github.com/cernanto/cernanto
cd cernanto/agents
cernanto --context local namespace create check
shasum -a 256 examples/basics/.cern/counter.cern
cernanto --context local deploy -n check examples/basics/counter -o json
```

The deploy lands the counter with nothing to compile and asks for no coding assistant. That holds on any clone: the package is verified, it names no file besides its source, and the repository keeps a source's line endings unchanged on every system. In the deploy output, find the counter under `landed`. The hex after `sha256:` in its `digest` matches the hash that `shasum` printed. Only compare them on an agent's first deploy into a namespace. Where an agent already runs with the same content and the same pins, the plane keeps the digest of the running entry. `cernanto --context local namespace delete check` removes everything again.

On a plane of servers, run the server guide's `curl` check from outside first. Then repeat the check above with `--context prod` in place of `--context local`. Mint a token for a second machine, log in there with the line it prints, then revoke it, and that machine's next command is refused with the token's name.

Without Cernanto, take the last agent you moved to production and list what runs there that never ran under your laptop's tests.

## Where to go next

- [The package](../inside/THE-PACKAGE.md#the-same-bytes-from-the-laptop-to-the-servers), for the four hashes a package goes by and what each plane makes of it.
- [Running a plane on your own servers](../RUNNING-A-PLANE.md), for the whole procedure, from the install to the upgrade.
- [Running on several servers without changing the agent](SEVERAL-SERVERS.md), for a plane of more than one server.
- [Inside a compile](../inside/INSIDE-A-COMPILE.md), for the compile that writes the package.
- [CLI reference](CLI.md#cernanto-login), for every option of the commands above.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
