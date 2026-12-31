# Interfaces: switch the provider with one setting, and recompile none of the agents that use it

[Documentation](../README.md) · [Project README](../../README.md)

`const chat = await interfacesChat(undefined, 'examples/sandbox/chat');` connects the support agent to chat through an interface. The only service named in that line is the fallback. To see why this matters, picture a city newspaper with four agents. One tells the night editor when a wire story names the city, one chases reporters whose copy is late, one posts the morning's corrections and one asks the photo desk for a picture. All four tell people through the chat service the newsroom has used for years, and in March the paper moves to Slack. Each agent's tool code calls the old service's SDK with that service's channel and thread ids, and two of the prompts tell the model how the old service's threads work. So the move means rewriting four agents' tools and two prompts, then testing all four again before the night a story breaks. None of that work changes what an agent does.

The comparison example's loop is a refund desk written the usual way, and it has the same provider written into its code ([`refund-loop.ts`](../../agents/examples/comparison/loop/refund-loop.ts), other lines cut):

```ts
import Anthropic from '@anthropic-ai/sdk';
...
const tools: Anthropic.Tool[] = [
...
    name: 'post_to_support',
    description: 'Posts the case to the support channel for a person.',
...
    case 'post_to_support':
```

Its tool list is typed by one model provider's SDK. The line under that `case` names the chat it posts to, with the function and the channel written in: `'examples/sandbox/chat', 'send', { chat: '#support', text: input.text }`. Its prompt names only the tool, so a move to Slack rewrites that line, with a Slack channel's id in place of `#support`. A wrapper of your own over each chat service does this job well, as long as every agent goes through it and someone tests it against every service.

Cernanto, a new programming language, takes an agent's source in plain English, `<id>.cern.md`, compiles it into TypeScript and tests it live, and a plane runs it: the plane is Cernanto's runtime, on your laptop or on your servers. In Cernanto, the newsroom's agents would grant an interface, `interfaces/chat`, which is a contract alone, and one setting the operator makes would decide who provides it. A provider joins with one line in its own source, `Implements: interfaces/chat`, as the sandbox chat and the Slack example do. A chat service nobody has implemented yet takes one new source. With the Slack example deployed, the move is one setting, and none of the four agents is compiled again:

```sh
cernanto config interfaces/chat default=examples/connections/slack
```

I don't think the agent that tells the night editor should know which service carries the message. The plane picks which implementor answers, from that setting or from an id the code is handed, and no model takes part in that choice. The runs below are recorded.

## A contract alone, and a consumer that names no provider

The example collection has a family of four greeting agents ([its section](../../agents/examples/notebooks/greeting.md)). Here's the interface, without its license lines, and the contract it compiles to, without its doc comments (`contract.d.ts` in [`greeting.cern`](../../agents/examples/basics/.cern/greeting.cern)):

```md
# Greeting

Type: interface

Given a name, answer a greeting for that person.
```

```ts
export interface Greeting {
  greeting: string;
}
export declare function greet(name: string): Promise<Greeting>;
```

An interface compiles to a contract alone, and nothing of it runs. Formal implements this one as a module:

```md
# Formal

Type: module

Implements:

- examples/basics/greeting

Greet formally: "Good day, <name>."
```

The usher implements it too. It's a task that links formal in and asks the counter for the visitor's queue number. An implementor can be a module, a task, a service or a job, and the compile refuses an `Implements:` line on a worker or an interface ([`plan.cern.md`](../../cernanto/compile/plan.cern.md)). The same line can also name an OpenAPI document, as [Serving an API](SERVING-AN-API.md) shows.

Welcome is the consumer. Here's its source up to its `## Tests` heading, then the function the compile wrote from it. The function's doc comment and its two debug lines are cut (`code/index.ts` in [`welcome.cern`](../../agents/examples/basics/.cern/welcome.cern)):

```md
# Welcome

Uses:

- examples/basics/greeting

Given a name and the id of a greeter, greet that person through that
greeter and answer its greeting.
```

```ts
export async function welcome(name: string, greeterId: string): Promise<string> {
  const who = z.string().parse(name);
  const greeter = z.string().parse(greeterId);
  ...
  const client = await examplesBasicsGreeting(greeter);
  const result = await client.greet(who);
  ...
  return result.greeting;
}
```

