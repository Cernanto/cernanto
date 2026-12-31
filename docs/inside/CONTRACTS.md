# Contracts: a change that would break a caller recompiles it

[Documentation](../README.md) · [Project README](../../README.md)

One Tuesday, a colleague renames a field in the response from her hotel pricing agent. `pricePerNight` becomes `nightlyRate`. Your agent uses that price to quote a guest's stay on the booking site. Her tests pass because none of them calls your agent. You get no warning before the next call. If your agent is plain code, you find out when a call fails in production. If it's a model with tools, the answer it reads has no `pricePerNight` in it, and the model works out a price from whatever is there. One day it quotes a suite at the price of a single, with no error anywhere, and the guest has the quote in writing.

Nothing caught that quote, because what your agent expects of hers lives in a hand-written schema or in nobody's record. In the comparison example's loop, a refund desk written the usual way, the shop's `get_order` answer is described in one sentence and goes back to the model as text that nothing checks against that sentence ([`refund-loop.ts`](../../agents/examples/comparison/loop/refund-loop.ts), other lines cut):

```ts
// ---- the tools, their schemas by hand
...
description: 'The order by its id: customer, items, delivery date, status, total, payment.',
...
content = JSON.stringify(runTool(use.name, input, state));
```

Rename `total` in the shop and that sentence still says `total`. A shared schema that both sides check catches a rename like that well, as long as someone keeps it current, but a model reading a sentence has nothing to check it against. So a team that has been burned once freezes an interface the day a second agent calls it, or versions it by hand and keeps the old shape running until the last caller moves. Both work, and both cost you the change you meant to make.

A compiled task's contract comes from the exported declarations in its code. A caller pins the hash of the contract it used. When that contract changes, the compiler compares the two versions and can recompile affected consumers in the same workspace.

In the hotel example, `rates` supplies a price to `quote`. Adding a function leaves `quote`'s existing call valid. Changing the result type of the function it uses causes the compiler to revisit `quote`. You can [run both changes](#try-it) in a separate workspace.

## The contract, derived from the code

Here are the two sources, each without its license lines. The first version of `rates`:

```md
# Rates

Given a kind of room, answer its price for one night in euros and how
many rooms of that kind are free. The rooms are a single at 80 euros a
night with 3 free, a double at 120 euros with 2 free, and a suite at
300 euros with 1 free. A kind not among them is an error that names it.
```

The compiler emits the contract from the exported functions and the types they name, including their doc comments. Here is the example's `contract.d.ts`.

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

Nobody wrote `Rate` or `getRate` by hand, and there's no schema file to forget when `rates` changes. The manifest's `contractHash` is the SHA-256 hash of that text. The doc comments are part of the contract on purpose: `kind: string` alone wouldn't tell a caller which kinds the hotel has, and the comment does, with a call and the answer to expect. The session that writes the code is told to put them on every exported function, because "The contract carries these docs to every consumer and to the tests written from it, which see nothing else of your code." ([`session-code.md`](../../cernanto/compile/sessions/doctrine/session-code.md))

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

Look under `uses` in the manifest for `quote`. The entry for `rates` records its `contractHash`. The pin consists of the ID and contract hash. The dependency chooses its own type. The support follow-up package has the same kind of pin for `cernanto/config`, `examples/sandbox/crm`, `cernanto/decision` and `interfaces/chat`.

That multiplication is a decision the model made once. The coding assistant wrote it at the compile. A second session wrote the tests from the source and the contract without seeing the code, and the tester on the plane ran them. A failure would have gone back to the side at fault, the code or the tests, for another round ([`judge.cern.md`](../../cernanto/compile/judge.cern.md)). What passed is kept in the package, and a later compile changes only what moved, so every quote runs that line. Neither agent asks a model anything when it runs. In an agent whose code asks a judgment, that step's answer is still a model's, typed and kept to the branches the code allows, and a fresh one can vary ([Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits)). Whether a change breaks a caller is never asked that way.

## A contract for an investigation

For `Type: loop` the compiler writes the declarations directly from the source. A loop can expose several functions. The IT desk calls the investigator through this declaration.

```typescript
export declare function investigate(ticketId: string): Promise<Investigation>;
```

