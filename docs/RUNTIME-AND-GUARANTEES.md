# Runtime, setup and guarantees

[Documentation](README.md) · [Project README](../README.md)

Cernanto's local runtime is called a plane. This guide covers setup, execution boundaries, deployment and licensing. For server installation, use [Running a plane](RUNNING-A-PLANE.md).

## Local setup

Use Node.js 26 or later on macOS, Linux or Windows. Claude Code on Linux also needs `bubblewrap` and `socat`. Run it as an ordinary user: `cernanto dev` runs the local plane as the user who starts it, and it refuses root, since an agent never runs as root ("start it as a user of your own, any user but root"). Where your shell is root, as on a fresh cloud machine, make a user first.

Development requires [a coding assistant with model access](#coding-assistants-model-access-and-local-services). Sign in with your provider’s tool or set up a local model. Startup sends a short test prompt that can use provider quota.

```bash
npm install -g cernanto
cernanto dev
```

Run that block on its own and wait for `Cernanto is ready!` on the first successful start. Startup checks the local runtime, web UI and Welcome notebook, then verifies that your coding assistant answers. If setup fails, follow the printed instructions and run `cernanto dev` again. The runtime stays available for configuration if the assistant check fails.

The first successful start lists commands for the terminal and the optional web UI. Later starts run the same checks, including the model request, and print the version, gateway address and verified assistant. A reset starts a fresh runtime and shows the commands again.

The same commands work in scripts. Startup never asks a question or opens a browser. Use `cernanto ui` to open the browser. Use `cernanto doctor` to repeat the checks on the running local runtime, including the model request, without installing anything or changing settings. A successful check exits with code 0. An incomplete setup exits with code 1.

For a guided first run, type `cernanto ui` before deploying anything. Open **Notebooks → Welcome** in `default` and use **Shift Enter** to try the counter. Then [choose an example or a simulated company](write/NOTEBOOKS.md#choose-a-notebook). The first five Welcome cells use the precompiled counter. They make no further model requests.

For the terminal walkthrough below, use a fresh namespace. Choose one way to deploy the full collection on this plane. Orders and Refund desk need the same ports even in a different namespace.

```bash
git clone https://github.com/cernanto/cernanto
cd cernanto/agents
cernanto deploy examples/basics/ examples/sandbox/ examples/workflows/
```

The packages are precompiled. The counter runs without model access:

```bash
cernanto call examples/basics/counter next
```

On a fresh counter, the answer is `1`. Calls that ask a model need the model access described below. Changing an agent's source and deploying it runs the compiler.

The plane serves its own web UI. One command opens it in your browser:

<!-- lab manual: it opens a browser on the reader's own machine -->

```bash
cernanto ui
```

Select `examples/basics/counter` in the list of agents. The call you just made is there, read as a conversation. Press **Next** in the box under it, and it answers the next number. [The web UI](UI.md) shows what else is on that screen.

### Get the examples without git

After installing the CLI and starting the plane, make a folder of your own:

<!-- lab manual: an alternative registry workspace; the lab supplies its own checkout -->

```bash
mkdir agents
cd agents
cernanto registry get examples/
cernanto deploy examples/
```

The registry supplies the source beside each package. [The examples guide](../agents/README.md#the-same-agents-from-the-registry) explains the other ways to use published agents.

### Coding assistants, model access and local services

Install one of the following assistants on the machine that runs Cernanto. Run the sign-in command in your own terminal. Cernanto leaves login credentials with the provider's tool.

| Coding assistant                                             | Sign in or start locally                                      | Select and verify                   |
| ------------------------------------------------------------ | ------------------------------------------------------------- | ----------------------------------- |
| [Claude Code](https://code.claude.com/docs/en/setup)         | `claude auth login`                                           | `cernanto dev --assistant claude`   |
| [Codex](https://developers.openai.com/codex/cli/)            | `codex login`                                                 | `cernanto dev --assistant codex`    |
| [Antigravity](https://antigravity.google/docs/cli/tutorial/) | `agy login`                                                   | `cernanto dev --assistant agy`      |
| [Grok Build](https://docs.grok.com/build/overview)           | `grok login`                                                  | `cernanto dev --assistant grok`     |
| [OpenCode 2](https://opencode.ai/docs/)                      | [Run Ollama with a local coding model](#opencode-with-ollama) | `cernanto dev --assistant opencode` |

On a fresh plane, `cernanto dev` prefers a signed-in Claude Code, then Codex, then a suitable local OpenCode installation. Antigravity and Grok Build also apply your personal rules to the plane's judgments and searches. Choose either explicitly with `--assistant` to agree. The runtime remembers a successful selection and checks that assistant on later starts. If a check fails, follow the printed fix and rerun the command. You can also choose another assistant. A failed check keeps the existing selection.

A hosted assistant needs model access through your account or an API key. OpenCode with Ollama needs neither a subscription nor a key. The compiler uses the assistant to write and test code, and the default model, decision and search agents use it at run time. Each startup check asks the selected assistant for a short answer inside the compiler. It sends no workspace files and runs no compile. Web search and external accounts can have additional requirements.

- An API key works instead, by three settings: the key and the mode under the coding assistant's own agent, then that agent named as the plane's coding assistant (`cernanto config cernanto/assistant/claude-code api-key=YOUR_API_KEY`, then `mode=api-key` under the same agent, then `cernanto config cernanto/assistant default=cernanto/assistant/claude-code`; for Codex, Antigravity or Grok Build, `cernanto/assistant/codex`, `cernanto/assistant/antigravity` or `cernanto/assistant/grok-build` in all three, the key a Gemini or an xAI API key for the last two). Each coding assistant compiles on its own coding default (Claude Code's Sonnet 5.5 at medium, Codex's GPT-6.2 Sol at medium, Antigravity's Gemini 4 Hydrogen at medium, Grok Build's Composer 2.5); `model` and `effort` set under the coding assistant's own agent change it for that one alone. After all three settings, run `cernanto dev` to verify access. A plane on servers always runs on a key.
- A decision engine the plane is pointed at, such as Jev, answers decisions on its own key.

The first `cernanto dev` installs the local runtime (`@cernanto/runtime` from npm at the same version) under `~/.cernanto`, pulls the platform's agents, which are packages of the Cernanto registry like any agent's, then starts the plane: it lands the platform's npm dependencies under `~/.cernanto`, starts its gateway on port 7434, and touches nothing else. The gateway listens on every address of the machine and takes a request with no operator token from this machine alone. An agent that serves an API of its own listens on its port as any server does, on every address: of the examples, `examples/basics/orders` on 8080 and `examples/workflows/refund-desk` on 8085, whose requests run on your sign-in, so land those two on a network you trust. `cernanto dev down` stops it, `cernanto dev reset` wipes its data but its settings and logins (`--purge` wipes those too), and `npm uninstall -g cernanto` with `rm -rf ~/.cernanto` removes it. A new release arrives with `npm install -g cernanto@latest`; it updates the runtime under your agents at their next start and none of your generated code until you recompile.

### OpenCode with Ollama

Install [OpenCode 2](https://opencode.ai/docs/) and start [Ollama](https://ollama.com/) on the same machine as the plane. Choose an installed local model that supports tools. The example below uses the Apple Silicon model tested on a Mac with 128 GB of memory. On other machines choose a suitable tag from `ollama list`.

```sh
ollama pull qwen4:35b-a3b-dflash2-nvfp4
cernanto dev --assistant opencode
cernanto config cernanto/assistant/opencode model=ollama/qwen4:35b-a3b-dflash2-nvfp4
cernanto config cernanto/assistant/opencode effort=low
```

OpenCode in `plan` mode uses Ollama on the loopback address, port 11434, without a sign-in. When no model is selected, startup checks the accelerated tag above, then `qwen4:35b-a3b`, then other installed tags in alphabetical order. It skips cloud models and models without tool support. After a successful check it saves the exact tag that answered. Use `effort=default` for a model with no adjustable reasoning level. Only vision models accept images. The assistant refuses PDFs. Models are never downloaded by a compile. Web tools and agents that use an external service can still make network requests.

OpenCode budgets 131,072 tokens by default for local inference, including up to 16,384 output tokens. Check the actual allocation in `ollama ps` while the model runs. The `context-window` setting under `cernanto/assistant/opencode` controls OpenCode's budget, bounded by the model and any known active allocation. Raising it does not change Ollama's own configuration.

To keep different settings for the same weights, create a named [Ollama model](https://docs.ollama.com/modelfile) with `FROM` and `PARAMETER` lines in a Modelfile. The assistant honors smaller positive `num_ctx` and `num_predict` limits there. It sends the output limit as `max_tokens` to Ollama. Set the reasoning level separately with `cernanto config cernanto/assistant/opencode effort=low` or `effort=off` where supported. Model names alone do not change the reasoning level.

For an OpenAI-compatible endpoint, configure `base-url` (including the API version path), `api-key`, `model` and `mode=api-key` under `cernanto/assistant/opencode`. Select `cernanto/assistant/opencode` as the `default` under `cernanto/assistant`. To return to local inference, set `cernanto config cernanto/assistant/opencode mode=plan`, choose a local model and run `cernanto dev --assistant opencode`.

OpenCode can fetch URLs on web-enabled turns. To also allow web searches through Exa, set `cernanto config cernanto/assistant/opencode websearch-provider=exa`. This sends search queries to Exa. Clear the setting with `websearch-provider=null`. The operator's own OpenCode session keeps its own provider settings.

### Check recovery with the counter

In a demo namespace with the examples deployed, call the counter, crash its process, and call it again. These commands work on Windows, macOS and Linux. You can also run the cells in [The counter](../agents/notebooks/counter.md) in the web UI.

```bash
cernanto call examples/basics/counter next
cernanto crash examples/basics/counter
cernanto call examples/basics/counter next
```

The host ends the process without warning. The command waits for a new process to serve the same version and reports how long that took. If the first number was `1` and nobody else called the counter, expect `2`. A deliberate `cernanto restart` starts a new version with a fresh count.

The [support walkthrough](../agents/examples/workflows/support-follow-up/README.md#5-interrupt-a-waiting-call) demonstrates an interrupted wait with a recorded model decision.

## One file of your own

Open a terminal outside the Cernanto checkout and make a folder for your agents:

<!-- lab manual: the lab supplies a disposable project outside its examples workspace -->

```bash
mkdir acme
cd acme
mkdir ops
```

Create `ops/reminder.cern.md` with this content:

<!-- lab workspace acme -->
<!-- lab file ops/reminder.cern.md -->

```md
# Reminder

Given a message and a number of minutes, wait that long, then answer
the message.
```

This agent waits and returns the supplied message as the call's result. It does not need a model when it runs; compiling it needs the coding-assistant access described above.

From `acme`, run:

```bash
cernanto ops/reminder.cern.md
```

The first compile usually takes a few minutes. Cernanto writes and runs the agent's tests, deploys it, and prints the command that calls it. The agent's id is `ops/reminder`. Its package is written to `ops/.cern/reminder.cern`, containing the generated code, tests, contract and compile pins.

Keep both `ops/reminder.cern.md` and `ops/.cern/reminder.cern` in version control. Mark `*.cern binary` in `.gitattributes`, and add `* -text` so that git on Windows leaves line endings alone: a package is held to its source and its files by their bytes. The package is part of the source you keep, not a disposable output. Change the English and deploy again, and the compile edits its code.

Without a `cernanto.json` marker, the folder where you run the command is the workspace root. For a larger project, add `cernanto.json` with `{"version": 1}` so commands can find that root from its subfolders. [Your project](WRITING-AGENTS.md#your-project) covers files, dependencies and agent ids.

### Give it a judgment

Now have the agent rewrite the message as a friendly reminder after the wait. Replace the file with:

<!-- lab file ops/reminder.cern.md -->

```md
# Reminder

Uses: cernanto/llm

Given a message and a number of minutes, wait that long, then
rewrite the message as a friendly reminder and answer it.
```

From `acme`, deploy it again:

```bash
cernanto deploy ops/reminder
```

Watch the compiler edit the code it already tested and check the changed behavior. The next call now includes a language-model judgment, so running it also needs model access. Keep the updated source and package together.

### Use your coding assistant

From the workspace root, install the Cernanto skill:

```bash
cernanto skill
```

It installs the guide in `.claude/skills/cernanto/` for Claude Code and `.agents/skills/cernanto/` for Codex and other assistants that read Agent Skills. Each folder contains `SKILL.md` and `WRITING-AGENTS.md`. Running the command again refreshes those files to the installed CLI's version.

For every workspace on this machine:

<!-- lab manual: installs into your home folder rather than the disposable project -->

```bash
cernanto skill --global
```

The global form uses `~/.claude/skills/cernanto/` and `~/.agents/skills/cernanto/`. Then ask for an agent in a sentence, such as a desk that reads Jira tickets and tells the team on Slack. The assistant writes the source, deploys it, reads the compiler's interpretation and trace, and changes the English when needed.

## Guarantees and limits

- **Verified means:** the type checker, the import and structure gates, then tests written in a separate session from the source and the contract, run against the deployed agent and its real dependencies. It is not a proof of equivalence to English: two sessions can share a misunderstanding, and a live dependency cannot supply a rule the author left out.
- **Durable means:** every call to another agent, every OpenAPI and MCP operation, every timer and every judgment is journaled, so after a crash or a restart the procedure resumes where it stopped, its recorded steps answered from the journal. What the journal does not hold (a fetch, a query, a command written straight into an agent) runs again on a replay, which is why the world is reached through an agent whose job is that reach. A new version of a service starts its waiting calls again from their first line, with fresh memory. The one boundary every durable system shares: a crash between an external write and its record can repeat the write, so the source's "never twice" sentence is what the code keys on, and a supporting API deduplicates the retry. In the trade's words this is durable execution: a step the journal holds is not run again, a write to the outside world is at-least-once, and the idempotency key is what makes it exactly once at an API that honors one.
- **Long-running by design:** a call can wait for a timer or for a person, the human-in-the-loop step, for as long as it takes; the wait costs nothing and resumes after a restart. On Linux servers a long-running agent's journal is cut at a snapshot, so its recovery replays the short journal after the snapshot.
- **Deterministic where it can be:** the procedure is code and takes the same path every time; a fresh judgment can vary; a replay reuses the recorded one and never asks the model again.
- **A judgment cannot act.** It answers a typed question into a branch you wrote, behind the same thresholds as every answer; it cannot invent an action or reach a tool the source did not name. A source that asks for no judgment, and names nothing that does, makes no model calls when it runs.
- **Two models, kept apart.** The package names the model that wrote the code, the version of the compiler's instructions it was given and when the tests passed; changing the coding model changes nothing until you recompile. A judgment uses the judgment model the runtime is configured with, and recovery reuses its recorded result.
- **What leaves your machine:** during a compile, the source, the contracts and the files it names go to your coding assistant, which may also read a library's public documentation; at run time, a judgment's context goes to the judgment model; your agents talk to the services you named; a webhook delivery crosses the relay on its way to you. Nothing else, on a laptop or on servers. The plane's [web UI](UI.md) adds two reads that your browser makes itself, with nothing of the plane in either: the public list of the Cernanto registry's packages, and npm's search for a package name typed into a source's grants.

[The journal and snapshots](inside/JOURNAL-AND-SNAPSHOTS.md) follows a call through a killed process and tells what each kind of agent records, and [The security model](inside/SECURITY-MODEL.md) what a judgment can and cannot change.

## Deploying over running work

A deploy does not stop your system, and you write nothing for what follows: versioning is the runtime's work. What it does to the calls in progress, the calls in flight, depends on the kind of agent:

- **A task or a job rolls with overlap.** The new version starts beside the old one and takes calls from the moment it is ready. The old one takes no new call and stays up to finish the calls it holds, however long they wait; then it is retired.
- **A service or a worker is replaced.** A service's new version starts with fresh memory, and the calls that waited on the old version's memory start again in the new one from their first line. A worker's run ends, and the new version starts its own. A call made while the new version is still starting waits for it.
- **A module rolls the agents that use it.** It runs inside them, so each of them gets a new version of its own, by its own kind's rule, a few at a time.
- **What calls the agent keeps running.** When the agent's contract held, its callers are neither recompiled nor restarted, and their next call reaches the new version. When the contract broke, the compile recompiles the callers in the same run. A call that is already running in an older caller still speaks the old contract, so where calls in flight matter, keep a change compatible: add to a contract rather than change what it already promises.

**How a call finds a version.** Every copy of every agent keeps a record in the plane's store: the server and the port it listens on, the version it runs, and whether it serves. A caller reads the records, chooses one live copy and sends the call straight to it, server to server, and the call is journaled. A copy that is leaving is chosen for no new call. A call sent to it a moment before stays with it: the caller sends the same call again until the copy is back and takes it, or, once the copy is gone, another copy of the agent answers for it, and the call runs once either way. An agent with no live copy is started for the call, which waits for it.

**Two limits.** A call is finished by the version that took it for as long as that version's process lives. When that process is lost while its version is leaving, as when its server dies, the newest version takes the call over. A task's call is replayed from its journal: the steps it had recorded are answered and not run again, and the step that was cut short runs again. A job keeps no journal, so its call is answered to its caller as an error and is not run again. And a service's memory belongs to its version: what must outlive a deploy lives in an agent that owns storage.

**Publishing a call.** Await the call with `wait: false` to learn that the receiving copy accepted it. The sender keeps an unacknowledged request through parent completion and checkpoints. After recording acceptance, the sender confirms it to the receiver. The receiver retains the ID for a day after both confirmation and completion, then drops it at a checkpoint. If confirmation is lost, the ID stays protected until confirmation or log retirement. If a service is replaced or a sibling takes over its log, the final record of an unfinished publish carries the request to forward. A confirmed cancellation survives a restart or takeover and prevents that transfer. That request can run a function on fresh service memory. External effects still need idempotency keys. Deleting the deployment or retiring its log ends the retention guarantee.

The runtime waits for an in-flight WAL write before deciding whether a request was sent. A function that returns while a call still has no durable request or outcome gets an error naming the unsent call. Cancelling a parent does not retract an already committed child request. Delivery continues under the same request ID. A request still pending after a day is reported during resend. An unfinished linked write or prompt also prevents a successful return. Its effect may already have reached the provider. Check the outcome before retrying. A timeout can still win a race against an already issued call. Its late answer cannot resume a function that has returned.

The basics tour [changes an agent while one of its calls waits](../agents/examples/basics/README.md#triage-a-judgment-and-a-wait-route-a-support-request), and shows the two versions answering side by side. The platform's own release is rolled the same way, one server at a time: [Upgrading](RUNNING-A-PLANE.md#upgrading). [Versions side by side](inside/VERSIONS-SIDE-BY-SIDE.md) follows one deploy over a waiting call, and [A call is a function call](inside/A-CALL-IS-A-FUNCTION-CALL.md) one call from the caller's line to the copy that answers it.

## Watching the plane

Observability comes with the runtime, with nothing to add to an agent's source. `cernanto ls` lists your agents, one line each, the way `ps` lists processes. Its header and one of its lines, the triage example while one of its two calls still waited:

```
AGENT                           TYPE       STATUS    CPU  RAM    SNAPSHOT  JOURNAL  CALLS IN  ACTIVE IN  CALLS OUT  ACTIVE OUT  AI TOKENS  AI COST
examples/basics/triage          task       ready     1m   389Mi  -         4Ki      2         1          6          0           20.7K      $0.0534
```

- **STATUS** is `ready`, `starting` or `parked` for an agent that runs, `waiting for login` for one whose call waits for an account, `linked` for a module, which runs inside the agents that use it, and `contract` for an interface. A module called by itself is listed beside its own line as `<module>-standalone`, a service.
- **CPU and RAM** are what the agent's own processes use, in thousandths of a core and in mebibytes. Each copy measures itself, every ten seconds while it works; a command or a local MCP server it started is in no count.
- **SNAPSHOT and JOURNAL** are the snapshot the plane holds of the agent and the journal written since: what a restart loads and what it replays. A laptop keeps the journal alone.
- **CALLS IN and CALLS OUT** are the calls it took and the calls it made since the totals began; `cernanto ls <agent>` says since when.
- **ACTIVE IN and ACTIVE OUT** are the calls its copies hold right now, asked of the copies themselves. A `+` after the number says a copy did not answer, and `?` that none did.
- **AI TOKENS and AI COST** are the tokens of the model requests made for the agent, and their price where the provider reports one. They are counted for your agent that asked, whichever of the platform's agents made the request. Claude Code reports a price, and Jev when its answer carries one; Codex and an OpenAI-compatible endpoint report the tokens alone. On a subscription the figure is the provider's price for those tokens, never a charge.

`cernanto ls -w` prints the table again whenever it changes, and `-o json` gives the exact numbers. `cernanto ls <agent>` adds the agent's functions, the agents a module runs inside and an interface's implementors. `cernanto calls <agent>` lists its recent calls, and `cernanto trace <agent>` reads the latest one as a conversation, `-f` following the agent live.

What is stored of an agent's calls is the agent's own setting, `cernanto traces <agent> on|debug|off`: `on` stores each call with its details and the lines it printed, `debug` adds the debug lines the compiled code writes at each operation, and `off` stores nothing. The totals and the active calls above are counted under all three. A change starts the agent again as a new version, so a service's memory starts over, and it is in effect once that version serves. Your agents start at `on`. The platform's agents, the ones a release installs, stand at `off` unless you set them, which keeps their traces off your disk and your store's bill, and a trace of your agent then ends at the call it made of them. The compiler, the language-model agent and the decision agents (`cernanto/compile`, `cernanto/llm` and the ones under `cernanto/decision/`) start at `on`, since the plane reads their records back.

The plane's [web UI](UI.md) shows the same in a browser: its Overview is this table, sorted by any column, and an agent's Calls and Trace tabs are its recent calls and each call as a conversation. [Watching and debugging](run/WATCHING-AND-DEBUGGING.md) follows a wrong answer back to the step that gave it, and [Traces](run/TRACES.md) tells what each setting stores and who writes each line.

## Where it runs

**Develop anywhere on one machine.** The whole platform runs on a laptop or any always-on machine, macOS, Linux or Windows: the compiler with every gate, the live tester, the durable runtime, the traces, as ordinary processes under one host job with no Docker needed. Your agents survive its reboots, and it is free for production use at any size on your own machines. A service's memory is its journal here, replayed at a restart; the journal grows for the life of a version, which is fine for development and small production on one machine.

**Run production on Linux servers, one or many.** The same host job on each server, one server first and more in the same zone for a plane that survives a server: one store the servers share, DynamoDB and S3 in your own account, across three zones by the store's own nature, and the hosts taking the copies of every agent, spread over the servers, so a dead server's agents come back elsewhere from their journals. That is the plane's high availability: recovery onto the other servers, over a store the cloud keeps in three zones. Two features of this shape are Linux's: an agent's process is saved into a snapshot with CRIU once its journal has grown, and restored where its copy comes back, which bounds its replay, and every fixed port is forwarded by the kernel to the server that holds the copy. It installs onto your own servers or into your own cloud account from the same npm packages as the laptop, with the unit file the process package carries and the operator's guide, [docs/RUNNING-A-PLANE.md](RUNNING-A-PLANE.md); what leaves it is the same list as under Guarantees: the model calls, the services you named, the relay.

**Two hosted services,** both optional. A webhook delivery reaches your plane through the relay at `hooks.cernanto.com`, so a laptop needs no public address: the payload passes through the relay's memory and is never stored, and a channel's url lets a provider deliver into it and nobody read from it. The registry at `registry.cernanto.com` serves the packages you install and the ones you publish. Nothing else on your machines talks to Cernanto. Both are free for the planes you run on Cernanto, each under its own terms, which the software license does not govern.

## Production notes: one machine or many

The runtime on your laptop is the same platform on one machine, converged the same way as a plane of several servers, and a package compiled on it deploys to such a plane unchanged. What several servers add is replication and capacity beyond one machine; nothing else in this table changes.

| Property                      | What it means                                                                                                                                                              | The mechanism                                                                                                         | One machine  | Several servers |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------ | --------------- |
| Predictable                   | the procedure is code; a judgment is a typed answer into a declared branch                                                                                                 | compiled control flow, five typed judgment functions                                                                  | yes          | yes             |
| Deterministic where it can be | what can be fixed is fixed at compile time; what cannot is recorded once and never re-asked                                                                                | the gates, the journaled judgment, replay                                                                             | yes          | yes             |
| Durable                       | a crash or a restart resumes the procedure where it stopped                                                                                                                | every call, timer and judgment journaled                                                                              | yes          | yes             |
| State preserving              | a service keeps its memory across calls and restarts                                                                                                                       | the journal, the version's memory                                                                                     | yes          | yes             |
| Scales out and to zero        | a task runs its calls in parallel and parks when idle                                                                                                                      | placement by the runtime                                                                                              | across cores | across servers  |
| Capacity beyond one machine   | when one server's CPU and memory are not enough, agent copies spread across servers                                                                                        | placement by the controller onto the host with the least measured load, with no budget per copy                       | no           | yes             |
| Survives a dead server        | the plane's store across three zones, a dead server replaced in minutes                                                                                                    | DynamoDB and S3 under the store seam, a server's copies coming back elsewhere from their journals and their snapshots | no           | yes             |
| Changed while it runs         | a deploy starts the new version beside the calls in progress, and the old one finishes what it holds                                                                       | versions side by side for a task, replacement for a service, each call routed by the copies' records                  | yes          | yes             |
| Upgraded while it runs        | a release takes one server at a time, each draining first                                                                                                                  | the hosts' turns, `cernanto cluster upgrade`                                                                          | no           | yes             |
| Auditable                     | each stored call, judgment and failure is attributed to its agent, and what runs is a package that holds its source, its code, its tests and the model that wrote the code | the package; the traces, set per agent and kept seven days at most                                                    | yes          | yes             |
| Verified before it runs       | tests its writer never saw, run live against the real dependencies                                                                                                         | the second session, the live tester                                                                                   | yes          | yes             |
| Governed                      | what the source names is the only reach; credentials kept by the plane, connected once by an operator                                                                      | the import gate, the auth agent                                                                                       | yes          | yes             |
| Self-hosted                   | only the model calls, the services you named and the relay leave your machines                                                                                             | one machine, or one or more plain servers in your own cloud account                                                   | yes          | yes             |

The platform is one way to package, deploy, connect, observe and recover agents, and it does four things for them together: it compiles them, verifies them, journals their calls and judgments, and replays them. On servers: one plain server first and more by capacity, the same host job on each over one store the servers share, the hosts taking the copies of each agent version and bringing a dead server's agents back elsewhere from their journals and snapshots; a controller that converges the plane on every change and reads the hosts' heartbeats. An enterprise moves a process onto it in rungs with the same sources at every rung: assist, approve with a sentence in the source, run with the traces as evidence; the traces justify each promotion.

Coding sessions run in a sandbox where the system provides one, with the runtime's ports unreachable from it. Generated code reaches only what the source names: every dependency is a declaration file the compiler hands the session, and an import of anything else fails the gate. Credentials are never in sources.

[Several servers](run/SEVERAL-SERVERS.md) follows a server's death and where its agents come back, and [From your laptop to your servers](run/FROM-LAPTOP-TO-SERVERS.md) the road of one package from a laptop's tests to production.

## License

- **Yours:** your sources, application code and tests generated from them, and your traces. The output exception also covers generated support files. Cernanto implementations and separately licensed dependencies keep their own terms.
- **Production use:** internal use is expressly permitted at any scale. Other production use is permitted unless it offers the Licensed Work to third parties on a hosted or embedded basis as a competitive offering.
- **Competitive offerings:** the test is a paid Product that significantly overlaps the Licensed Work's agent or workflow platform capabilities. A Product may be a hosted or managed service, including in a customer's environment, or software customers operate themselves. The grant expressly covers provider charges for required infrastructure or usage, or support covering the Product.
- **The license map:** the language surface, CLI, package-format kit, documentation, examples and interfaces use Apache 2.0. The engine and platform use BSL 1.1, converting to Apache 2.0 after four years per version. Enterprise components and hosted services have separate terms.
- **The full text:** [the engine license](../cernanto/LICENSE) defines the grant. The root [LICENSE](../LICENSE) maps the components and states the patent commitment for permitted use with customer agents and outputs.

### Applications and platform services

These are explanatory examples, not additional license terms.

| Use                                                                                     | How to assess it                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Run agents for your organization, including its internal platform                       | Internal use is expressly permitted, including affiliates under common control.                                                                                                                                               |
| Use Cernanto inside an expense service, support assistant or other business application | Using the engine as an internal implementation component does not by itself make the application competitive. Assess the platform capabilities offered to customers.                                                          |
| Help a client operate its permitted deployment                                          | Assisting a customer with its own permitted use does not by itself make a competitive offering. A Product offered with those services is still assessed under the grant.                                                      |
| Supply general-purpose infrastructure or an editor integration                          | Using Cernanto does not by itself establish significant overlap with its agent-platform capabilities.                                                                                                                         |
| Sell hosted, managed or customer-operated agent-platform software using Cernanto        | A separate license is needed when the paid Product significantly overlaps the capabilities named in the grant, including in a customer's cloud account. Embedding includes requiring the engine to be accessed or downloaded. |

A Product is paid when its provider charges for it, for infrastructure or usage required to use it as offered, or for support covering it. This includes compute or model-usage charges and charges bundled into a broader offering, even without a separate platform fee. A customer's independent cloud or model bill is not a charge by the Product's provider. General-purpose infrastructure still has to meet the significant-overlap test to be competitive.

The overlap test concerns the agent or workflow platform capabilities offered to customers, including within a larger Product. Writing the agents for customers does not by itself exempt an offering of platform execution or management capabilities. A genuinely unpaid Product is not competitive under this grant.

A Product that was not competitive when first made generally available does not become competitive later merely because Cernanto adds capabilities. Changes to the Product's own features or pricing must still be assessed. There is no company-revenue threshold or separate supplier-verification condition in this grant.

Customer output remains available for use and distribution under the output exception. That exception does not relicense a copied, modified or recompiled Cernanto compiler, runtime or platform implementation.

### Basis and scope of the grant

The Additional Use Grant follows the [HashiCorp/Terraform BSL model](https://github.com/hashicorp/terraform/blob/main/LICENSE): hosted or embedded use, paid Products including paid support, significant overlap, internal use, and protection for initially non-competing Products.

The substantive Cernanto adaptation is the comparison scope. Instead of referring to a vendor's paid editions, the grant names the agent or workflow authoring, compilation, deployment, execution and management capabilities of the Licensed Work. The restriction therefore does not depend on an enterprise edition or cloud service having launched.

HashiCorp incorporates interpretive guidance through its FAQ and has [explained that guidance's binding role](https://www.hashicorp.com/en/blog/hashicorp-updates-licensing-faq-based-on-community-questions). Cernanto instead states its clarifications in the license file: provider charges for required infrastructure or usage, or support covering the Product; managed services in customer environments; assistance with a customer's own permitted use; and applications that use the engine internally. These are Cernanto's adaptations, not a verbatim copy of HashiCorp's FAQ.

The other Cernanto-specific provision is the compiler-output exception. Apache 2.0 is the Change License. The standard BSL Terms and Covenants are unchanged. The examples here summarize the grant and add no terms; the clarifications travel with each licensed copy.

Each version converts to Apache 2.0 four years after its first public distribution. This software grant does not include a support contract or service-level commitment.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
