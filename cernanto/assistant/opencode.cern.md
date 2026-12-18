# Assistant OpenCode

Type: module

Implements: cernanto/assistant
Uses: cernanto/config, cernanto/machine, npm:@opencode/client@2.5.1, npm:cross-spawn@7.1.2, npm:fs-extra, npm:ajv@8

Run OpenCode 2 as a child for one turn, with its official client
speaking to that child alone. A compile edits its own source files, a
judge reads, a single prompt sees only its attachments and the web it
asks for, and an operator works as in their own terminal. No custom
plugin. Everything works when called directly as well as inside a call.
The caller owns recording. The prompt engine already wraps a one-shot
in an operation, so this assistant never opens an operation itself.
This includes Ollama metadata. Use fetch directly in ollamaRead.
Keep one implementation in src/index.ts.

## The program

Ask cernanto/machine for the basics of a child's environment at each
turn. Use those and no other inherited variables. Find `opencode` by
name with cross-spawn, hidden, keeping the basics' spelling of PATH
whatever its case and joining with Node's path delimiter. Prepend an
operator's programFolders in order. Append the existing folders
`.opencode/bin` and `.local/bin` under HOME, `npm` under APPDATA when
given, `/opt/homebrew/bin` and `/usr/local/bin`. A missing program
fails terminal saying to install OpenCode 2 from https://opencode.ai/docs/
and run `cernanto dev --assistant opencode`.

Start `opencode serve --stdio --hostname 127.0.0.1 --port 0` in the turn's
folder, no shell, pipes open. Give it a fresh random OPENCODE_PASSWORD
and OPENCODE_DISABLE_AUTOUPDATE=1. Its first stdout line is JSON
`{url}`, a loopback HTTP URL with a port. Validate that before sending
anything. Use `OpenCode.make` from @opencode/client with baseUrl and
Authorization header Basic for the user `opencode` and this password.
No shared service. Verify `client.server.info()` reports version 2
or fail asking for OpenCode 2. Answer cli with that version. Give
startup and discovery at most thirty seconds each. Drain stdout and
stderr continuously, decoding UTF-8 across reads. Catch pipe errors.
A child lost early fails promptly with its own error, never secrets.

Each turn ends with the call that owns it. Race every wait against
child failure and the turn's stop. On stop, interrupt the session with
`client.session.interrupt({sessionID})` with a short bound, abort
the stream and requests, and always close stdin even on errors. EOF
ends the private server. Terminate a child still alive after two
seconds, force its end five seconds later, and never wait forever for
pipes. Clear all timers and listeners. Use turnTimeoutMs over the
whole turn (an hour by default). A timer woken before the deadline by
the plane means the call stopped and fails retryable saying the turn
was stopped with its call. An elapsed deadline fails terminal with
`the coding assistant did not finish its work in time`. If the deadline or
call stop interrupts the stream, the original stop reason wins over
any error or EOF from the SDK, even after prompt admission.

## The provider

Read this agent's own settings through cernanto/config afresh. Mode
`plan` (the default) runs on the local Ollama server and needs no sign-in.
Mode `api-key` uses the named OpenAI-compatible endpoint `base-url`,
its secret `api-key` and its configured `model`, all required. Name
missing settings in the refusal. Refuse other modes. Never print keys,
store them in a session record, or expose a provider key to a shell.

A compile or a one-shot uses the model and effort asked for, else its
settings `model` and `effort`. With no model asked or configured, select
`ollama/qwen4:35b-a3b-dflash2-nvfp4` if that exact tag is installed,
else `ollama/qwen4:35b-a3b`. This lets one machine use the accelerated
edition and another the portable edition. Both default to low when
offered. Another local model defaults to its own effort. A bare local model is a tag, and the public
model name is `ollama/<tag>` including the tag's colon. Reject cloud
tags in local mode, including any local alias whose model
metadata reports remote_host or remote_model. Use exactly the requested tag. Ask Ollama at
`http://127.0.0.1:11434` by POST `/api/show` with JSON `{model: tag}`
before local inference. Report an absent server or model with the
remedy, never download anything. Require completion and, for a coding
turn, tools. Use its capabilities for vision and `thinking.values` for
efforts, strings as given, true as `on` and false as `off`, without
duplicates. A model with no effort selection takes `default`. Accept
`default` on any model and let it use its default. Never claim a level
the model cannot take.

