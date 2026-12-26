# Contracts: a change that would break a caller recompiles it

[Documentation](../README.md) · [Project README](../../README.md)

`pricePerNight` to `nightlyRate`: imagine a colleague renaming that one field, one Tuesday, in the answer of the agent that prices a hotel's rooms. You look after the agent that quotes a guest's stay on the booking site, and it asks hers for a room's price. Her tests pass, since none of them calls your agent, and nothing between her deploy and your next call says a word. If your agent is plain code, you find out when a call fails in production. If it's a model with tools, the answer it reads has no `pricePerNight` in it, and the model works out a price from whatever is there. One day it quotes a suite at the price of a single, with no error anywhere, and the guest has the quote in writing.

Nothing caught that quote, because what your agent expects of hers lives in a hand-written schema or in nobody's record. In the comparison example's loop, a refund desk written the usual way, the shop's `get_order` answer is described in one sentence and goes back to the model as text that nothing checks against that sentence ([`refund-loop.ts`](../../agents/examples/comparison/loop/refund-loop.ts), other lines cut):

```ts
// ---- the tools, their schemas by hand
...
description: 'The order by its id: customer, items, delivery date, status, total, payment.',
...
content = JSON.stringify(runTool(use.name, input, state));
```

Rename `total` in the shop and that sentence still says `total`. A shared schema that both sides check catches a rename like that well, as long as someone keeps it current, but a model reading a sentence has nothing to check it against. So a team that has been burned once freezes an interface the day a second agent calls it, or versions it by hand and keeps the old shape running until the last caller moves. Both work, and both cost you the change you meant to make.

Nobody writes a contract in Cernanto, a new programming language whose sources are plain English. The compile derives each agent's contract from its code, and the agents that use it pin the hash of the contract their code was written against. When the contract moves, a program compares the old text with the new one and classes the change. A breaking change recompiles, in the same deploy, the agents of the same workspace that use the changed agent. Your colleague's deploy would have recompiled your quoting agent and said so in its log, as the recorded run below did:

```text
09:51:14  rates    cascade      the contract broke; recompiling consumers: quote
```

The compiler uses a model too, the coding assistant, and it decides once, at the compile. It writes the code and the doc comments its contract carries, and from then on the contract is a text the compile compares and the plane checks by its hash. Whether a change breaks a caller is a question two texts can answer, and I don't think a model should be the one answering it. For this guide we wrote two agents on the hotel's pattern, `rates` and `quote`, deployed them in a namespace of their own on the dev plane, and changed `rates` twice. A function added to `rates` rolled out under `quote`, which wasn't compiled. A member added to the answer of `rates` recompiled `quote` in the same deploy. A call that `quote` took four seconds before that deploy began answered on its old copy five minutes later, while a new call reached the new pair. The logs and traces below are recorded.

## The contract, derived from the code

Here are the two sources, each without its license lines. The first version of `rates`:

```md
# Rates

Given a kind of room, answer its price for one night in euros and how
many rooms of that kind are free. The rooms are a single at 80 euros a
night with 3 free, a double at 120 euros with 2 free, and a suite at
300 euros with 1 free. A kind not among them is an error that names it.
```

The coding assistant, `claude-sonnet-5-5` at `medium` through Claude Code, wrote its code in one attempt. The compile then emitted the contract from that code: the declarations of the exported functions and of the types they name, with their doc comments. The package keeps it as `contract.d.ts`. Here it is whole:

```ts
/** The price and availability of one kind of room. */
export interface Rate {
  /** The price for one night, in euros. */
  pricePerNight: number;
  /** How many rooms of that kind are free. */
  free: number;
}
/**
 * Answers the nightly price in euros and the number of free rooms for a kind of room.
 * The kinds are single (80 euros, 3 free), double (120 euros, 2 free) and
 * suite (300 euros, 1 free). The answer rests on this fixed list alone.
 *
 * @param kind - The kind of room: 'single', 'double' or 'suite'.
 * @returns The price for one night in euros and how many rooms of that kind are free.
 *   Throws an error naming the kind when it is not one of the three.
 * @example
 * const rate = await getRate('double');
 * // => { pricePerNight: 120, free: 2 }
 */
export declare function getRate(kind: string): Promise<Rate>;
```

Nobody wrote `Rate` or `getRate` by hand, and there's no schema file to forget when `rates` changes. The manifest's `contractHash` is the SHA-256 hash of that text, `cd9aacbf…`. The doc comments are part of the contract on purpose: `kind: string` alone wouldn't tell a caller which kinds the hotel has, and the comment does, with a call and the answer to expect. The session that writes the code is told to put them on every exported function, because "The contract carries these docs to every consumer and to the tests written from it, which see nothing else of your code." ([`session-code.md`](../../cernanto/compile/sessions/doctrine/session-code.md))