An argument of the wrong type fails before the model runs. The reply must fit `Investigation` or the caller receives a failure. A null cause means the evidence was inconclusive. Even a valid record ID can point to evidence that contradicts the diagnosis. [Read the caller and try the investigation](../write/LOOP-AGENTS.md#call-a-loop-from-code).

[Switching the implementation](../write/LOOP-AGENTS.md#switch-between-a-loop-and-a-task) between a compatible task and loop keeps that function contract. Callers continue to use it through an ordinary function call.

## How a change is classed

When you deploy an edit to an existing agent, the compiler looks for the previous contract. It uses the first one it finds in this order ([`membership.cern.md`](../../cernanto/compile/membership.cern.md)).

1. The contract you supply.
2. The contract in the package beside the source in your workspace.
3. The deployed contract.
4. The saved tester’s contract.

The compiler makes one judgment about whether the edited source still fits that contract. _Inside a compile_ follows that judgment. If the contract still fits, the compiler keeps it unchanged. If it needs to change, the session that writes the code receives the previous contract with this instruction ([`prompt-code.md`](../../cernanto/compile/sessions/doctrine/prompt-code.md)).

> A previous version of this agent is deployed with the contract below, and the specification changed in a way it cannot fully keep. Start from it: keep every exported function, its name and parameters, and every input and result field and type that the specification does not force you to change, and change only what it does. Consumers are compiled against these names; an unforced rename or reshaping is a defect

Whatever the session writes, the compile emits the new contract from the code. The contract module's `contractChange` then compares the two texts by this rule ([`contract.cern.md`](../../cernanto/compile/contract.cern.md)):

- `none` means the texts are identical, byte for byte.
- `breaking` means an exported function that returned a promise is missing, or the text of its argument or result type changed. The comparison also follows type names through the declarations. If a referenced exported interface or type alias disappears or its folded text changes, the change is breaking too.
- `compatible` covers all other changes, including additions and edits to comments or whitespace alone.

Folding drops the comments and turns each run of whitespace into a single space. It also sorts an interface's members by name, so moving a member counts for nothing while adding one changes the text.

After a compatible change, the new package lists earlier hashes it still accepts in `contractCompatibleWith`. A consumer pinned to one of those hashes can land unchanged. An interface change follows [the interface rules](../write/INTERFACES.md) even when compatible. Inspect `cernanto/.cern/controller.cern` for a working example of the compatibility list.

## What a breaking change recompiles

A breaking change runs the cascade ([`compile.cern.md`](../../cernanto/compile.cern.md), its step 8). The cascade looks for consumers among the agents of the workspace the deploy comes from, which a deploy sends whole. It takes each consumer that the deploy names or that is deployed on the plane, so a deploy that names `rates` alone still reaches a deployed `quote`. Each consumer gets a plan of its own, with the agents it pins first. An unchanged agent between them whose dependencies' contracts held is kept as it stands, and the consumer itself is always recompiled and pinned to the new hash. The log names the consumers, `the contract broke; recompiling consumers: <ids>`. A `Uses:` cycle stops the cascade with `the cascade to "<consumer>" hits a Uses cycle: <...>`. An interface ripples on a compatible change too, since an implementor lands only at its interface's exact hash: `the interface changed; recompiling its implementors and consumers: <ids>`.

You can also hand the compile the contract to keep. `--contract <file>` hands it one agent's contract, and `--contracts <file>` hands several, as a JSON map of agent id to declaration file. A contract handed back byte for byte keeps its compatibility list whole, so an agent pinned to an earlier contract still lands. `--new-contract` skips the compatibility judgment and the anchor, so the session writes the contract from the source. The compile still reads the previous contract to class the change, and the consumers whose pins break are recompiled in the same run. `cernanto deploy --help` prints all three, and `cernanto compile` takes them as well.

## Recorded: a function added, then a member of the answer

The first change added a sentence to `rates`. “When asked for the kinds of room, answer each kind with its price for one night.” The compiler added a function alongside `getRate`, updated the tests for `rates` and verified it. The existing caller stayed unchanged.

```ts
export declare function getKinds(): Promise<RoomKind[]>;
```

The hash of `rates` changed. Its manifest kept the old hash in `contractCompatibleWith`, so `quote` could keep its pin.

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

The deploy reported `the contract broke` and named `quote` as a consumer. The compiler checked `quote` against the new contract. Its code could stay the same because it reads no currency. Its own contract held and the tests were reused. The package now pins the new hash.

| Change to `rates`        | Effect on `quote`                                       |
| ------------------------ | ------------------------------------------------------- |
| First compile            | Pins the original contract hash                         |
| Add `getKinds`           | Keeps the original pin because `rates` still accepts it |
| Add `currency` to `Rate` | Recompiles and pins the changed contract                |

## Recorded: the old quote finishes its call

A call to `quote` for three nights in a double started before the deploy. It read the nightly price of €120 and held the quote for five minutes. While it waited, the deploy added the currency field and rolled out both agents. The first call completed on the old version with `{"total":360,"available":true}`.

A later call for two nights in a suite used the new versions. The reply from `rates` included `currency`. The caller still returned just `total` and `available`. Use `cernanto calls quote` to find each call's ID, then `cernanto trace <call-id>` to compare the replies from `rates`. [Versions side by side](VERSIONS-SIDE-BY-SIDE.md) explains how the old copy finishes.

## Where the plane refuses another contract

The cascade keeps the callers it finds in step. On top of that, the plane checks a contract against its hash at these points, and each refusal comes in words:

- **At landing, a pin on a module.** A module's code links into the agents that use it, so at every ship each of their pins on it must equal the hash of its contract or one its `contractCompatibleWith` lists ([`admission.cern.md`](../../cernanto/controller/admission.cern.md)). Otherwise: `<agentId> pins <id> at <pin>; deployed is <hash>: recompile <agentId>, or promote <id> first`. Each hash shows its first 8 characters, and a missing pin shows as `nothing`.
- **At landing, an implementor.** An implementor lands only at its interface's exact hash. Otherwise: `<agentId> implements <id> at a different contract than the deployed interface; recompile it`.
- **At the plane's API, a call prepared against a contract.** `cernanto call` and the web UI read the agent's contract to take your arguments, and name its hash in the call as `contractHash` ([the API's document](../../cernanto/api/openapi.yaml)). If the agent was deployed again since under any other text, even a compatible one, nothing runs, since the arguments carry the parameter names of one text. The API answers 409: `agent "<agentId>" was deployed again since this call was prepared, under another contract; read it again (cernanto contract <agentId>)`. A call that names no hash goes through unchecked.
- **At the plane's API, a call through an interface.** The call names the interface's contract. If the interface's default implementor implements it under another one, the API answers 400: `"<implementor>" implements "<agentId>" under another contract than the one deployed; deploy "<implementor>" again (cernanto deploy <implementor>)`.
- **At an implementor's copy, every call bound through an interface.** The call carries the contract its caller binds, and the copy checks it against the contract it implements ([`serve.ts`](../../runtime/lib/src/kernel/serve.ts)): `agent "<id>" implements <interface> at its contract <hash>, not at <hash>, the one its caller binds: a deploy recompiles the agent behind`. Here each hash shows its first 12 characters.
- **At a copy that links a module.** A module's function called from outside is answered under a name that carries a mark of the module's package: the first twelve hex characters of its package's digest, as in `billing/price-book.quote@9b6d8a699416` ([`glue.ts`](../../runtime/materialize/src/layout/glue.ts)). A copy that still links an earlier package has no function of that name and refuses the call with `agent "<agentId>" has no function "<name>"`. While the agent rolls onto the new package, the plane's API keeps asking for up to sixty seconds.

A direct call, like `quote`'s call of `rates`, names the agent and its function, and the runtime checks no hash on it. What keeps that pair in step is the cascade, which recompiles `quote` and ships it right after the `rates` it was compiled against.

## Where the rule stops

The rule leans safe. A member added to an answer's type is breaking, as `currency` was here although `quote` reads no currency, and so is an optional field added to an input's type. Even a space taken out inside a member of `Rate`, `pricePerNight:number`, would be classed breaking, since folding turns a run of spaces into one space and never into none. Of the additions, only one beside what stood is compatible: a new function, or a type nothing earlier names. Leaning safe costs a recompile of the consumers, which the cascade makes in the same run.

In two places the rule doesn't lean safe. It reads only a function's first parameter when it classes a change, so a later parameter renamed or retyped is classed compatible. `quoteStay` takes `kind`, `nights` and `holdSeconds`, and a change to `nights` alone would recompile none of `quote`'s callers. And a meaning that moves under the same text moves no hash. Say the price from `rates` went from euros to cents and stayed a `number`. No type would differ, and at most the comments would, which the rule classes compatible, so `quote` would keep its pin and multiply cents by nights. The doc comments are part of the contract's text, and the contract promises only what that text says.

The cascade reaches only the workspace submitted for that deploy. Callers in another workspace need separate coordination. Module and interface pins are checked at landing or binding. A direct caller can meet a new shape at runtime. Even within a workspace the updated dependency can start serving before its caller's replacement is ready. Keep changes compatible while old calls are in flight.

## Try it

You can check a pin without starting a plane. Run these commands from `agents/` in a clone.

```sh
tar -xOf examples/workflows/.cern/support-follow-up.cern cernanto.json
tar -xOf examples/sandbox/.cern/crm.cern contract.d.ts | shasum -a 256
```

The first command shows the follow-up's manifest and the pinned contract hash for `examples/sandbox/crm`. Compare that value with the hash of `contract.d.ts` printed by the second command. On Linux use `sha256sum`. The CRM's `getTicket` returns a `TicketWithResponses` that extends `Ticket`. Adding a member to `Ticket` changes a referenced type and would be breaking.

With `cernanto dev` running ([Quickstart](../../README.md#quickstart)) and a coding assistant configured ([Coding assistants, model access and local services](../RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services)), you can make both changes yourself. In an empty folder outside the clone, save the two sources above as `rates.cern.md` and `quote.cern.md`, and deploy them:

```sh
cernanto deploy
tar -xOf .cern/quote.cern cernanto.json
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
