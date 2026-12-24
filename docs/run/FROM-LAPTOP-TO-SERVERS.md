# From your laptop to your servers: production runs the package that passed its tests

[Documentation](../README.md) · [Project README](../../README.md)

What has to change when an agent that works on your laptop has to work in production? Take the rider alerts for a city's buses. Over two evenings you prototyped an agent on your laptop that turns a dispatcher's note into those alerts: a model reads a note about a detour on route 14 and calls the tools that text route 14's riders. It works on the laptop, and on Monday it has to work in production. So you write a second program around it: a Dockerfile, because production runs in containers, a queue so the morning rush doesn't drop a note, a scheduler for the 5 a.m. summary, the text-message provider's key moved from a `.env` file into a secrets manager, and a pipeline that ships the result. None of that ran under your laptop's tests, and the model still picks its steps on every run. One morning it takes a step it never took on your laptop, and route 41's riders read that their bus isn't coming.

Each of those parts is standard, and a team that already runs them knows where to look when one fails. But the tests you trust ran on the first program, and production runs the second. I don't trust a test that passed on a program production doesn't run.

You write an agent as `<id>.cern.md` in Cernanto, a new programming language whose sources are plain English, and `cernanto deploy` compiles it on your laptop's plane. A plane is the running system: your laptop under `cernanto dev`, or your servers. One session of your coding assistant writes the TypeScript. A second session, which never sees that code, writes tests from the source, and the tester on the plane runs them live before the agent ships. The deploy writes the result beside your source as one file, the package, and you commit the two together. That file reaches your servers byte for byte. A deploy to them finds it current for its source and lands it as it is, under the SHA-256 hash of its bytes, with nothing to compile. Here are the two lines of such a landing, recorded on our laptop's plane for [Inside a compile](../inside/INSIDE-A-COMPILE.md#three-more-deploys-and-what-each-one-kept):

```text
landed late-fee 0.0.0 (sha256:5f0d2777a976...)
landed 1 package; nothing to compile
```

The digest it prints, cut to its first twelve hex digits, is the hash of the file that the deploy before this one compiled and proved. Nothing in the cli's landing asks where the plane runs.

The compiler uses a model too, and it decides once, at the compile: which calls the code makes, in what order and on what condition, what data flows into each, and what each judgment is asked. The live tests run those decisions against the real services in the cases they cover. When a test fails, a judgment reads the failure. Where it finds the code or a test at fault, that side's session repairs it, and the round runs again ([When a test fails](../inside/INSIDE-A-COMPILE.md#when-a-test-fails-the-triage)). The package keeps what passed and says how it got there. The counter example's package, `agents/examples/basics/.cern/counter.cern`, names in its manifest the model that wrote its code, `claude-sonnet-5-5` at `medium`, and its `verified` stamp, `2026-11-11T09:44:09.700Z`. So what was proved on the laptop runs on the servers as written.

Back on route 14, that changes what a misread note can do. Which tools get called, and for whose phones, is code the compile wrote and the tests ran, and it's the same code on both planes. Where the code asks a model which route a note is about, the model answers that one typed question, and its answer picks among the branches the code wrote. It can still misread a 14 as a 41. Each new note is asked afresh, on either plane, by the engine that plane binds, and only an answer already recorded is reused on a replay ([Judgments](../write/JUDGMENTS.md#the-model-decided-once)). What the model can't do is add a step nobody wrote. And if the dispatcher's form already carries the route in a field of its own, the code can read it there and ask no model at all.

Your servers run the same host job as your laptop: the release's `cernanto/host` package, which starts the copies the plane places on each machine. npm carries the cli and the runtime. The runtime carries the list of the platform's packages, which an install pulls from the Cernanto registry and holds to that list ([Install the release](../RUNNING-A-PLANE.md#install-the-release)). Setting up the servers is the operator's work. The server guide, [Running a plane on your own servers](../RUNNING-A-PLANE.md), says it fits an afternoon. After that, moving an agent to the servers is a deploy of its committed package.

## Where the second program's parts went

Each part the scene added already has a place on a plane, the same on your laptop and on your servers:

- **The Dockerfile.** A package that uses npm carries its lock. Each plane lays the package out into the folder its copies run from and installs the npm packages at the lock's versions ([What the plane makes from it](../inside/THE-PACKAGE.md#what-the-plane-makes-from-it)). The host job starts the copies as processes.
- **The queue.** In a task, a service or a worker, a call waits in its journal. It's recorded before it leaves and posted again until its answer is recorded, and a busy copy only tells it to try again ([The road between two copies](../inside/A-CALL-IS-A-FUNCTION-CALL.md#the-road-between-two-copies)). After a crash, a replay answers the steps already recorded ([The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md)).
- **The scheduler.** The 5 a.m. summary is a worker, an agent that keeps its own time. Its timer is the runtime's own and is recorded in its journal, so a crash doesn't lose it ([The clock](../write/WAITING.md#the-clock)).
- **The secrets manager.** The provider's key is the agent's account. The first call that needs it asks you for it, and the plane's auth agent keeps it sealed ([Accounts and sign-ins](../write/ACCOUNTS-AND-SIGN-INS.md)).
- **The pipeline.** It runs `cernanto deploy`, the same command you run on the laptop, under a context and an operator token of its own. The rest of this guide shows how.

## Give the servers a name on your laptop

The cli talks to one plane at a time, the plane of its current context. `cernanto dev` saved your laptop's plane as the context `local`. A server's first start mints the plane's first operator token, once. On the server, as root, the first of these commands follows the start and the second prints the token:

```sh
journalctl -u cernanto-host -f
cat /var/lib/cernanto/secrets/operator-token
```

The rest runs on your own machine, with the server guide's own commands ([The first start](../RUNNING-A-PLANE.md#the-first-start)):

```sh
cernanto login https://plane.example.com --token <the operator token> --name prod
cernanto ls -n cernanto       # the platform's agents
cernanto cluster hosts        # the hosts, their memory and their pressure
```

The url is your front's https address (next section); a bare host would mean plain http on port 7434. Before it saves anything, `login` reads the plane's health route at that address, trusting https certificates the way your machine does, and it saves nothing if nothing answers ([`login.ts`](../../cli/src/login.ts)). It doesn't try the token, so a wrong one is refused at the next command. Then it saves the url and the token as the context `prod`, in `~/.cernanto/contexts.json`, and makes it current. The plane is up when `cernanto ls -n cernanto` lists the platform's agents ready and `cernanto cluster hosts` shows every host ready. A server has no machine login, so you bind and key the plane's coding assistant by hand. It compiles there, and by default it answers the plane's judgments too ([The engines and their keys](../RUNNING-A-PLANE.md#the-engines-and-their-keys)). `cernanto context` lists the planes this machine knows and stars the current one. `cernanto context local` switches back, and `cernanto --context prod ls` reaches the servers for one command without changing the current context.

## The front is yours

The plane ships no front. In the server guide's words ([Reaching the plane from outside](../RUNNING-A-PLANE.md#reaching-the-plane-from-outside)), "The plane speaks plain http on port 7434, on every server, and nothing of the plane terminates TLS. Put in front of it what you already use for that: a load balancer of your cloud under a certificate of your own name, or a reverse proxy. Your laptops and pipelines reach the plane there, by its https address."

The guide's first rule for the front is the one your tokens rest on. The front "comes to the plane at a server's private address, never at the loopback. A request made on the server itself, at `127.0.0.1:7434`, is the operator's with no token, which is how you work at the server's own terminal; every other request carries an operator token." The source of the router, the agent that holds the plane's port, says what counts as made on the server itself: a loopback peer, a `Host` header naming a loopback host, neither a `Forwarded` nor an `X-Forwarded-For` header, and no other site's page behind it ([Who may come in](../../cernanto/router.cern.md#who-may-come-in)). So a front that sets those headers is held to its token wherever it comes from. Through the front, every operation needs an operator token except the health route, `/healthz`, which `login` reads, and two that a browser needs, the oauth landing and the web UI's own files. The next rule keeps port 7434 "open to the front alone and never to the world: an operator token would travel in clear". The last rule is about idle time. The plane holds a request open for as long as its call runs, so a front that counts only a request's bytes needs an idle timeout long enough not to cut a quiet call.

One check tells you the front is right. From outside, `curl -s -o /dev/null -w '%{http_code}\n' https://plane.example.com/api/cernanto/api/v1/ls` answers `401`, and the same request with the header `Authorization: Bearer <the operator token>` answers `200`.

## What a deploy to the servers does

From the workspace, with `prod` current, a bare `cernanto deploy` takes every agent the workspace holds a source for. It checks whether each package is current before it uploads anything (`packageCurrency` in [`landing.ts`](../../cli/src/deploy/landing.ts)). A package is current when it names its agent and nothing it was compiled from has moved:

- the source's SHA-256 hash is the `sourceHash` its manifest records
- the source's `License:` and `Copyright:` lines match the manifest's
- the files the source is granted are the ones the package carries
- every agent it pins that the workspace holds still offers the contract it was compiled against

The cli uploads each current package the plane doesn't hold yet, under its digest: `sha256:` and the SHA-256 hash of the file. Then it asks the plane to land the workspace's own packages in one call, each package before the ones that use it. A package taken from the registry lands on its own ([Taking an agent from the registry](../write/SEARCH-AND-REGISTRY.md#taking-an-agent-from-the-registry)). If the plane refuses the batch, the cli asks again one package at a time, which names the package at fault and sends it to the compile.

Whatever isn't current goes to the compile on the plane the context names. The cli sends the workspace's own files to the plane, leaving out `node_modules` and any name that begins with a dot, and the packages go by their digests. The compile runs on that plane with the coding assistant the plane binds. The log says why, as in `its source moved since the package was compiled; compiling it`. The deploy asks for the plane's coding assistant then, and when a test fails in a package it verifies, for the triage that reads the failure.

A package shipped with `--no-verify` carries no stamp. The servers' deploy lands it as it is, then hands it to the compile, `deployed, not verified`. The compile runs the gates again with no coding session, runs the tests live on that plane and stamps the package. A worker and an interface never carry a stamp, and a package of another publisher lands as it stands, so none of these goes to the compile.

## Staging and production on one plane

The author's guide puts promotion in one line: "a deploy of the same commit onto another plane, or into another namespace of the same one: the bytes the first verified land as they are, in dependency order" ([Your project](../WRITING-AGENTS.md#your-project)). So the servers' plane can hold staging beside production, each as a namespace under the same agent ids. With `prod` current:

```sh
cernanto namespace create staging
cernanto deploy -n staging
cernanto deploy -n default
```

From one checkout, with nothing changed between the two commands, both deploys land the same package files. An id in `staging` leads to staging's own agents and to the platform's. Each namespace keeps its own settings and logins, so staging can use a provider's test account while production uses its live one. `cernanto context prod -n staging` sets `staging` as the namespace a command acts in when it names none. `-n default` still sends a deploy to production, whatever the context keeps ([Run staging beside production with namespaces](../NAMESPACES.md)).

## A token for each laptop and each pipeline

With `prod` current, `cernanto token create ci` mints a token on that plane. It prints the line to paste on the other machine once, `cernanto login https://plane.example.com --token <the token>`, with the url your context names. That line has no `--name`, so the context on the other machine is named after the plane's host. The auth agent's [source](../../cernanto/auth.cern.md#the-operator-tokens) asks for "32 bytes of strong randomness in base64url" and a record that "keeps `{name, sha256, createdAt}`". The record holds the token's hash alone, so the printed line is the only time you see the token. A colleague's laptop gets its own token the same way, under its own name. A pipeline keeps its token among its secrets and deploys the way you do, from a checkout of the commit, packages included:

```sh
npm install -g cernanto
cernanto login https://plane.example.com --token <the pipeline's token> --name prod
cernanto deploy -n default
```

`-n default` names production explicitly. Logging in again under an existing context's name leaves that context's saved namespace in place, so a bare deploy could land somewhere else.

`cernanto token list` shows each token's name, its state, live or revoked, and when it was minted. Its LAST USED column reads `never` for every token, because the auth agent keeps no record of when a token was used. `cernanto token revoke ci` ends one, and the next request that carries it is refused with `unauthorized: the operator token "ci" was revoked`. The router's source asks for this in one clause: a bearer "names a live operator token by its sha256 in hex, asked at each request". Its compiled code does it in this function, in the `code/index.ts` of [`cernanto/.cern/router.cern`](../../cernanto/.cern/router.cern):

```ts
async function authenticate(req: InReq): Promise<{ operator: string } | { refusal: string }> {
  const header = first(req.headers['authorization']);
  const match = header === undefined ? null : /^bearer\s+(\S.*)$/i.exec(header.trim());
  const bearer = match?.[1]?.trim();
  if (bearer !== undefined && bearer !== '') {
    const boot = bootstrapToken();
    if (boot !== '' && sameText(bearer, boot)) return { operator: 'bootstrap' };
    const checked = await tokenCheck(sha256Hex(bearer));
    debug('token check: %s', inspect(checked, { depth: null }));
    if (checked !== null) {
      if (checked.revokedAt !== undefined) {
        return { refusal: `unauthorized: the operator token "${checked.name}" was revoked` };
      }
      return { operator: checked.name };
    }
  }
  if (madeAtThisMachine(req)) return { operator: 'local' };
  return { refusal: UNAUTHORIZED };
}
```

`bootstrapToken` reads the plane's first token from its file, `secrets/operator-token`, and the bearer is compared with that file. For every token minted since, the router asks the auth agent by the token's hash, and the auth agent reads its records afresh each time. The first token isn't one of those records, so `token list` doesn't show it and `token revoke` can't end it. Use it for the first login, then give each laptop and pipeline a token of its own that you can revoke. Every operator token acts in every namespace, since a namespace is a name with no permissions of its own ([Limits of a namespace](../NAMESPACES.md#limits-of-a-namespace)). Publishing to the registry takes a registry token instead. Mint one with `cernanto registry token create <name>`, and the pipeline passes it to `cernanto registry login --token-stdin` ([Publishing an agent of yours](../write/SEARCH-AND-REGISTRY.md#publishing-an-agent-of-yours)).

## Recorded: packages landed as they stood

We recorded no deploy to a plane of servers for this guide. Both landings below ran on our development plane, a laptop.

The landing at the top of this guide was the last of four deploys of `late-fee`, a billing agent written for [Inside a compile](../inside/INSIDE-A-COMPILE.md#three-more-deploys-and-what-each-one-kept). The third deploy moved its cap from 10 percent to 15, and its compile wrote the package once four tests had passed live. The fourth deploy came with nothing changed. It found the package current for its source and landed it under the digest the third had written, without opening a session.

For [Accounts and sign-ins](../write/ACCOUNTS-AND-SIGN-INS.md#recorded-the-ask-whole), we landed the Stripe example's package on 2026-12-05 in a namespace of its own, `docs-demo`, which held no Stripe account. The deploy compiled nothing. The agent's card carried the stamp its live tests had earned against a Stripe sandbox two days before, `verified live 2026-12-03 09:38:44`. The proof came with the file.

## Where it stops

The plane provides neither TLS nor an address that still answers when a server dies. Both belong to the front you put before the plane. Behind the front the plane speaks plain http, so a token sent straight to port 7434 from outside would travel in clear. That's why the server guide opens that port to the front alone.

A plane's records also stay on that plane. The packages travel, but everything the first plane kept stays in its store. You set the settings and logins again on the servers, and the counter there starts at 1 ([The store](../inside/THE-STORE.md#where-it-stops)). A sign-in by consent in the browser also needs the plane's callback pointed at your front, a setup we haven't tested on servers ([Accounts and sign-ins](../write/ACCOUNTS-AND-SIGN-INS.md#where-it-stops)).

## Try it

With `cernanto dev` running ([Quickstart](../../README.md#quickstart)), try the check on your laptop's plane first. Use a namespace of its own, so this deploy is the counter's first there:

```sh
git clone https://github.com/cernanto/cernanto
cd cernanto/agents
cernanto --context local namespace create check
cernanto --context local deploy -n check examples/basics/counter
shasum -a 256 examples/basics/.cern/counter.cern
cernanto --context local contract -n check examples/basics/counter -o json
```

The deploy lands the counter with nothing to compile and asks for no coding assistant. That holds on any clone: the package is verified, it names no file besides its source, and the repository keeps a source's line endings unchanged on every system. In the last command's output, the hex after `sha256:` in the top-level `digest` matches the hash `shasum` printed. Only compare them on an agent's first deploy into a namespace. Where an agent already runs with the same content and the same pins, the plane keeps the digest of the running entry. `cernanto --context local namespace delete check` removes everything again.

On a plane of servers, run the server guide's `curl` check from outside first. Then repeat the check above with `--context prod` in place of `--context local`. Mint a token for a second machine, log in there with the line it prints, then revoke it, and that machine's next command is refused with the token's name.

Without Cernanto, take the last agent you moved to production and list what runs there that never ran under your laptop's tests.

## Where to go next

- [The package](../inside/THE-PACKAGE.md#the-same-bytes-from-the-laptop-to-the-servers), for the four hashes a package goes by and what each plane makes of it.
- [Running a plane on your own servers](../RUNNING-A-PLANE.md), for the whole procedure, from the install to the upgrade.
- [Running on several servers without changing the agent](SEVERAL-SERVERS.md), for a plane of more than one server.
- [Inside a compile](../inside/INSIDE-A-COMPILE.md), for the compile that writes the package.
- [The cli's commands](CLI.md#cernanto-login), for every option of the commands above.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