Then `quote`, which uses `rates`:

```md
# Quote

Uses: rates

Given a kind of room, a number of nights and, optionally, a number of
seconds to hold the quote, answer the total price of the stay in euros
and whether a room of that kind is free. Read the room's price and how
many are free first, then hold the quote for the seconds given, none
when none are given, and answer after it.
```

The hold is there for the last proof below. The session that wrote `quote` never saw the code of `rates`. Its workspace held a module the compiler writes from the contract of `rates` alone ([`contract.cern.md`](../../cernanto/compile/contract.cern.md)). In the same doctrine's words, the contract is "the only manual the coding assistant of a consumer reads". From `quote`'s package, the lines that use it:

```ts
import { getRate } from './agents/rates.js';
...
const rate = await getRate(room);
...
const result = { total: rate.pricePerNight * count, available: rate.free > 0 };
```

`quote`'s manifest records under `uses` the contract that call was written against: `"rates": {"contractHash": "cd9aacbf…"}`. That's a pin: the id and the hash, and nothing about what kind of agent `rates` is, which is `rates`' own to say. In the repository, the support follow-up's package pins four agents the same way: `cernanto/config`, a task; `examples/sandbox/crm`, a service; and the interfaces `cernanto/decision` and `interfaces/chat`. Our first deploy compiled `rates`, then `quote`, each in one attempt, and both were verified live in 53 seconds.

That multiplication is a decision the model made once. The coding assistant wrote it at the compile. A second session wrote the tests from the source and the contract without seeing the code, and the tester on the plane ran them. A failure would have gone back to the side at fault, the code or the tests, for another round ([`judge.cern.md`](../../cernanto/compile/judge.cern.md)). What passed is kept in the package, and a later compile changes only what moved, so every quote runs that line. Neither agent asks a model anything when it runs. In an agent whose code asks a judgment, that step's answer is still a model's, typed and kept to the branches the code allows, and a fresh one can vary ([Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits)). Whether a change breaks a caller is never asked that way.

## A contract for an investigation

For `Type: loop` the compiler writes the declarations directly from the source. A loop can expose several functions. The IT desk calls the investigator through this declaration.

```typescript
export declare function investigate(ticketId: string): Promise<Investigation>;
```