For isolated turns configure a provider explicitly through
OPENCODE_CONFIG_CONTENT as JSON. OpenCode's automatic discovery races a
cold run. Disable the built-in Ollama provider on this road. The
provider's id is `localprobe` for Ollama and `compatible` for the keyed
endpoint. The `providers` map entry has name, package
`@opencode/ai/providers/openai-compatible`, settings with baseURL
`http://127.0.0.1:11434/v1` and apiKey `ollama` (or the endpoint and
key), and models keyed by the actual model id without the provider.
Give that model a context limit as below and output at most 16384
tokens (never more than a quarter of the context), capabilities
tools true where supported, input text and also image when supported,
output text, and body with the requested `reasoning_effort` for a
named reasoning level, `none` for off and omitted for on or default.
For Ollama alone set `compatibility: {maxTokensField: "max_tokens"}`
on the model entry. Ollama reads max_tokens and ignores OpenCode's
default max_completion_tokens. Honor a local Modelfile's smaller
positive num_predict and num_ctx limits as well. Read these from the
lines of the optional parameters string in /api/show, an exact name,
whitespace and an integer. Ignore absent and nonpositive limits.
Keep the model's sampling defaults. Never infer a thinking level
from a custom tag, or send Ollama-specific compatibility options to
a keyed provider.
Use the same settings for a named local operator model. OpenCode's model
selection is `provider/id` in config and `{providerID,id}` in the client.
Return the model from the assistant message mapped back to its public
provider name, and the effective effort. No fallback to another model.

The context limit in OpenCode is the positive integer setting
`context-window` of this agent, read with its model, default 131072
tokens locally, 65536 for a keyed endpoint. Require an integer from
8192 to 1048576 if set. For a local model cap the limit at the model's
positive numeric `*.context_length` in the `model_info` returned by
/api/show and, when that exact tag is already loaded, at the positive
context_length it has in the models of Ollama's GET /api/ps. A cold
model may have no entry. Never change the machine's global Ollama
settings. Keep the limit with the choice a session opened on across
resumes, still respecting a lower actual allocation. This applies to
every explicitly configured model, including an operator's named
local model. Narrate the chosen context limit once per coding turn.

## The private workspace

The data folder is `agents/assistant_opencode` under the working
folder. Give each new compiler session its own random directory under
it with a private home and a separate root. A one-shot gets its own
such directory too, removed after it however it ends. Keep HOME and
USERPROFILE, XDG_CONFIG_HOME, XDG_DATA_HOME, XDG_STATE_HOME and
XDG_CACHE_HOME private to the session. Disable project config, Claude
imports, file watching, free models and catalog fetch with
OPENCODE_DISABLE_PROJECT_CONFIG, OPENCODE_DISABLE_CLAUDE_CODE,
OPENCODE_DISABLE_FILEWATCHER, OPENCODE_DISABLE_FREE_MODELS and
OPENCODE_DISABLE_MODELS_FETCH all 1. Config has update `disable`,
share `disabled`, automations, snapshots, formatter and lsp false,
plugins `["-opencode.tools","-opencode.provider.ollama","-opencode.provider.lmstudio","-opencode.provider.vllm"]`
and policies denying `provider.use` on `*` then allowing the selected
provider. Put permission rules under `permissions` alone, never in
`policies`. No settings, instructions, extensions, skills or MCP from
the user or project enter a compile. For a writable session only,
grantedMcpServers names remote servers in this agent's own setting
`mcp-servers` (an object from name to an HTTPS URL). Accept only
names of letters, digits and hyphens, and URLs without credentials.
A grant is never a command to run. Fail closed on an unknown grant
or a reading session asking for one. Only the selected servers are
configured under `mcp.servers`, each as
`{type:"remote",url,oauth:false,codemode:false}`. For each such name
add an ask rule for its `<name>_*` tools and allow once only a
matching tool whose permission action equals its exact name. Count
these like other tools. No arbitrary config, command or user MCP is
loaded. Keep the granted names on the session record and never add
grants on resume.

The root is the child's working folder and the session location. At
each turn mirror the workspace's top entries there by cernanto/machine
links (directory and file distinguished by the target), keeping them
current and skipping dangling entries and configuration and rule
files such as .opencode, opencode.json, opencode.jsonc, .agents,
.claude, .grok, .cursor, .git, AGENTS.md, CLAUDE.md and GEMINI.md.
A one-shot's root is empty. Keep an atomic session record outside the
root under a safe file name derived from the session ID. Preserve the
original real workspace, private directory, model, effort, readOnly,
web and tool cap. A resume must find both this record and the
OpenCode session via `client.session.get` in the same location. Refuse
an unknown session or a changed workspace before sending input. Never
silently create a missing session. A resume uses the opening choices
even if settings changed. An explicit override of model or effort
lasts for that turn only. Never weaken a reading session. Sweep
compiler profiles unused for more than a day, touching a resume
before the sweep and leaving active profiles alone.

## The tool decision

