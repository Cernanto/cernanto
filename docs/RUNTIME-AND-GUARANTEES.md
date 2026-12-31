# Runtime, setup and guarantees

[Documentation](README.md) · [Project README](../README.md)

Cernanto's local runtime is called a plane. This guide covers setup, execution boundaries, deployment and licensing. For server installation, use [Running a plane](RUNNING-A-PLANE.md).

## Local setup

Use Node.js 26 or later on macOS, Linux or Windows. If you use Claude Code on Linux, you also need `bubblewrap` and `socat`.

If your shell runs as root, as it might on a fresh cloud machine, create an ordinary user account first. Run `cernanto dev` as that user. The local plane runs under the account that starts it. It refuses root because agents never run as root ("start it as a user of your own, any user but root").

Cernanto can use your existing sign-in for Claude Code, Codex, Antigravity or Grok Build. On the first start, `cernanto dev` looks for Claude Code first, then Codex. If you use Antigravity or Grok Build, [choose your assistant](#coding-assistants-model-access-and-local-services) when you start Cernanto. You can also use a model API or a local model.

```bash
npm install -g cernanto
cernanto dev
```

Run that block on its own and wait for `Cernanto is ready!` on the first successful start. Startup checks the local runtime, web UI and Welcome notebook, then verifies that your coding assistant answers. If setup fails, follow the printed instructions and run `cernanto dev` again. The runtime stays available for configuration if the assistant check fails.

The first successful start lists commands for the terminal and the optional web UI. Later starts run the same checks, including the model request, and print the version, plane address and verified assistant. A reset starts a fresh runtime and shows the commands again.

The same commands work in scripts. Startup asks a question only at a terminal, and only while no coding assistant is connected. In a script it prints what is missing and exits. Startup never opens a browser: use `cernanto ui` for that. Use `cernanto doctor` to repeat the checks on the running local runtime, including the model request, without installing anything or changing settings. A successful check exits with code 0. An incomplete setup exits with code 1.

For a guided first run, type `cernanto ui` before deploying anything. Open **Notebooks → Welcome** in `default` and use **Shift Enter** to try the counter. Then [choose an example or a simulated company](write/NOTEBOOKS.md#choose-a-notebook). Welcome uses the precompiled counter and makes no further model requests.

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

```bash
cernanto ui
```

Select `examples/basics/counter` in the list of agents. The call you just made is there, read as a conversation. Press **Next** in the box under it, and it answers the next number. [The web UI](UI.md) shows what else is on that screen.

### Get the examples without git

After installing the CLI and starting the plane, make a folder of your own:

```bash
mkdir agents
cd agents
cernanto registry get examples/
cernanto deploy examples/
```

The registry supplies the source beside each package. [The examples guide](../agents/README.md#the-same-agents-from-the-registry) explains the other ways to use published agents.

### Coding assistants, model access and local services

Cernanto uses a coding assistant to write and test code. If you’re already signed in on this computer, skip the sign-in column. Your credentials stay with the assistant’s tool. You can also use a hosted or local model API without a coding assistant CLI.

| Coding assistant                                             | Sign in if needed                                        | Select and verify                   |
| ------------------------------------------------------------ | -------------------------------------------------------- | ----------------------------------- |
| [Claude Code](https://code.claude.com/docs/en/setup)         | `claude auth login`                                      | `cernanto dev --assistant claude`   |
| [Codex](https://developers.openai.com/codex/cli/)            | `codex login`                                            | `cernanto dev --assistant codex`    |
| [Antigravity](https://antigravity.google/docs/cli/tutorial/) | `agy login`                                              | `cernanto dev --assistant agy`      |
| [Grok Build](https://docs.grok.com/build/overview)           | `grok login`                                             | `cernanto dev --assistant grok`     |
| None: a model API                                            | [Choose a provider, a model and a key](#use-a-model-api) | `cernanto dev --assistant opencode` |

If Cernanto cannot find a signed-in Claude Code or Codex session, it asks which assistant or model API to use. It never selects a model API automatically, even if you set an API key. Antigravity and Grok Build apply your personal rules to judgments and searches, so you must select either one explicitly.

Cernanto remembers your choice after a successful start. If the assistant fails a later check, Cernanto keeps that choice. Follow the printed instructions and run the command again, or choose another assistant.

A hosted model needs your account or an API key. A local model through Ollama needs neither. The compiler uses the selected assistant to write and test code. Search uses it at run time. By default, language-model values and decisions use it too. You can [select a separate assistant for either](RUNNING-A-PLANE.md#using-a-separate-assistant-for-values-or-decisions), or answer decisions with a [decision model](HOW-IT-WORKS.md#decision-models-jev-and-llms) such as Jev, on its own key.

Each startup check asks the selected assistant for a short answer inside the compiler. It sends no workspace files and runs no compile. Web search and external accounts can have additional requirements.

The four assistants with their own CLI also take an API key in place of a sign-in. Set the key and the mode under the assistant's own agent, name that agent as the plane's coding assistant, then run `cernanto dev` to verify access:

```sh
cernanto config cernanto/assistant/claude-code api-key=YOUR_API_KEY mode=api-key
cernanto config cernanto/assistant default=cernanto/assistant/claude-code
```

For Codex, Antigravity or Grok Build, write `codex`, `antigravity` or `grok-build` in place of `claude-code`. The key is a Gemini API key for Antigravity and an xAI API key for Grok Build. A plane on servers always needs a key.

Claude Code compiles with Sonnet 5.6 by default, Codex with GPT-6.2 Sol and Antigravity with Gemini Helium. All three default to medium effort. Grok Build defaults to Composer 2.5. If you set `model` and `effort` on a coding assistant’s own agent, the change applies only to that assistant.

The first `cernanto dev` installs the matching `@cernanto/runtime` under `~/.cernanto`, fetches the platform packages and installs their npm dependencies. The router listens on all addresses on port 7434 by default. All agent APIs share this port. Only [direct local requests](inside/SECURITY-MODEL.md#on-a-server-who-runs-as-what-and-who-reaches-what) can use the operator API without a token. Restrict access to the port on your network.

Use `cernanto dev down` to stop the local plane. **Back up your data before a reset.** `cernanto dev reset` removes deployed agents, journals and traces, keeping settings and logins unless you add `--purge`. See [Stopping, upgrading, removing](../cli/README.md#stopping-upgrading-removing) for the full procedure.

### Use a model API

A model API needs no coding assistant CLI. [OpenCode](https://opencode.ai/docs/sdk/) runs the session inside Cernanto, with nothing more to install. Run `cernanto dev --assistant opencode`. It asks for the provider, the model and the key, sends the model a short test and keeps your choice once the model answered. The web UI offers the same under **Settings → Coding assistant**, as **Model API**.

To change an existing configuration from a script, substitute your provider's model ID and supply its key securely. A command that contains a key can remain in shell history.

```sh
cernanto config cernanto/assistant/opencode model=anthropic/YOUR_MODEL_ID api-key=YOUR_API_KEY
cernanto dev --assistant opencode
```

Use `provider/model`, substituting a model ID available to your account. For a local server, use its exact model name or installed tag. The examples below show the format. Check access with `cernanto dev --assistant opencode` after switching models.

| Provider                          | `model`                            | It also needs                                                                                                  |
| --------------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| OpenAI                            | `openai/<model-id>`                | `api-key`                                                                                                      |
| Anthropic                         | `anthropic/<model-id>`             | `api-key`                                                                                                      |
| Google                            | `google/<model-id>`                | `api-key`                                                                                                      |
| OpenRouter                        | `openrouter/<provider>/<model-id>` | `api-key`                                                                                                      |
| Ollama on this machine            | `ollama/<tag>`                     | Nothing. See [a local model](#a-local-model-with-ollama)                                                       |
| Your own server, OpenAI format    | `openai-compatible/<name>`         | `base-url` with its version path, such as `http://localhost:8000/v1`, and `api-key` if the server asks for one |
| Your own server, Anthropic format | `anthropic-compatible/<name>`      | The same                                                                                                       |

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

**Check capacity on your hardware.** Start with [Orders](../agents/examples/basics/orders.cern.md), then compile a representative agent with its real dependencies. Compare peak memory, context use and elapsed time with the model cold and warm. Large API documents can require considerably more context than the startup check.

Cernanto reaches Ollama on the loopback address, port 11434. It uses the exact tag you name, checks that it is installed and supports tools, and never downloads a model. Use `effort=default` to follow the model's own reasoning setting. Only vision models accept images. The assistant refuses PDFs. Web tools and agents that use external services can still make network requests.

### Check recovery with the counter

In a demo namespace with the examples deployed, call the counter, crash its process, and call it again. These commands work on Windows, macOS and Linux. You can also run the cells in [Welcome](../agents/notebooks/index.md#3-crash-the-ticket-machine) in the web UI.

```bash
cernanto call examples/basics/counter next
cernanto crash examples/basics/counter
cernanto call examples/basics/counter next
```

The host ends the process without warning. The command waits for a new process to serve the same version and reports how long that took. If the first number was `1` and nobody else called the counter, expect `2`. A deliberate `cernanto restart` starts a new version with a fresh count.

The [support walkthrough](../agents/examples/notebooks/support-follow-up.md#2-interrupt-the-desk) demonstrates an interrupted wait with a recorded model decision.

## One file of your own

Open a terminal outside the Cernanto checkout and make a folder for your agents:

```bash
mkdir acme
cd acme
mkdir ops
```

Create `ops/reminder.cern.md` with this content:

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

```bash
cernanto skill --global
```

The global form uses `~/.claude/skills/cernanto/` and `~/.agents/skills/cernanto/`. Then ask for an agent in a sentence, such as a desk that reads Jira tickets and tells the team on Slack. The assistant writes the source, deploys it, reads the compiler's interpretation and trace, and changes the English when needed.

## Guarantees and limits

The runtime assigns one ID to each agent call. Two calls with the same arguments get different IDs. Redelivery, recovery and handoff to a replacement service keep its ID. The call summary identifies the copy and version. The acceptance event, trace and cancellation use that same value. An older ID cannot cancel a later call. If putting the same order through twice would cause a problem, check the order number in your business logic.

- **Verification.** For a compiled task, service, job or module, a separate session writes tests from the source and contract. The default live run uses real dependencies except where `Mocks:` replaces one. Check the package's verification stamp. A deploy with `--no-verify` can skip the live run. Workers, interfaces and loops have no live verification stamp. Even passing tests can share a misunderstanding with the implementation.
- **Recovery.** Tasks, services and workers replay recorded operations, including calls, timers and judgments. A loop uses the task lifecycle. Modules inherit their caller's behavior. Jobs run live. A raw fetch, command or database query outside a recorded operation can repeat. Recovery after a process failure differs from [deploying a new version](#deploying-over-running-work).
- **External writes.** The generated OpenAPI and MCP clients can retry reads and definite refusals. In a journaled call they record a write's intent before dispatch and its outcome separately. If recovery finds only the intent, it reports an unknown outcome without repeating the write. Check the provider's receipt before submitting another external write. Use a stable business key to protect against duplicate submissions.
- **Long waits.** A call can wait for a timer or a person across process restarts. Waiting uses little CPU, but the copy, journal and outstanding requests still consume resources. Eligible Linux servers can use snapshots to shorten replay.
- **Control flow.** A compiled procedure fixes the checks and branches. Fresh judgments can vary. Replay reuses recorded answers. A loop chooses its own next step when the journal has no recorded move.
- **Judgments.** A judgment returns a typed answer. The caller's code controls which actions it can trigger. A dependency or a loop can use a model even when the calling agent has no judgment of its own.
- **Model choices.** Changing the coding model leaves existing code intact until you recompile. Judgments and loops can use the same assistant or separate settings. The package's `provenance` identifies the model used for compilation. A replay uses a recorded result when one exists.
- **What leaves your machine.** Startup can send a test prompt. Depending on your choices, the assistant can receive source, granted files, contracts, questions, attachments, tool results and conversation history. Other contacts include package and Git hosts, web searches, services used by your code, the webhook relay, and UI search and icon providers. See [the data flow by feature](inside/SECURITY-MODEL.md#what-leaves-your-machines) before using private data.

[The journal and snapshots](inside/JOURNAL-AND-SNAPSHOTS.md) follows a call through a killed process and tells what each kind of agent records, and [The security model](inside/SECURITY-MODEL.md) what a judgment can and cannot change.

### When a task calls a loop

A [loop agent](write/LOOP-AGENTS.md) starts a model session for each call. Replay reuses recorded moves. Granted MCP tools follow the same recovery rules as in compiled tasks. Only tools marked read-only in the granted listing are treated as reads. A model can choose to submit a new request, so guard writes at the provider.

The assistant can start a fresh session with the recorded history and choose a different next step. Its scratch files and local commands have no replay guarantee. A loop has a checked contract and currently carries no generated test suite or verification stamp. Its source instructions, inputs, tool results and history can reach the model provider.

## Deploying over running work

You can deploy a change while the system is running. The runtime handles versioning for you. What happens to calls in progress depends on the agent type.

- **A task or a job rolls with overlap.** The new version takes calls when ready. The old version finishes the calls it holds. Each task version has its own CPU allowance on each host. Starting copies count toward that version's limit. Closed copies can finish work without using an open slot.
- **A service or a worker is replaced.** A service starts with fresh memory. A call waiting only on the old memory starts again from its first line on the new version. A call with an armed timer or an outstanding recorded operation can stay on the old one. A later approval can reach the new copy and leave the original request to expire. See [what a deploy does to a wait](write/WAITING.md#what-a-deploy-does-to-a-wait). A worker ends its old run and starts a new one.
- **Updating a module also updates its callers.** The module runs inside each agent that uses it. Those agents get new versions a few at a time. Each follows the update rules for its type.
- **Callers can keep running.** If the contract stays compatible, callers keep running without a recompile or restart. Their next call reaches the new version. If the contract breaks, the compiler recompiles callers in the same run. A call already in progress in an older caller still uses the old contract. If you need those calls to finish, keep the change compatible by adding to the contract and preserving what it already promises.

**How a call finds a version.** A caller chooses an open copy and sends directly to it. A copy that is starting can hold the request until it is ready. If a reply is lost, the caller resends the saved inputs with the same call ID to the same copy. The receiving journal recognizes the ID and returns the recorded outcome when it has one. A copy that leaves empty retains a departure record for at least a minute. A sender that sees this proof or has never posted the request can choose another copy of the same deployment. If the controller removes a record without that confirmation, the runtime can report an unknown outcome. Check the effect before starting a new call. A replacement service can restart the waiting function from its first line with fresh memory under the same call ID. A cancellation is confirmed only when a running copy recorded it.

**Task scaling.** Each copy reports process CPU use over time. The controller uses that history to adjust the number of task copies and decides where to place them. A burst of waiting calls alone cannot increase the target. A request can wake an agent that has no serving copy. Placement, recovery and deployment remain separate from CPU scaling.

**When a process dies.** The plane recovers a copy on an eligible host under the same version. A task reuses completed steps from its journal. A service reconstructs its memory for that version. A job records the incoming request and its final answer. Its body runs live. If the process dies before answering, the call fails. Check for external effects before submitting another call.

**Publishing a call.** When you await a call with `wait: false`, you learn that the receiving copy accepted it. The sender keeps an unacknowledged request across checkpoints, even after the parent call finishes.

The receiver repeats its acceptance until the sender records and confirms it. It also stops repeating the acceptance if the sending copy is gone for good or its agent’s life ends. Once the call finishes and the sender confirms acceptance, the receiver keeps the ID for a day, then drops it at a checkpoint.

If a service is replaced while a published request still needs its memory, the old version keeps the request until a copy of the new version is ready. It then forwards the request to that copy. The function can run with fresh service memory. A confirmed cancellation survives a restart and prevents forwarding. External effects still need idempotency keys. Deleting the deployment or retiring its log ends the retention guarantee.

The runtime waits for an in-flight WAL write before deciding whether a request was sent. A function that returns while a call still has no durable request or outcome gets an error naming the unsent call. Cancelling a parent does not retract an already committed child request. Delivery continues under the same call ID. A request still pending after a day is reported during resend. An unfinished linked write or prompt also prevents a successful return. Its effect may already have reached the provider. Check the outcome before retrying. A timeout can still win a race against an already issued call. Its late answer cannot resume a function that has returned.

The example collection [changes an agent while one of its calls waits](../agents/examples/notebooks/triage.md#two-live-versions), and shows the two versions answering side by side. The platform's own release is rolled the same way, one server at a time: [Upgrading](RUNNING-A-PLANE.md#upgrading). [Versions side by side](inside/VERSIONS-SIDE-BY-SIDE.md) follows one deploy over a waiting call, and [A call is a function call](inside/A-CALL-IS-A-FUNCTION-CALL.md) one call from the caller's line to the copy that answers it.

## Watching the plane

Run `cernanto ls` for a row per agent. Start a call that waits, then run `cernanto ls` again to see which agent holds it and how much work is in progress.

- **STATUS** includes `ready`, `starting`, `degraded`, `failed`, `unknown` and `parked`. A `closing` copy is finishing outstanding work. You may also see `waiting for login`, `linked` for a module or `contract` for an interface. A standalone module runs as a service. See [the complete column guide](run/WATCHING-AND-DEBUGGING.md#what-each-column-says).
- **CPU and RAM** are what the agent's own processes use, in thousandths of a core and in mebibytes. Each copy measures itself, every ten seconds while it works; a command or a local MCP server it started is in no count.
- **SNAPSHOT and JOURNAL** are the snapshot the plane holds of the agent and the journal written since: what a restart loads and what it replays. A laptop keeps the journal alone.
- **CALLS IN and CALLS OUT** are the calls it took and the calls it made since the totals began; `cernanto ls <agent>` says since when.
- **ACTIVE IN and ACTIVE OUT** are the calls its copies hold right now, asked of the copies themselves. A `+` after the number says a copy did not answer, and `?` that none did.
- **AI TOKENS and AI COST** show the tokens used for an agent’s model requests and the price when available. The totals count toward the agent that asked, even if a platform agent made the request. Claude Code reports a price. A hosted model API shows a cost when the model’s price is known. A decision model shows one when its answer includes a price. Codex, a local model and a server of your own report only tokens. On a subscription, the amount shows the provider’s price for those tokens. It isn’t a charge.

`cernanto ls -w` prints the table again whenever it changes, and `-o json` gives the exact numbers. `cernanto ls <agent>` adds the agent's functions, the agents a module runs inside and an interface's implementors. `cernanto calls <agent>` lists its recent calls, and `cernanto trace <agent>` reads the latest one as a conversation, `-f` following the agent live.

Use `cernanto traces <agent> on|debug|off` to control stored traces for a runnable agent. Totals and active calls are counted at every setting. A change starts a new version, so a service starts with fresh memory. Your agents normally start at `on`. [Trace defaults and exceptions](run/TRACES.md#on-debug-or-off) lists the platform agents and assistant modules that record by default.

In the [web UI](UI.md), open Overview to sort this table by any column. Select an agent and open Calls to see recent calls or Trace to read a call as a conversation. [Watching and debugging](run/WATCHING-AND-DEBUGGING.md) follows a wrong answer back to the step that gave it, and [Traces](run/TRACES.md) tells what each setting stores and who writes each line.

## Where it runs

**One machine.** Run the whole platform under your own account on macOS, Linux or Windows. The local plane takes no process snapshots. A service restores its memory from its journal, which grows over the lifetime of a version. Plan disk space and recovery time accordingly.

**Linux servers.** Run a host job on each server with a shared DynamoDB table and S3 bucket. Several compatible servers let the controller move work after a host failure. See [Running a plane](RUNNING-A-PLANE.md) for installation, placement and backup requirements.

**Hosted services.** A standard installation fetches platform packages from the Cernanto registry. An isolated installation can use [mirrors](RUNNING-A-PLANE.md#install-the-release). Publishing makes a package public. The [webhook relay](write/WEBHOOK-RELAY.md) is used when you receive webhooks through it. The relay and registry have their own terms.

## Production notes: one machine or many

| Operation           | One machine                                                                             | Several servers                                                                                        |
| ------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Run a procedure     | Compiled code controls the steps. Judgments can vary and loops choose tools at runtime. | Same execution rules                                                                                   |
| Recover a call      | Replay recorded work from the journal. A job interrupted mid-call fails.                | The same rules apply on a compatible replacement host, with a snapshot when available.                 |
| Keep service memory | For the lifetime of a version                                                           | The same version can recover on another compatible server.                                             |
| Scale a task        | Across local cores, down to zero when idle by default                                   | Across eligible hosts. Placement favors spreading a version before comparing memory pressure.          |
| Lose a machine      | Wait for the machine or a replacement.                                                  | The controller can move copies. Detection, lease delays, capacity and restore time determine downtime. |
| Upgrade the runtime | Plan a restart.                                                                         | With multiple live hosts, `cernanto cluster upgrade` drains one at a time.                             |
| Review a call       | Inspect the package and the retained trace. Traces can expire or be incomplete.         | Same retention and verification rules                                                                  |

**Access and data handling.** The compiler checks imports against declared dependencies and permitted Node APIs. Some agents can make network requests, read files or run commands with the process's permissions. Namespaces separate names and state. They share the operator's authority. Put credentials in accounts or secret settings. Values typed into a local MCP command become part of its source and package. Review [the security model](inside/SECURITY-MODEL.md#where-it-stops) and [external data flows](inside/SECURITY-MODEL.md#what-leaves-your-machines).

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