The package pins the hash of the `examples/basics/greeting` interface under `uses`. The caller passes the greeter's ID as an argument. Only the `## Tests` section explicitly grants the usher, so the tests can exercise a greeter running in a separate process.

## Recorded: welcome greets Ada through two implementors

In the [exercise](#try-it), deploy the greeters and counter in a fresh namespace. Call `welcome` twice with the same name, changing only the provider. With a new counter the results look like this.

| `greeterId`              | welcome answered                     |
| ------------------------ | ------------------------------------ |
| `examples/basics/formal` | `"Good day, Ada."`                   |
| `examples/basics/usher`  | `"Good day, Ada. You are number 1."` |

Formal is a module, and the plane's rule is that a module implementor answers inside the consumer's own process, here welcome's. The usher is a task, so it answered over the wire, with the counter's first number in that namespace. The trace we kept is of that second call. The example shortens each call ID.

```text
Welcome · Welcome   ok   17ms   <namespace>/examples/basics/welcome:c-…
from API   cernanto/api:c-…

12:12:49  ← API
            Welcome
            Name:       Ada
            Greeter Id: examples/basics/usher

12:12:49  → Usher
            Greet
            Ada
12:12:49  ← Usher  16ms  <namespace>/examples/basics/usher:c-…
            Greeting: Good day, Ada. You are number 1.

12:12:49  → API  17ms
            Good day, Ada. You are number 1.
```

`→ Usher` is welcome's call of `greet` on the id our call handed in. The answer came from the usher's own copy, in a call that took 16 ms of welcome's 17. There's no `Config` call in the trace, because the code named its greeter and no setting was read.

An unnamed bind asks `cernanto/config` for the interface's default. The trace can show the `Config` call while hiding its marked arguments and result. [Debug messages](../run/TRACES.md#when-to-turn-traces-off-and-what-stays-recorded) can still contain values logged by the code. The runtime selects the three store providers directly from the machine's store type.

## How a bind finds its implementor

The bind runs in the consumer's code, at the moment the code asks for a client. It goes in this order:

1. **The code calls an accessor.** When a package is laid out to run, the runtime writes a module for each interface the source grants. That module's one export is named after the interface's id: `examplesBasicsGreeting`, `interfacesChat` ([`glue.ts`](../../runtime/materialize/src/layout/glue.ts)). The accessor takes an implementor's id and a fallback, both optional.
2. **An id the code hands in comes first.** The source may have named an implementor to pin it, or the code may take the id as data, as welcome does. The id is read in the agent's own namespace. So it names an agent of that namespace, or a platform agent when it begins `cernanto/`, and never an agent of another namespace.
3. **Otherwise the plane binds.** The machine binds the store's three interfaces to the implementors installed for the plane's place, with no setting ([How the machine picks the store](../inside/THE-STORE.md#how-the-machine-picks-the-store)). Every other interface is bound by its one setting, `<interface id>/default`, which the runtime asks `cernanto/config` for. With no setting, the fallback the code gave is bound. With neither, the bind fails in words.
4. **The call goes in process or over the wire.** The plane links into each version of a consumer every module that implements a granted interface at the contract the consumer pinned. Those modules come from the consumer's own namespace or the platform's, and they answer inside the consumer's process ([`rollout.cern.md`](../../cernanto/controller/rollout.cern.md)). Any other implementor is called over the wire once the bind finds it deployed. An id no agent is deployed under fails with `no agent "<id>" is deployed to bind through the <interface> interface`.

Step 3 is plain code with no model in it. Here it is from the moment `cernanto/config` has answered, without its comment (`boundImplementor` in [`core.ts`](../../runtime/lib/src/language/core.ts)):

```ts
const value = answer?.value;
if (typeof value === 'string' && value !== '') return wholeIdOf(asked.namespace, value);
if (value !== undefined && value !== null) {
  throw new CernantoError({
    kind: 'terminal',
    message: `the default ${key} is not an agent id: ${JSON.stringify(value)}`,
  });
}
if (fallback !== undefined) return fallback;
throw new CernantoError({
  kind: 'terminal',
  message: `no implementor is bound for ${interfaceId}`,
});
```

The last failure names the interface, and the key to set is that id with `/default` added. A default that's set but isn't an agent's id fails separately, and that message is the one that names the key.

The support follow-up binds by the setting, with a fallback. Its source says "Tell the teams on the plane's chat provider, with the sandbox chat, `examples/sandbox/chat`, as the fallback when the plane binds none". Its compiled code binds the chat at every post with this line (`code/index.ts` in [`support-follow-up.cern`](../../agents/examples/workflows/.cern/support-follow-up.cern)):

```ts
const chat = await interfacesChat(undefined, 'examples/sandbox/chat');
```

The id is left `undefined`, so the runtime asks for `interfaces/chat/default`. The second argument is bound when that setting is absent. The desk's decisions bind with empty parentheses, `await cernantoDecision()`, so their setting alone decides them.

Here are the interfaces you'll meet first, the two for authors and the platform's own. The same rule binds each one:

| Interface                                                         | Implementors                                                                                                                                                   | A bind that names none gets                                                                                           |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `interfaces/chat`                                                 | `examples/sandbox/chat`, `examples/connections/slack`                                                                                                          | `interfaces/chat/default`, else the code's fallback                                                                   |
| `interfaces/email`                                                | the sandbox inbox, `examples/connections/google/gmail`                                                                                                         | `interfaces/email/default`, else the code's fallback                                                                  |
| `cernanto/decision`                                               | `cernanto/decision/llm`, `cernanto/decision/model`                                                                                                             | its default, `cernanto/decision/llm` from the host job where none stands                                              |
| `cernanto/assistant`                                              | `cernanto/assistant/claude-code`, `cernanto/assistant/codex`, `cernanto/assistant/antigravity`, `cernanto/assistant/grok-build`, `cernanto/assistant/opencode` | its default, set by `cernanto dev` from the login it finds or the model API you choose, or by an operator on a server |
| `cernanto/documents`, `cernanto/objects`, `cernanto/trace/reader` | `sqlite`, `files` and `sqlite` on a laptop; `dynamodb`, `s3` and `dynamodb` on AWS                                                                             | the implementor the machine installed for the plane's place, with no setting                                          |

The initial decision provider is `cernanto/decision/llm`. Once a [decision model](../HOW-IT-WORKS.md#decision-models-jev-and-llms) is set up, `cernanto config cernanto/decision default=cernanto/decision/model` moves every decision that names no engine to it, and no consumer is compiled again ([How a judgment runs](JUDGMENTS.md#how-a-judgment-runs)). The host job sets the decision default only when it is absent, so your own choice survives a restart ([`host.cern.md`](../../cernanto/host.cern.md)).

[`cernanto/llm`](../../cernanto/llm.cern.md) and [`cernanto/decision/llm`](../../cernanto/decision/llm.cern.md) each bind `cernanto/assistant` once per judgment and use the same assistant for both turns. Either can [select its own assistant](../RUNNING-A-PLANE.md#using-a-separate-assistant-for-values-or-decisions). [`cernanto/search`](../../cernanto/search.cern.md) uses the plane's default and enables the web only on the first turn.

## Initial providers for a workspace

A workspace can name the implementors it needs on the first run. Add `defaultImplementors` to `cernanto.json` at the repository root. Both sides are local agent ids. Here the same greeting interface could be answered by the formal greeting or by the usher.

```json
{
  "version": 1,
  "defaultImplementors": {
    "examples/basics/greeting": "examples/basics/formal"
  }
}
```

A full `cernanto deploy` without targets, or a [Git clone](../run/GIT.md), applies these names after the first successful installation into a namespace with no agents. Each pair must name an installed interface and an implementor of its current contract. The plane checks the whole mapping before writing any default. A stored choice always wins, including a choice made during installation.

A targeted deploy, dry run, Git pull or sync never initializes providers. In a namespace that already has agents, you can change or remove a choice without the next deploy putting it back. Keep credentials and all other settings out of the marker. Work that needs a provider during compilation, live verification or worker startup needs that setting before the deploy.

You can inspect the selection, call the interface, change one setting and repeat exactly the same call.

```sh
cernanto config -n demo examples/basics/greeting default
cernanto call -n demo examples/basics/greeting greet name=Ada
cernanto config -n demo examples/basics/greeting default=examples/basics/usher
cernanto call -n demo examples/basics/greeting greet name=Ada
```

If the installation reports a failure while applying defaults, inspect the existing settings in that namespace. The agents may already have landed. Correct the missing choices with `cernanto config` or install the corrected workspace in a new namespace. Only the initial values are in Git. The operator's settings stay on the plane.

## What holds the contract across the swap

Welcome reads `result.greeting` whichever greeter answers. Four checks keep every implementor to the contract its consumers were compiled against:

1. **At the implementor's compile.** One more gate, `implements`, holds the contract the implementor's code produces to the interface's contract. It fails with `the emitted contract does not cover the interface <id> this agent implements:` followed by each gap ([`gates.cern.md`](../../cernanto/compile/gates.cern.md)). A greeter whose `greet` returned a bare string would fail it, even with Ada's greeting word for word. The gap would read ``the function `greet` drifts from the interface`` and give both signatures ([`contract.cern.md`](../../cernanto/compile/contract.cern.md)). Extra functions beyond the interface are allowed, so the Slack example's source also asks for "the channels the bot can see". The package then records the interface with its hash: formal's manifest carries `"implements": [{"contractHash": "f6cbf4cb…", "id": "examples/basics/greeting"}]`, the hash welcome pins.
2. **In the family's tests.** An interface's Tests section runs at every implementor's compile, on that implementor's own provider. The chat interface's scenario of four posts runs at the sandbox chat's compile and at the Slack example's. It runs all the way to its last sentence: "A send to a conversation the account cannot reach answers not delivered with a reason and never throws." ([`chat.cern.md`](../../agents/interfaces/chat.cern.md)). Sometimes the triage finds that a failure comes from the interface itself, because its description is ambiguous or wrong. Then the compile stops, with words that end "Fix the interface's source and recompile the family." ([`repairs.cern.md`](../../cernanto/compile/repairs.cern.md)).
3. **At landing.** The plane lands an implementor only at its interface's exact hash. It refuses any other with `<agentId> implements <id> at a different contract than the deployed interface; recompile it` ([`admission.cern.md`](../../cernanto/controller/admission.cern.md)).
4. **At the call.** A linked module's stamp is checked inside the consumer when the consumer binds it. A call over the wire is checked at the implementor's own copy. Both refuse in the same words ([`glue.ts`](../../runtime/materialize/src/layout/glue.ts), [`serve.ts`](../../runtime/lib/src/kernel/serve.ts)): `agent "<id>" implements <interface> at its contract <hash>, not at <hash>, the one its caller binds: a deploy recompiles the agent behind`. An agent that doesn't implement the interface at all is refused at the same places, with `agent "<id>" does not implement <interface>: a binding through <interface> reaches its implementors alone`.

Compare the hash pinned by `welcome` with the hash in each greeter's `implements` entry. [Contracts](../inside/CONTRACTS.md#where-the-plane-refuses-another-contract) describes the checks at deploy and call time.

## The model decided once

The package's `provenance` identifies the assistant that wrote `welcome`. The [test session](../../cernanto/compile/sessions/doctrine/session-tester.md) used the source, the contract and the available implementors. Its tests cover both an in-process greeting and one delivered by a separate agent.

So no model is asked when welcome runs. The code that passed decides what welcome does with a greeter. Which greeter answers depends on the caller's id or, for a bind that names none, on a setting someone wrote down. The loop works differently. Its model decides for each case whether to post and what to write; its opening comment says "the shop and the chat are tools, the model decides". The chat it reaches is the one its tool code names. A judgment the code asks for at run time is still a model's answer, typed and kept to the branches the code allows. And the tests prove only the cases they ran ([Judgments](JUDGMENTS.md#the-model-decided-once)).

## Where it stops

One setting switches the provider. Before you use the Slack example, put Slack’s channel IDs in the support desk’s `teams.json` and invite the app to each channel. The agent source stays the same ([Provider settings](../../agents/examples/workflows/PROVIDERS.md#support-follow-up)). Deploy the desk to pick up the file change. The deploy may run the live tests again ([Settings, files and where each thing goes](SETTINGS-AND-FILES.md)).

On the first call, the Slack example asks for the app’s bot token and signing secret. The call waits until you sign in ([Accounts and sign-ins](ACCOUNTS-AND-SIGN-INS.md)).

If a bind names no implementor, it needs a default or a fallback. Check `cernanto config interfaces/chat`. When neither is present the error begins `no implementor is bound for` and identifies the interface. To select a deployed sandbox chat provider, run

```sh
cernanto config interfaces/chat default=examples/sandbox/chat
```

Any change to an interface's contract, even a compatible one, recompiles its implementors and consumers in the same deploy, since an implementor lands only at its interface's exact hash. Within the workspace, this applies to agents named in the deployment and those already deployed ([What a breaking change recompiles](../inside/CONTRACTS.md#what-a-breaking-change-recompiles)). If you reword a sentence but the contract stays byte-for-byte identical, its hash stays the same. Only the interface recompiles. That's why [Writing agents](../WRITING-AGENTS.md#an-interface-and-its-family) says to keep an interface small and to write one only when you have plans for a second provider.

A setting is read at a bind. A client the code has already bound keeps its implementor, and the code's next bind reads the setting again. The support follow-up binds at every post, so a switch takes effect at its next post. That includes the reminder of a call that's already waiting, and the reminder goes to the channel that call read from `teams.json` when it began. The helpdesk's chat bot is a worker and binds once, when it starts (`code/index.ts` in [`bot.cern`](../../agents/examples/workflows/helpdesk/.cern/bot.cern)). So it picks up a new default only when its program runs again, for example after `cernanto restart examples/workflows/helpdesk/bot`.

## Try it

In the [Greeting notebook](../../agents/examples/notebooks/greeting.md), call both greeters with Ada’s name. Trace the queue number back to the counter and find both providers on the Map. No model sign-in is needed.

From `agents/` in a clone, with the cli installed and nothing running:

```sh
cernanto compiled examples/basics/.cern/welcome.cern
tar -xOf examples/basics/.cern/greeting.cern contract.d.ts | shasum -a 256
tar -xOf examples/basics/.cern/formal.cern cernanto.json
```

Read `welcome`'s code to find where it passes the chosen provider ID. The second command hashes the interface contract inside the package. On Linux, use `sha256sum`. Compare the result with the hash under `implements` in the third command's output.

With `cernanto dev` running ([Quickstart](../../README.md#quickstart)), work in a namespace of your own. There the interface has no default yet, and nothing else you run is touched:

```sh
cernanto namespace create greeters
cernanto deploy -n greeters examples/basics/usher examples/basics/welcome
cernanto call -n greeters examples/basics/welcome welcome name=Ada greeterId=examples/basics/formal
cernanto call -n greeters examples/basics/welcome welcome name=Ada greeterId=examples/basics/usher
cernanto call -n greeters examples/basics/greeting greet name=Ada
cernanto config -n greeters examples/basics/greeting default=examples/basics/usher
cernanto call -n greeters examples/basics/greeting greet name=Ada
cernanto call -n greeters examples/basics/welcome welcome name=Ada greeterId=examples/basics/formal
cernanto namespace delete greeters
```

The first two calls repeat ours. Next you call the interface by its own id, before and after the setting. Such a call goes through the plane's API, which hands it to the interface's default the way a consumer's bind would ([`api.cern.md`](../../cernanto/api.cern.md)). With no default yet, the API refuses it in words that name the implementors: `agent "<agentId>" is an interface with no default implementor; it is implemented by`, then the list. After the setting the usher answers, with a queue number, and nothing was compiled in between. Welcome, handed formal's id again, still greets through formal, since an id the code hands in comes before the default. The last line deletes the namespace with its agents and its setting.

On an agent you run today, list the lines that name its chat service or its model's provider. Look for the SDK it imports, the key it reads and the ids in its tool code. Look too for the service's own words, wherever a prompt or a tool's description uses them. In the comparison loop the list starts at `import Anthropic` and includes the line under `case 'post_to_support':`, while its prompt names only the tool. Those are the lines a move to another provider touches, in every agent that has them.

## Where to go next

- [An interface and its family](../WRITING-AGENTS.md#an-interface-and-its-family), for the author's rules.
- [Contracts](../inside/CONTRACTS.md), for how a change is classed and where the plane refuses another contract.
- [Choosing an agent type](AGENT-TYPES.md), for the kinds an implementor can take.
- [The store](../inside/THE-STORE.md), for the three interfaces the machine binds.
- [Judgments](JUDGMENTS.md), for the decision interface and its engines.
- [The platform in its own language](../inside/PLATFORM-IN-ITS-OWN-LANGUAGE.md#the-proof-one-platform-agent-read-whole), for an implementor read whole.
- [The two interfaces](../../agents/README.md#the-two-interfaces), for chat and email and the examples that implement them.
- [The cli's commands](../run/CLI.md), for every option of `cernanto config`, `cernanto call` and `cernanto namespace`.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