Use the same ordered permissions in config and on session creation,
each `{action,resource:"*",effect}`. Deny `*` first. Offer only
`ask` for read, external_directory and, on writable sessions only,
edit (covers write and edit). On a one-shot offer none of those.
Offer webfetch as ask only where the web is on (writable sessions,
or web requested). Web search on these turns requires an explicit
provider because an isolated server's interactive chooser cannot run
unattended. Read the setting `websearch-provider` through cernanto/config.
Only `exa` enables search. When enabled and the web is on, put
`websearch: {provider: "exa"}` in the private OpenCode config and
offer websearch as ask. With no setting, or the web off, set
`websearch: false` there and leave websearch denied. Reject an
unsupported provider in words, never pick one at random. Leave an
operator's choice alone. No shell, execute, subagent, patch,
worktree, question, scheduling or other tools in these modes.
An external_directory permission applies to a directory boundary and
does not grant its contents. Always decide the underlying tool by
the call's own input. No blanket approvals.

Match each `permission.asked` to the session, the tool ID of its
`source` and the events `session.tool.input.started` (data.id and name)
and `session.tool.called` (data.id and input). Approve just once by
`client.permission.reply({sessionID, requestID: request.id, decision: "once"})`
only the exact requests allowed below. Reject all others with
`decision: "reject"` and an explanatory message. A batch rejection can
settle other asks in the same message. A stale reply is harmless
only when the request is no longer pending. If permission.reply
throws, always check permission.list for that session, regardless of
the error's type or status. The SDK's PermissionNotFoundError may
carry no numeric status. Ignore the stale reply exactly when the
list succeeds and that ID has gone. Propagate a listing failure or
an error for a still pending request. Never grant the batch again.
No tool proceeds when
the policy cannot decide. Count each distinct call once as it starts,
including refused calls and parallel calls, regardless of permission
count. On a judge's first overrun interrupt before granting that call
and fail terminal with `the judge's budget of <n> tool calls is spent`.

For read, edit and write resolve input.path from the root and
canonicalize it and the resources requested. A new file resolves its
nearest existing ancestor and appends the rest. Compare with native
relative paths at component boundaries. Refuse a dangling link and
a path that cannot be resolved. Both a path through the root and the
actual target path work. Reads are confined to the workspace, its
root and the real folders explicitly linked by the compiler (src,
previous, current, agent and tester, their src and node_modules, and
linked packages including scoped packages). Never trust an arbitrary
link within src. Refuse .cern, node_modules/@cernanto, and dist or src
within any node_modules/cernanto-agent-* package at any depth on either
spelling of a path. Write and edit only under the real src and never
main.ts, os.ts, os.d.ts, announce.ts, announce.d.ts, assets.ts,
assets.d.ts, or anything under agents, mcp or openapi there. Protect
these names regardless of case. When a read names a missing file
whose nearest existing ancestor and both spellings are allowed for
reading, explain that the file is absent in this workspace and to
use the supplied declarations. A tester cannot see the implementation.
Never disclose the existence of a forbidden target. Keep all denials.
A read of the private root directory
itself, as a dot or by its absolute path, can list the mirrored
entries. This single directory is readable even though its parent is
private. Never allow a read of its parent, a profile or the session
records. Only the enabled web and granted MCP tools are allowed
besides the file operations.

## The conversation

Use `client.session.create({location:{directory},model,permissions,title})`
with a fixed title so no model writes a title. On resume check the
recorded location, then switch the session's model when needed.
Subscribe with `client.event.subscribe({signal})` and receive
`server.connected` before prompting. `client.session.prompt` takes
`{sessionID,text,delivery:"steer"}`, returning admission only.
Prepend doctrine or operator instructions to the first prompt alone.
Consume only this session's events. Cancel unanswered forms with
`client.session.form.cancel`. Follow the turn through delivery to
`session.execution.succeeded`, failed or interrupted. A broken stream
is a failure. Read the final assistant words of this turn alone,
never an intermediate message, from its text events reconciled against
`client.message.list({sessionID,order:"desc"})`. A refused tool does
not itself fail a turn. A failed session answers failed with the
session ID and the error's words, a failed one-shot throws. A bad
credential, invalid model or refused request fails terminal in its own
words. Let OpenCode retry transient provider errors internally. A
transient launch failure is retryable. Never replay an operator turn.

Account each `session.step.ended` of this turn exactly once, even
when a later step fails. Tokens input plus cache.read and cache.write
are input, output plus reasoning are output, the sum is units,
reasoningTokens the reasoning. Add cost for a priced provider, omit
costUsd locally. Report these counts through the os module's usage,
including each ask of a correction. Narrate sessions live on the
console in whole lines stamped `+<seconds>s`. Start with session,
CLI, model and effort, then tool name and path, query or command as
each starts, refusal or failure and reason, elapsed time for a tool
taking at least two seconds, each line of the assistant's text as
`said`, and finally `turn done` with token counts. No keys or private
configuration in these lines.

