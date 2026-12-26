# Runtime, setup and guarantees

[Documentation](README.md) · [Project README](../README.md)

Cernanto's local runtime is called a plane. This guide covers setup, execution boundaries, deployment and licensing. For server installation, use [Running a plane](RUNNING-A-PLANE.md).

## Local setup

Use Node.js 26 or later on macOS, Linux or Windows. Claude Code on Linux also needs `bubblewrap` and `socat`. Run it as an ordinary user: `cernanto dev` runs the local plane as the user who starts it, and it refuses root, since an agent never runs as root ("start it as a user of your own, any user but root"). Where your shell is root, as on a fresh cloud machine, make a user first.

Development requires [a coding assistant with model access](#coding-assistants-model-access-and-local-services). Sign in with your provider’s tool, or use a model API with your own key or a local model. Startup sends a short test prompt that can use provider quota.

```bash
npm install -g cernanto
cernanto dev
```

Run that block on its own and wait for `Cernanto is ready!` on the first successful start. Startup checks the local runtime, web UI and Welcome notebook, then verifies that your coding assistant answers. If setup fails, follow the printed instructions and run `cernanto dev` again. The runtime stays available for configuration if the assistant check fails.

The first successful start lists commands for the terminal and the optional web UI. Later starts run the same checks, including the model request, and print the version, gateway address and verified assistant. A reset starts a fresh runtime and shows the commands again.

The same commands work in scripts. Startup asks a question only at a terminal, and only while no coding assistant is connected. In a script it prints what is missing and exits. Startup never opens a browser: use `cernanto ui` for that. Use `cernanto doctor` to repeat the checks on the running local runtime, including the model request, without installing anything or changing settings. A successful check exits with code 0. An incomplete setup exits with code 1.

For a guided first run, type `cernanto ui` before deploying anything. Open **Notebooks → Welcome** in `default` and use **Shift Enter** to try the counter. Then [choose an example or a simulated company](write/NOTEBOOKS.md#choose-a-notebook). The first five Welcome cells use the precompiled counter. They make no further model requests.

For the terminal walkthrough below, use a fresh namespace. Choose one way to deploy the full collection on this plane. Orders and Refund desk share the runtime’s port. Use the address for the namespace and agent you deployed.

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

Cernanto writes and tests code with a coding assistant. Use one you already have: install the provider's tool on the machine that runs Cernanto and sign in from your terminal. Cernanto leaves login credentials with the provider's tool. Or use a model API, hosted or local, with no coding assistant CLI.

| Coding assistant                                             | Sign in                                                  | Select and verify                   |
| ------------------------------------------------------------ | -------------------------------------------------------- | ----------------------------------- |
| [Claude Code](https://code.claude.com/docs/en/setup)         | `claude auth login`                                      | `cernanto dev --assistant claude`   |
| [Codex](https://developers.openai.com/codex/cli/)            | `codex login`                                            | `cernanto dev --assistant codex`    |
| [Antigravity](https://antigravity.google/docs/cli/tutorial/) | `agy login`                                              | `cernanto dev --assistant agy`      |
| [Grok Build](https://docs.grok.com/build/overview)           | `grok login`                                             | `cernanto dev --assistant grok`     |
| None: a model API                                            | [Choose a provider, a model and a key](#use-a-model-api) | `cernanto dev --assistant opencode` |

On a fresh plane, `cernanto dev` takes a signed-in Claude Code, then Codex. With neither, it asks you to sign in to a coding assistant or to choose a model API. It never picks a model API by itself, even where your environment holds an API key. Antigravity and Grok Build also apply your personal rules to the plane's judgments and searches. Choose either explicitly to agree. The runtime remembers a successful selection and checks that assistant on later starts. If a check fails, follow the printed fix and rerun the command. You can also choose another assistant. A failed check keeps the existing selection.

A hosted model needs your account or an API key. A local model through Ollama needs neither. The compiler uses the selected assistant to write and test code. Search uses it at run time. By default, language-model values and decisions use it too. You can [select a separate assistant for either](RUNNING-A-PLANE.md#using-a-separate-assistant-for-values-or-decisions), or answer decisions with a [decision model](HOW-IT-WORKS.md#decision-models-jev-and-llms) such as Jev, on its own key.

Each startup check asks the selected assistant for a short answer inside the compiler. It sends no workspace files and runs no compile. Web search and external accounts can have additional requirements.

The four coding assistants also take an API key in place of a sign-in. Set the key and the mode under the assistant's own agent, name that agent as the plane's coding assistant, then run `cernanto dev` to verify access:

<!-- lab manual: requires your provider's API key and changes the plane's coding assistant -->

```sh
cernanto config cernanto/assistant/claude-code api-key=YOUR_API_KEY mode=api-key
cernanto config cernanto/assistant default=cernanto/assistant/claude-code
```

For Codex, Antigravity or Grok Build, write `codex`, `antigravity` or `grok-build` in place of `claude-code`. The key is a Gemini API key for Antigravity and an xAI API key for Grok Build. Each coding assistant compiles on its own coding default (Claude Code's Sonnet 5.6 at medium, Codex's GPT-6.2 Sol at medium, Antigravity's Gemini 4 Hydrogen at medium, Grok Build's Composer 2.5); `model` and `effort` set under the coding assistant's own agent change it for that one alone. A plane on servers always runs on a key.

The first `cernanto dev` installs the local runtime (`@cernanto/runtime` from npm at the same version) under `~/.cernanto`, pulls the platform's agents, which are packages of the Cernanto registry like any agent's, then starts the plane: it lands the platform's npm dependencies under `~/.cernanto`, starts the plane on port 7434, and touches nothing else. The plane listens on every address of the machine and takes a request with no operator token from this machine alone. An agent that serves an API of its own opens no port: it answers at its own address on that one port, under the same rule, as `examples/basics/orders` and `examples/workflows/refund-desk` do among the examples. `cernanto dev down` stops it, `cernanto dev reset` wipes its data but its settings and logins (`--purge` wipes those too), and `npm uninstall -g cernanto` with `rm -rf ~/.cernanto` removes it. A new release arrives with `npm install -g cernanto@latest`; it updates the runtime under your agents at their next start and none of your generated code until you recompile.

### Use a model API

A model API needs no coding assistant CLI. [OpenCode](https://opencode.ai/docs/sdk/) runs the session inside Cernanto, with nothing more to install. Run `cernanto dev --assistant opencode`. It asks for the provider, the model and the key, sends the model a short test and keeps your choice once the model answered. The web UI offers the same under **Settings → Coding assistant**, as **Model API**.

For a script, or to change a setting later, use `cernanto config`:

<!-- lab manual: requires your provider's API key and changes the plane's coding assistant -->

```sh
cernanto config cernanto/assistant/opencode model=anthropic/claude-sonnet-5-6 api-key=YOUR_API_KEY
cernanto dev --assistant opencode
```

`model` names the provider, a slash, and the model by the provider's own name for it, as OpenCode's configuration does.

| Provider                          | `model`                                  | It also needs                                                                                                  |
| --------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| OpenAI                            | `openai/gpt-6.2-sol`                     | `api-key`                                                                                                      |
| Anthropic                         | `anthropic/claude-sonnet-5-6`            | `api-key`                                                                                                      |
| Google                            | `google/gemini-4-hydrogen`               | `api-key`                                                                                                      |
| OpenRouter                        | `openrouter/anthropic/claude-sonnet-5.6` | `api-key`                                                                                                      |
| Ollama on this machine            | `ollama/<tag>`                           | Nothing. See [a local model](#a-local-model-with-ollama)                                                       |
| Your own server, OpenAI format    | `openai-compatible/<name>`               | `base-url` with its version path, such as `http://localhost:8000/v1`, and `api-key` if the server asks for one |
| Your own server, Anthropic format | `anthropic-compatible/<name>`            | The same                                                                                                       |

vLLM, LM Studio and LiteLLM speak the OpenAI format. Other [providers OpenCode knows](https://opencode.ai/docs/providers) take the same settings under their own id. If the assistant can't reach one by itself, it says so before any request.

- **The key and the address belong to one provider.** When you change the provider, change them in the same command. `base-url=null` returns to the provider's own address, and `base-url` on a hosted provider sends its requests through your proxy.
- **`effort` and `context-window` are optional.** Without them the model uses its own default effort, and a hosted model its own limits. An effort the model doesn't offer is refused with the ones it does.
- **A hosted provider bills every request to your key**, for compiles and judgments alike. `cernanto ls` shows the tokens, and the cost where the model's price is known.

OpenCode can fetch URLs on web-enabled turns. To also allow web searches through Exa, set `cernanto config cernanto/assistant/opencode websearch-provider=exa`. This sends search queries to Exa. Clear the setting with `websearch-provider=null`.

### A local model with Ollama

For local coding on Apple Silicon, we recommend [Inkling 2 Mini 26B DFlash 2](https://ollama.com/library/inkling-2-mini/tags) with **`minimal` reasoning effort and a 262,144-token context**. Thinking stays on at `minimal`. You need [Ollama](https://ollama.com/) on the same machine as the plane. No subscription or API key is required.

Start Ollama. In an empty directory, download the model and create a [named copy](https://docs.ollama.com/modelfile) with its own context setting. This leaves Ollama's global settings alone.

```sh
ollama pull inkling-2-mini:26b-a5b-dflash2-nvfp4
cat > Modelfile.inkling <<'EOF'
FROM inkling-2-mini:26b-a5b-dflash2-nvfp4
PARAMETER num_ctx 262144
EOF
ollama create inkling-2-mini-cernanto:256k -f Modelfile.inkling
ollama show inkling-2-mini-cernanto:256k --parameters
```

Check that the output includes `num_ctx 262144`. If this is your first start, run `cernanto dev --assistant opencode` to install the [local runtime](#local-setup), choose Ollama and enter `inkling-2-mini-cernanto:256k`. Then set the model with its context and effort on your local plane and verify access.

```sh
cernanto --context local config cernanto/assistant/opencode model=ollama/inkling-2-mini-cernanto:256k context-window=262144 effort=minimal
cernanto dev --assistant opencode
```

**Check the active window during a compile.** Run `ollama ps` in a second terminal. Look for `inkling-2-mini-cernanto:256k` with `262144` under `CONTEXT`. In the compile log, check for `effort minimal` and `context limit 262144 tokens`. The startup check only sends a short prompt.

Both settings matter. `num_ctx` sets Ollama's window for this model. `context-window` sets the coding assistant's budget, which defaults to 131,072 tokens for a local model and includes up to 16,384 output tokens. It respects the model's limits, smaller positive `num_ctx` and `num_predict` values, and the known active allocation. It sends the output limit to Ollama as `max_tokens`.

**What to expect.** On a Mac with an M4 Max and 128 GB of memory, this configuration passed all 13 trials on the first round, including 11 fresh compiles and two platform recompiles with the original contract and tests. With the model warm, [Orders](../agents/examples/basics/orders.cern.md) took 73–95 seconds across five runs. The large OpenAPI and npm connector exercises took about 2½ to 7 minutes. During one OpenAPI compile, a single model request used 100,809 input tokens. We haven't verified this setup on a 64 GB Mac.

Cernanto reaches Ollama on the loopback address, port 11434. It uses the exact tag you name, checks that it is installed and supports tools, and never downloads a model. Use `effort=default` to follow the model's own reasoning setting. Only vision models accept images. The assistant refuses PDFs. Web tools and agents that use external services can still make network requests.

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
- **Control flow.** A compiled procedure fixes the checks and branches. Fresh judgments can vary. Replay reuses recorded answers. A loop chooses its own next step when the journal has no recorded move.
- **A judgment cannot act.** It answers a typed question into a branch you wrote, behind the same thresholds as every answer; it cannot invent an action or reach a tool the source did not name. A source that asks for no judgment, and names nothing that does, makes no model calls when it runs.
- **Two models, kept apart.** The package names the model that wrote the code, the version of the compiler's instructions it was given and when the tests passed; changing the coding model changes nothing until you recompile. A judgment uses the judgment model the runtime is configured with, and recovery reuses its recorded result.
- **What leaves your machine:** during a compile, the source, the contracts and the files it names go to your coding assistant, which may also read a library's public documentation; at run time, a judgment's context goes to the judgment model; your agents talk to the services you named; a webhook delivery crosses the relay on its way to you; and the plane looks up the picture that stands for an npm package, an MCP server or an OpenAPI document a source names, by the name of the package or of its site. Nothing else, on a laptop or on servers. The plane's [web UI](UI.md) adds four reads that your browser makes itself, each of a public list and with nothing of the plane in it ([What the browser asks outside the plane](UI.md#what-the-browser-asks-outside-the-plane)).

[The journal and snapshots](inside/JOURNAL-AND-SNAPSHOTS.md) follows a call through a killed process and tells what each kind of agent records, and [The security model](inside/SECURITY-MODEL.md) what a judgment can and cannot change.

### When a task calls a loop

A [loop agent](write/LOOP-AGENTS.md) uses the task lifecycle and pays for a model session on each call. The runtime reuses recorded moves during replay. An interrupted tool request can have an uncertain outcome. In particular an MCP server may receive the same request again if it acted before the result reached the journal. Give external writes an idempotency key or check a receipt before retrying.

The assistant can start a fresh session with the recorded history and choose a different next step. Its scratch files and local commands have no replay guarantee. A loop has a checked contract and currently carries no generated test suite or verification stamp. Its source instructions, inputs, tool results and history can reach the model provider.

## Deploying over running work

A deploy does not stop your system, and you write nothing for what follows: versioning is the runtime's work. What it does to the calls in progress, the calls in flight, depends on the kind of agent:

- **A task or a job rolls with overlap.** The new version starts beside the old one and takes calls from the moment it is ready. The old one takes no new call and stays up to finish the calls it holds, however long they wait; then it is retired.
- **A service or a worker is replaced.** A service's new version starts with fresh memory, and the calls that waited on the old version's memory start again in the new one from their first line. A worker's run ends, and the new version starts its own. A call made while the new version is still starting waits for it.
- **A module rolls the agents that use it.** It runs inside them, so each of them gets a new version of its own, by its own kind's rule, a few at a time.
- **What calls the agent keeps running.** When the agent's contract held, its callers are neither recompiled nor restarted, and their next call reaches the new version. When the contract broke, the compile recompiles the callers in the same run. A call that is already running in an older caller still speaks the old contract, so where calls in flight matter, keep a change compatible: add to a contract rather than change what it already promises.

**How a call finds a version.** Every copy of every agent keeps a record in the plane's store: the server and the port it listens on, the version it runs, whether it serves and whether it is closed. A caller reads the records, takes the open copies in turn and sends the call straight to one, server to server, and the call is journaled. A copy that runs takes every call sent to it and starts it at once: it turns none away for being closed or busy, and there is no limit of calls at a time. A closed copy is offered no new call and finishes the ones it has. A call belongs to the copy it was sent to: the caller asks that same copy again until it hears, also while the copy is being started again. Only when the copy has left for good does the caller choose another, and a copy leaves only when it holds nothing, so it never took that call. The call runs once either way. An agent with no open copy gets one started for the call, which waits for it.

**Two limits.** A call is finished by the copy that took it, under the version that took it. When that copy's process is lost, as when its server dies, the copy is started again as itself, on its server or on another, and finishes what its log holds. A task's call is replayed from its journal: the steps it had recorded are answered and not run again, and the step that was cut short runs again. A job keeps no journal, so its call is answered to its caller as an error and is not run again. And a service's memory belongs to its version: what must outlive a deploy lives in an agent that owns storage.

**Publishing a call.** Await the call with `wait: false` to learn that the receiving copy accepted it. The sender keeps an unacknowledged request through parent completion and checkpoints. After recording acceptance, the sender confirms it to the receiver. The receiver says the taking to the sender again until it is confirmed, or until the sender is owed nothing because its copy has left for good or its agent's life has ended. It retains the ID for a day after both confirmation and completion, then drops it at a checkpoint. A service replaced while an unfinished publish waits on its memory keeps the request until a copy of the new version serves, and forwards it there. A confirmed cancellation survives a restart and prevents that forward. That request can run a function on fresh service memory. External effects still need idempotency keys. Deleting the deployment or retiring its log ends the retention guarantee.

The runtime waits for an in-flight WAL write before deciding whether a request was sent. A function that returns while a call still has no durable request or outcome gets an error naming the unsent call. Cancelling a parent does not retract an already committed child request. Delivery continues under the same request ID. A request still pending after a day is reported during resend. An unfinished linked write or prompt also prevents a successful return. Its effect may already have reached the provider. Check the outcome before retrying. A timeout can still win a race against an already issued call. Its late answer cannot resume a function that has returned.

The basics tour [changes an agent while one of its calls waits](../agents/examples/basics/README.md#triage-a-judgment-and-a-wait-route-a-support-request), and shows the two versions answering side by side. The platform's own release is rolled the same way, one server at a time: [Upgrading](RUNNING-A-PLANE.md#upgrading). [Versions side by side](inside/VERSIONS-SIDE-BY-SIDE.md) follows one deploy over a waiting call, and [A call is a function call](inside/A-CALL-IS-A-FUNCTION-CALL.md) one call from the caller's line to the copy that answers it.

## Watching the plane

Observability comes with the runtime, with nothing to add to an agent's source. `cernanto ls` lists your agents, one line each, the way `ps` lists processes. Its header and one of its lines, the triage example while one of its two calls still waited:

```
AGENT                           TYPE       STATUS    CPU  RAM    SNAPSHOT  JOURNAL  CALLS IN  ACTIVE IN  CALLS OUT  ACTIVE OUT  AI TOKENS  AI COST
examples/basics/triage          task       ready     1m   389Mi  -         4Ki      2         1          6          0           20.7K      $0.0534
```

- **STATUS** is `ready`, `starting`, `closing` or `parked` for an agent that runs, `closing` while its closed copies finish what they hold, `waiting for login` for one whose call waits for an account, `linked` for a module, which runs inside the agents that use it, and `contract` for an interface. A module called by itself is listed beside its own line as `<module>-standalone`, a service.
- **CPU and RAM** are what the agent's own processes use, in thousandths of a core and in mebibytes. Each copy measures itself, every ten seconds while it works; a command or a local MCP server it started is in no count.
- **SNAPSHOT and JOURNAL** are the snapshot the plane holds of the agent and the journal written since: what a restart loads and what it replays. A laptop keeps the journal alone.
- **CALLS IN and CALLS OUT** are the calls it took and the calls it made since the totals began; `cernanto ls <agent>` says since when.
- **ACTIVE IN and ACTIVE OUT** are the calls its copies hold right now, asked of the copies themselves. A `+` after the number says a copy did not answer, and `?` that none did.
- **AI TOKENS and AI COST** are the tokens of the model requests made for the agent, and their price where the provider reports one. They are counted for your agent that asked, whichever of the platform's agents made the request. Claude Code reports a price, a hosted model API has one where the model's price is known, and a decision model when its answer carries one; Codex, a local model and a server of your own report the tokens alone. On a subscription the figure is the provider's price for those tokens, never a charge.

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
| Scales out and to zero        | a task gets copies by its measured load and goes to zero when nobody uses it                                                                                               | each copy's own measure of its load, the controller's slow rules, placement by the runtime                            | across cores | across servers  |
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