An argument of the wrong type fails before the model runs. The reply must fit `Investigation` or the caller receives a failure. A null cause means the evidence was inconclusive. Even a valid record ID can point to evidence that contradicts the diagnosis. [Read the caller and try the investigation](../write/LOOP-AGENTS.md#call-a-loop-from-code).

[Switching the implementation](../write/LOOP-AGENTS.md#switch-between-a-loop-and-a-task) between a compatible task and loop keeps that function contract. Callers continue to use it through an ordinary function call.

## How a change is classed

When you change a deployed agent's source and deploy it, the compile first reads the previous contract. That's the one you hand in, else the one in the package beside the source in your workspace, else the deployed one, else the saved tester's ([`membership.cern.md`](../../cernanto/compile/membership.cern.md)). If the edited source still fits that contract, the compile keeps it as it stands. The compile judges whether it fits, once, and _Inside a compile_ follows that judgment. When the change needs another contract, the session that writes the code gets the previous one with these words ([`prompt-code.md`](../../cernanto/compile/sessions/doctrine/prompt-code.md)):

> A previous version of this agent is deployed with the contract below, and the specification changed in a way it cannot fully keep. Start from it: keep every exported function, its name and parameters, and every input and result field and type that the specification does not force you to change, and change only what it does. Consumers are compiled against these names; an unforced rename or reshaping is a defect

Whatever the session writes, the compile emits the new contract from the code. The contract module's `contractChange` then compares the two texts by this rule ([`contract.cern.md`](../../cernanto/compile/contract.cern.md)):

- `none` when the two texts are identical, byte for byte;
- `breaking` when an agent function of the previous contract (an exported function that returns a promise) is missing from the new one, or its argument or result type text differs, or an exported interface or type alias that its argument or result type names, followed by name through the declarations, changed its folded text or disappeared;
- `compatible` otherwise: additions, and a change of the comments or the whitespace alone.

Folding drops the comments and turns each run of whitespace into a single space. It also sorts an interface's members by name, so moving a member counts for nothing while adding one changes the text.

A compatible change recompiles no consumer, unless the agent is an interface. The new package lists the hashes it still answers in `contractCompatibleWith`, so a consumer pinned to one of them lands beside it. The package of `cernanto/controller` in the repository, `cernanto/.cern/controller.cern`, lists two.

## What a breaking change recompiles

A breaking change runs the cascade ([`compile.cern.md`](../../cernanto/compile.cern.md), its step 8). The cascade looks for consumers among the agents of the workspace the deploy comes from, which a deploy sends whole. It takes each consumer that the deploy names or that is deployed on the plane, so a deploy that names `rates` alone still reaches a deployed `quote`. Each consumer gets a plan of its own, with the agents it pins first. An unchanged agent between them whose dependencies' contracts held is kept as it stands, and the consumer itself is always recompiled and pinned to the new hash. The log names the consumers, `the contract broke; recompiling consumers: <ids>`. A `Uses:` cycle stops the cascade with `the cascade to "<consumer>" hits a Uses cycle: <...>`. An interface ripples on a compatible change too, since an implementor lands only at its interface's exact hash: `the interface changed; recompiling its implementors and consumers: <ids>`.

You can also hand the compile the contract to keep. `--contract <file>` hands it one agent's contract, and `--contracts <file>` hands several, as a JSON map of agent id to declaration file. A contract handed back byte for byte keeps its compatibility list whole, so an agent pinned to an earlier contract still lands. `--new-contract` skips the compatibility judgment and the anchor, so the session writes the contract from the source. The compile still reads the previous contract to class the change, and the consumers whose pins break are recompiled in the same run. `cernanto deploy --help` prints all three, and `cernanto compile` takes them as well.

## Recorded: a function added, then a member of the answer

The first change added a sentence to `rates`: "When asked for the kinds of room, answer each kind with its price for one night." `quote` wasn't compiled. `rates` was, and since its contract changed, the session that writes the tests updated them and the tester on the plane ran them. The deploy's log, cut to those steps:

```text
landed quote 0.0.0 (sha256:d8773d92d2dc...)
rates: its source moved since the package was compiled; compiling it
09:48:50  rates           write code   attempt 1, amending
09:49:00  rates           write tests  updating the deployed tests: the contract changed, the plan asks for new tests
09:49:22  rates           verify       ok 3 tests passed  0s
```

The new contract added a function beside `getRate`, and the change was classed compatible:

```ts
export declare function getKinds(): Promise<RoomKind[]>;
```

The hash of `rates` became `2eeafb04…`, and its manifest kept the old one: `contractCompatibleWith: ["cd9aacbf…"]`. `quote`'s pin stayed at `cd9aacbf…`, and the new `rates` rolled out under it.

The second change gave the price its currency. The first sentence of `rates` became "Given a kind of room, answer its price for one night, the currency of that price, which is always euros, and how many rooms of that kind are free." The answer's type gained a member, and since `getRate` returns that type, the rule calls the change breaking. Here's `Rate` as the first contract declares it, and as the new one does:

```diff
 export interface Rate {
     /** The price for one night, in euros. */
     pricePerNight: number;
+    /** The currency of the price, always 'euros'. */
+    currency: 'euros';
     /** How many rooms of that kind are free. */
     free: number;
 }
```

The deploy's log, cut to its steps:

```text
09:50:41  rates    write code   attempt 1, amending
09:50:53  rates    write tests  updating the deployed tests: the contract changed, the plan asks for new tests
09:51:13  rates    verify       ok 3 tests passed  0s
09:51:14  rates    done         verified live  41s
09:51:14  rates    cascade      the contract broke; recompiling consumers: quote
09:51:25  quote    write code   attempt 1, amending
09:51:34  quote    write tests  reusing the deployed tests (1 file): the contract was kept and the Tests section is unchanged
09:51:39  quote    verify       ok 3 tests passed  2s
09:51:39  quote    done         verified live  25s

done   2 agents verified live   1m09s
```

`quote`'s code came back the same, line for line, since it reads no currency. Its own contract held, so its tests were reused. In its package, the pin moved to `35ba1391…`, the new hash of `rates`, and the package got a fresh `verified` stamp. The `contractCompatibleWith` of `rates` is empty, since a breaking change lists no earlier contract. The three contracts, by the first eight characters of their hashes:

| The contract of `rates`    | Its hash   | Earlier hashes it lists | `quote`'s pin on `rates` |
| -------------------------- | ---------- | ----------------------- | ------------------------ |
| The first                  | `cd9aacbf` | none                    | `cd9aacbf`               |
| `getKinds` added           | `2eeafb04` | `cd9aacbf`              | `cd9aacbf`               |
| `currency` added to `Rate` | `35ba1391` | none                    | `35ba1391`               |

Each agent shipped as soon as it was verified. `cernanto ls` showed the new version of `rates` ready at 09:51:29, and the new copy of `quote` running beside its old one at 09:51:45.

## Recorded: the old quote finishes its call

At 09:50:28, four seconds before that deploy began, we called `quote` for three nights in a double with a hold of 300 seconds. Its trace, trimmed:

```text
Quote · Quote stay  ok  5m00s  docs-demo/quote:20183:…

09:50:28  ← API
            Quote stay
            Kind:         double
            Nights:       3
            Hold Seconds: 300

09:50:28  → Rates
            Get rate
            double
09:50:28  ← Rates  7ms  docs-demo/rates:20186:…
            Price Per Night: 120
            Free:            2

09:55:28  · slept 5m00s

09:55:28  → API  5m00s
            Total:     360
            Available: true
```

`quote` read the price at once from the old version of `rates`, `rates:20186` in the trace, and the answer had no currency. That version was retired by 09:51:29. The call then held on `quote`'s old version, `quote:20183`, and answered there at 09:55:28, nearly four minutes after the new version came up. A new call at 09:56:00, a suite for two nights, went to the new pair. Its trace, cut to the answer from `rates` and the answer `quote` gave:

```text
Quote · Quote stay  ok  6ms  docs-demo/quote:20195:…

09:56:00  ← Rates  5ms  docs-demo/rates:20192:…
            Price Per Night: 300
            Currency:        euros
            Free:            1

09:56:00  → API  6ms
            Total:     600
            Available: true
```

The ports say which copies did the work, and the currency says which contract answered. `docs-demo` is the namespace the two agents ran in, and `cernanto calls quote -n docs-demo` lists both calls with the copy each ran on. Over the same minutes, `cernanto ls` showed `quote` using 141Mi of memory before its new copy came up. From 09:51:45 it showed 362Mi, with the old copy and the new one running together. At 09:55:41, after the long call had answered, it showed 221Mi.

## Where the plane refuses another contract

The cascade keeps the callers it finds in step. On top of that, the plane checks a contract against its hash at these points, and each refusal comes in words:

- **At landing, a pin on a module.** A module's code links into the agents that use it, so at every ship each of their pins on it must equal the hash of its contract or one its `contractCompatibleWith` lists ([`admission.cern.md`](../../cernanto/controller/admission.cern.md)). Otherwise: `<agentId> pins <id> at <pin>; deployed is <hash>: recompile <agentId>, or promote <id> first`. Each hash shows its first 8 characters, and a missing pin shows as `nothing`.
- **At landing, an implementor.** An implementor lands only at its interface's exact hash. Otherwise: `<agentId> implements <id> at a different contract than the deployed interface; recompile it`.
- **At the plane's API, a call prepared against a contract.** `cernanto call` and the web UI read the agent's contract to take your arguments, and name its hash in the call as `contractHash` ([the API's document](../../cernanto/api/openapi.yaml)). If the agent was deployed again since under any other text, even a compatible one, nothing runs, since the arguments carry the parameter names of one text. The API answers 409: `agent "<agentId>" was deployed again since this call was prepared, under another contract; read it again (cernanto contract <agentId>)`. A call that names no hash goes through unchecked.
- **At the plane's API, a call through an interface.** The call names the interface's contract. If the interface's default implementor implements it under another one, the API answers 400: `"<implementor>" implements "<agentId>" under another contract than the one deployed; deploy "<implementor>" again (cernanto deploy <implementor>)`.
- **At an implementor's copy, every call bound through an interface.** The call carries the contract its caller binds, and the copy checks it against the contract it implements ([`serve.ts`](../../runtime/lib/src/kernel/serve.ts)): `agent "<id>" implements <interface> at its contract <hash>, not at <hash>, the one its caller binds: a deploy recompiles the agent behind`. Here each hash shows its first 12 characters.
- **At a copy that links a module.** A module's function called from outside is answered under a name that carries a mark of the module's package: the first twelve hex characters of its package's digest, as in `billing/price-book.quote@9b6d8a699416` ([`glue.ts`](../../runtime/process/src/materialize/glue.ts)). A copy that still links an earlier package has no function of that name and refuses the call with `agent "<agentId>" has no function "<name>"`. While the agent rolls onto the new package, the plane's API keeps asking for up to sixty seconds.

A direct call, like `quote`'s call of `rates`, names the agent and its function, and the runtime checks no hash on it. What keeps that pair in step is the cascade, which recompiles `quote` and ships it right after the `rates` it was compiled against.

## Where the rule stops

The rule leans safe. A member added to an answer's type is breaking, as `currency` was here although `quote` reads no currency, and so is an optional field added to an input's type. Even a space taken out inside a member of `Rate`, `pricePerNight:number`, would be classed breaking, since folding turns a run of spaces into one space and never into none. Of the additions, only one beside what stood is compatible: a new function, or a type nothing earlier names. Leaning safe costs a recompile of the consumers, which the cascade makes in the same run: 25 seconds for `quote` here, its tests included.

In two places the rule doesn't lean safe. It reads only a function's first parameter when it classes a change, so a later parameter renamed or retyped is classed compatible. `quoteStay` takes `kind`, `nights` and `holdSeconds`, and a change to `nights` alone would recompile none of `quote`'s callers. And a meaning that moves under the same text moves no hash. Say the price from `rates` went from euros to cents and stayed a `number`. No type would differ, and at most the comments would, which the rule classes compatible, so `quote` would keep its pin and multiply cents by nights. The doc comments are part of the contract's text, and the contract promises only what that text says.

The cascade reaches only the workspace the deploy comes from. A caller deployed from another workspace isn't recompiled. If it links a module or implements an interface, landing refuses its pin when it ships. A call it binds through an interface meets the check at the implementor's copy. A direct caller there meets the new shape at run time. Inside the workspace there's a window between the ship of the agent called and the ship of its caller. Here the new version of `rates` was ready at 09:51:29 and `quote`'s new copy came up at 09:51:45. For about sixteen seconds, a new call of `quote` would have run on its old copy and reached the new `rates`. No call was made in that window, and this guide claims nothing about one.

## Try it

You can check a pin from a clone, with the cli installed and nothing running. From `agents/`:

```sh
cernanto contract examples/workflows/.cern/support-follow-up.cern -o json
tar -xOf examples/sandbox/.cern/crm.cern contract.d.ts | shasum -a 256
```

The first command prints the support follow-up's manifest. Its `uses` names each agent it was compiled against with the hash of that agent's contract, `examples/sandbox/crm` at `727a8b54…`. The second opens the CRM's package as the plain tar it is ([`package.cern.md`](../../cernanto/compile/package.cern.md)), hashes its contract text (`sha256sum` does the same on Linux) and prints that same `727a8b54…`. The follow-up's code calls the CRM's `getTicket`, which answers a `TicketWithResponses`, and that type extends `Ticket`. By the rule, a member added to `Ticket` would be a breaking change of the CRM.

With `cernanto dev` running ([Quickstart](../../README.md#quickstart)) and Claude Code, Codex, Antigravity or Grok Build signed in ([Coding assistants, model access and local services](../RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services)), you can make both changes yourself. In an empty folder outside the clone, save the two sources above as `rates.cern.md` and `quote.cern.md`, and deploy them:

```sh
cernanto deploy
cernanto contract .cern/quote.cern -o json
```

Add the room-kinds sentence to the end of the paragraph in `rates.cern.md` and run `cernanto deploy rates`. `quote` isn't compiled, and its pin stays where it was. Next, replace the first sentence in `rates.cern.md` with the currency sentence, and start a long call in a second terminal. The call line the deploy printed leaves out the optional hold, so add it:

```sh
cernanto call quote quoteStay kind=double nights=3 holdSeconds=300
```

Back in the first terminal, run `cernanto deploy rates` again, look for the `cascade` line, and read `quote`'s pin again from its package. Once the long call answers, make a short one, `cernanto call quote quoteStay kind=suite nights=2`. `cernanto calls quote` then lists both calls, each with the copy it ran on. Your compile writes its own code and docs, so your hashes may differ from ours: a hash is taken over the contract's text.

## Where to go next

- _Inside a compile_, for how a compile judges whether a contract still fits and amends the code. [Changing a deployed agent](../WRITING-AGENTS.md#changing-a-deployed-agent) gives the short version.
- _Versions side by side_, for how an old copy finishes its calls and retires. [Deploying over running work](../RUNTIME-AND-GUARANTEES.md#deploying-over-running-work) tells what each kind of agent does with its calls in flight.
- [A module and its user](../WRITING-AGENTS.md#a-module-and-its-user) and [An interface and its family](../WRITING-AGENTS.md#an-interface-and-its-family), the two kinds whose pins are checked at landing.
- _The cli's commands_, for every option of `cernanto deploy`, `cernanto compile` and `cernanto contract`.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