## Single prompts

Queue each attachment before the prompt in order by session.prompt
with resume false, delivery steer, text `Image N (label):` (omit the
label when absent) and files holding one `{name,uri}` with a base64
data URI. Only the prompt starts the reply. Refuse a PDF or
unavailable image type explicitly before inference. Support PNG,
JPEG, GIF and WebP on vision models. For a responseJsonSchema put
`response_format:{type:"json_schema",json_schema:{name:"answer",strict:true,schema}}`
in the model's body and request only JSON in the prompt. Validate the
parsed reply with a fresh Ajv per ask. Return structured beside text
only on success. Correct a whole invalid answer at most once with
validation feedback, holding both asks to one budget and accounting
both. A fragment never retries and never carries structured.

A length cutoff or exhaustion of maxTurns answers truncated true
with the text so far. When maxTurns is supplied, enforce the bound
before a further model request reaches the endpoint. OpenCode can
continue a length cutoff even with agent steps set. For this bounded
ask only, point its model at a temporary node:http listener bound to
127.0.0.1 on a free port, with a random path secret. Accept only the
exact POST to that path's chat/completions, forward to the fixed
endpoint's chat/completions with the provider credential, stream the
response, cancel on disconnect, reject redirects. Count requests
before forwarding. Past the bound return a local nonretryable 400
and recognize that local cutoff alone as a fragment. Close all
connections and the listener on every exit. Never open this listener
for a coding session or operator. If the denied continuation left an
empty assistant message, return the preceding fragment from the
current request. A turn with one admitted response whose finish is
length and whose text is PART answers PART, truncated true, even when
the client creates an empty follow-up step. A request sending
maxTurns 1 must still permit its first model response.

## The operator and discovery

An operator works in the folder named, on the operator's own settings,
commands and skills, with no compile root or restrictions. Keep the
private server per turn, using the machine home in plan mode. Use the
operator's defaults unless the call names a model. A resume checks
the existing session and directory. Mode auto or absent means ordinary
OpenCode checks with every pending permission refused immediately,
mode bypass approves pending permissions once except mandatory asks
(metadata.required true), always respecting explicit denies. Report
the mode actually used as `default` or `auto-approve` respectively.
Append narration as it happens to narrationFile when given. Include
mode at the start, shell command lines at start and end under bash and
ran, output under out and exit code under exit, writes and edits with
their paths and any reported diff and line counts. Use the CLI's
chosen shell and the requested programFolders.

In the operator's folder ask `client.command.list({location})` and
`client.model.list({location})` without a prompt. A cold server can
answer with an empty catalog while it is activating its built-ins.
Before discovery, await `client.plugin.list({location})` with nonempty
data, retrying every 50 milliseconds for up to five seconds, as
OpenCode's CLI does. Repeat an empty command or model listing during
that startup window. An early empty response is never the final list.
Observe cancellation and the discovery deadline throughout.
Keep returned order,
names and descriptions when present. Use the provider/id as model
value and variants' ids as efforts, auto true for headless checks.
Local model discovery is asynchronous. Include Ollama completion
models from `/api/tags` and their available efforts from `/api/show`,
without duplicates, with bounded parallelism and time. Omit unavailable
providers. Neither discovery call requires a model turn.

## Tests

Uses: npm:jimp, npm:fs-extra

Run live using the installed local default tag at low effort, the
accelerated tag if present in the model list, otherwise the portable
tag. Make disposable folders under the test module's own folder with
fs-extra and draw the digits using jimp. Single prompt
echoes one word. A PNG drawn by the tests showing the number 42 in
large black digits on white, asked what number it shows with a JSON
schema requiring an integer field digits, answers structured digits
42. A bounded web-enabled one-shot with maxTurns 1 asked to reply only
with the word PEAR without using tools answers PEAR with usage. A PDF
is refused. Prove discovery lists the model, its low
effort and commands. In a temporary workspace with a junction src
to a real directory, change `export const x = 1;` in index.ts to 2
and leave os.d.ts untouched. Resume in the same workspace and answer
the value set, reject a different workspace. Read a known word in
a read-only session without changing the file. An operator in a
scratch folder lists a file by shell, names it and writes narration
in bypass mode. A tiny deadline aborts promptly. Clean up scratch
folders, use native paths and no setup specific to a system. Test
the edit, resume, judge and operator with live calls to all their
functions. The test package fs-extra provides mkdtemp, ensureSymlink
(type junction for a folder), writeFile, readFile and remove via
its default import. It provides the filesystem for those tests.
Never replace those proofs with a prompt that only reads the
test's own folder. Use the workspace path's real spelling.
The operator proof uses the named local model explicitly.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
