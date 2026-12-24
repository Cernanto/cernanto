# Assistant OpenCode

Type: module

Implements: cernanto/assistant
Uses: cernanto/config, cernanto/machine, npm:@opencode/sdk, npm:@opencode/client, npm:fs-extra, npm:ajv, npm:@modelcontextprotocol/sdk

Embed OpenCode 2 in this module using the official TypeScript SDK.
Each turn owns one in-process host. A compile edits its own source files, a
judge reads, a single prompt sees only its attachments and the web it
asks for, and an operator works as in their own terminal.
Everything works when called directly as well as inside a call.
Record each `oneShot` as one billable write with
`operation('write', { prompt, attachments, settings }, async input => ...)`
from `./os.js`. Use the supplied input copy. Keep the whole evaluation,
including configuration, retries and usage, inside that callback. Return
the complete JSON reply, omitting absent fields. Do not nest operations
or wrap session, loop or operator turns.
Use fetch directly for Ollama metadata, including in ollamaRead.
Keep one implementation in src/index.ts.

## The embedded host

Import `OpenCode` from `@opencode/sdk`. Use `await OpenCode.create(options)`
as the client itself. The client package is for types only. Use the
host's sessions and events APIs. If the SDK declarations leave a type
unresolved under NodeNext, describe that part with the public client
types and the host's methods. Keep the boundary typed.
Never find, probe, install or execute an OpenCode program. No child
environment setup, server process, HTTP listener, port or login to a
local server. No changes to process-wide settings, working directory
or environment. Concurrent calls have independent hosts, locations,
model choices, credentials, permissions and stop signals.

Use a single helper to open and dispose the host on every path,
including discovery. Read the installed SDK's version once, by
walking up from `import.meta.resolve('@opencode/sdk')` to the
package.json whose name is `@opencode/sdk`. Pass it as `app.version`
and report it in the optional cli field. Narration says SDK.
Never hardcode a version. Give startup and discovery at most
thirty seconds each.
Bound every wait by the turn's stop. On stop abort the model request
and event subscription and interrupt the session with
`client.sessions.interrupt({sessionID})` under a fresh short deadline.
Always await `client.close()` with a bound, even after a failed turn.
If opening completes after cancellation, close that late host too.
Clear timers and listeners. Use turnTimeoutMs over the
whole turn (an hour by default). A timer woken before the deadline by
the plane means the call stopped and fails retryable saying the turn
was stopped with its call. An elapsed deadline fails terminal with
`the coding assistant did not finish its work in time`. If the deadline or
call stop interrupts the stream, the original stop reason wins over
any later error from the SDK, even after prompt admission.

## The provider

Read this agent's own settings through cernanto/config afresh. They
describe one model, by the names OpenCode's own configuration uses:
`model`, `api-key`, `base-url`, `effort` and `context-window`. `model`
is `<provider>/<model>`. The provider is the text before the first
slash. Everything after it, further slashes included, is the provider's
own name for the model.

- `ollama` is the Ollama server of this machine. It takes no key and no
  address.
- `openai-compatible` and `anthropic-compatible` are a server of the
  operator's own that speaks that format. `base-url` is required,
  including its version path, and `api-key` is optional.
- Any other provider is a hosted one, by OpenCode's id for it, such as
  `anthropic`, `openai`, `google` or `openrouter`. `api-key` is
  required, and `base-url` replaces the provider's own address.

Refuse a missing setting before any work and give the command that sets
it, as `cernanto config cernanto/assistant/opencode api-key=<key>`. For
a missing `model` show three values, `anthropic/claude-sonnet-5-6`,
`ollama/<tag>` and `openai-compatible/<name>`. A `base-url` is an HTTP
or HTTPS address without credentials, a query or a fragment. Never
print keys, store them in a session record, or expose a provider key to
a shell.

A turn uses the model and effort it asks for, else the settings
`model` and `effort`. A name without a slash is a model of the
configured provider, the one the setting `model` names. The other
settings are that provider's: refuse a turn or a resume on another
provider and name both. Where `model` is not set, name the provider
asked for and give the command that sets `model`. `ollama` needs no
settings and is always taken. Beside another configured provider it
runs with its own default effort and context limit.

With no effort asked or set, the effort is `default`, which every model
accepts and which leaves the choice to the model. The Ollama tags
`qwen4:35b-a3b-dflash2-nvfp4` and `qwen4:35b-a3b` take `low` instead
when they offer it. Never fall back to another model.

Configure the provider explicitly in the host's `config.content` JSON
string, since OpenCode's automatic discovery races a cold run. The
`providers` map has one entry, under the private id
`cernanto-<provider>`. Under OpenCode's own id for a hosted provider, a
login stored on the machine or a key in the environment replaces the
configured key. OpenCode's model selection is `provider/id` in config
and `{providerID,id,variant}` in the client, with the private id in
both. Every model this module answers, narrates or records has its
public name, without the prefix.

The entry of a hosted provider has `canonical`, OpenCode's id for it,
which inherits its package and its catalog data. The other providers
have `package` instead: `@opencode/ai/providers/anthropic-compatible`
for that one and `@opencode/ai/providers/openai-compatible` for
`openai-compatible` and `ollama`. In `settings` put `baseURL`
(`http://127.0.0.1:11434/v1` for `ollama`), `apiKey` only where there
is a key, and `transport: "http"`, because a WebSocket does not go
through the `fetch` below. `models` holds the chosen model alone, keyed
by the provider's name for it.

The configuration never holds the key. `apiKey` there is a random word
made for that host. Supply a per-host `fetch` in the creation options.
On requests under the provider's address, compared by origin and at a
path boundary, it puts the key in the word's place in whichever header
carries it and rejects redirects. Keep the key in memory only, out of
SDK configuration and session files. Pass on the request body, headers,
streaming response and cancellation signal. Leave other requests as
they are.

Learn the model of a hosted provider or of `anthropic-compatible`
before the turn's host opens, from the catalog the SDK carries. Open an
isolated host with that entry in an empty private directory, find the
model in `client.model.list({location})`, asking again every 25
milliseconds for up to five seconds, and close it. Take from the model
`package`, `settings.baseURL`, `limit`, `capabilities.tools`,
`capabilities.input`, the `id` of each of its `variants`, which are its
efforts, and `cost`. Keep them for the life of the process by provider,
model and `base-url`. A model newer than the SDK is listed as well,
without a price. A package that does not begin with
`@opencode/ai/providers/` means OpenCode cannot serve that provider by
itself: refuse it and point to `openai-compatible` and
`anthropic-compatible`. A hosted provider listed without an address
needs `base-url`. Write the address found here into the entry of the
turn's host, because the machine's own settings can change an inherited
one.

A coding turn needs a model with tools. Images go to a model whose
input lists `image`, and to a server of the operator's own, which
answers for itself. On a hosted provider and on `anthropic-compatible`
a named effort is the `variant` of the session's model. Refuse one the
model does not list and name those it does. `ollama` and
`openai-compatible` take the effort as `reasoning_effort` in the `body`
of the model's entry, `none` for off and omitted for on or default.
Report the effective effort.

For `ollama` a model is an installed tag, including its colon. Use
exactly the requested tag. Reject cloud tags, including any local alias
whose model metadata reports remote_host or remote_model. Ask Ollama at
`http://127.0.0.1:11434` by POST `/api/show` with JSON `{model: tag}`
before inference. Report an absent server or model with the remedy,
never download anything. Require completion and, for a coding turn,
tools. Use its capabilities for vision and `thinking.values` for
efforts, strings as given, true as `on` and false as `off`, without
duplicates. Never claim a level the model cannot take, or infer one
from a custom tag. Disable the built-in Ollama provider on this road.
For Ollama alone set `compatibility: {maxTokensField: "max_tokens"}` on
the model entry. Ollama reads max_tokens and ignores OpenCode's default
max_completion_tokens. Honor a local Modelfile's smaller positive
num_predict and num_ctx limits as well. Read these from the lines of
the optional parameters string in /api/show, an exact name, whitespace
and an integer. Ignore absent and nonpositive limits. Keep the model's
sampling defaults.

The context limit is the setting `context-window`, an integer from 8192
to 1048576 read with the model. It goes into the model entry as
`limit.context`. Without it a hosted provider's model keeps the
catalog's limits and every other model has 131072 tokens. For those
others give the entry also an output limit of at most 16384 tokens,
never more than a quarter of the context, and capabilities, tools true
where supported, input text and also image where supported, output
text. For a local model cap the limit at the model's positive numeric
`*.context_length` in the `model_info` returned by /api/show and, when
that exact tag is already loaded, at the positive context_length it has
in the models of Ollama's GET /api/ps. A cold model may have no entry.
Never change the machine's global Ollama settings. Keep the limit with
the choice a session opened on across resumes, still respecting a lower
actual allocation. Narrate the chosen context limit once per coding
turn.

## The private workspace

The data folder is `agents/assistant_opencode` under the working
folder. Give each new compiler session its own random directory under
it with a private configuration directory and a separate root.
One-shots and loops get fresh private directories removed after use.
For all three use `database: {path: ":memory:"}` to avoid importing
machine credentials, `config: {directory, project:false, claude:false,
content}`, `instructions: {claude:false}`, `models: {fetch:false}`
and `fs: {filewatcher:false}` on the SDK host. Config has update `disable`,
share `disabled`, automations, snapshots, formatter and lsp false,
plugins `["-opencode.tools","-opencode.provider.ollama","-opencode.provider.lmstudio","-opencode.provider.vllm","-opencode.provider.openrouter"]`
and policies denying `provider.use` on `*` then allowing the private
id of the selected provider. Put permission rules under `permissions` alone, never in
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

The root is the session location. At
each turn mirror the workspace's top entries there by cernanto/machine
links (directory and file distinguished by the target), keeping them
current and skipping dangling entries and configuration and rule
files such as .opencode, opencode.json, opencode.jsonc, .agents,
.claude, .grok, .cursor, .git, AGENTS.md, CLAUDE.md and GEMINI.md.
A one-shot's root is empty. Keep an atomic session record outside the
root under a safe file name derived from the session ID. Preserve the
original real workspace, private directory, model, effort, readOnly,
web and tool cap. A resume must find both this record and the
OpenCode session via `client.sessions.get` in the same location.
For persistence across hosts, save the compiler session with
`client.experimental.session.export({sessionID, sanitize:false})`
in `session.json` inside that compiler profile, outside its root,
atomically and with mode 0600. Only the small lookup record lives
outside the profile. Keep the exported conversation out of debug logs.
On resume check the saved ID and real location against the original
record first. Use `client.experimental.session.import({...saved,
location: {directory: root}})` before getting the session. The import
needs this explicit top-level location even when saved.info.location
is correct. Verify the restored identity and location. Refuse
an unknown session or a changed workspace before sending input. Never
silently create a missing session. A resume uses the opening choices
even if settings changed, with the provider's key and address as they
are set now. An explicit override of model or effort lasts for that
turn only. Never weaken a reading session. Sweep
compiler profiles unused for more than a day, touching a resume
before the sweep and leaving active profiles alone. Expire the saved
conversation and its lookup record with the profile. A lookup record
may be removed only if it points to that expired profile.

## The tool decision

Use the same ordered permissions in config and on session creation,
each `{action,resource:"*",effect}`. Deny `*` first. Offer only
`ask` for read, external_directory and, on writable sessions only,
edit (covers write and edit). On a one-shot offer none of those.
Offer webfetch as ask only where the web is on (writable sessions,
or web requested). Web search on these turns requires an explicit
provider because an interactive chooser cannot run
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

On every open and resume of `session-a` or `session-b`, derive the
expected sibling `workspace-a` or `workspace-b` from the canonical
session path, independently of both links. Before granting any
source or package access through `src`, require its canonical target
to be exactly that workspace's real `src` directory. In the mirror's
entry loop resolve the source link once. Validate that very target
and use it for the source, read and package roots. Never follow the
link a second time to decide what to grant. Check the workspace and
the directory themselves, even when `assets` is missing.
If the check fails, grant no source access through that link and
allow no edits or writes for the turn. Keep ordinary workspaces
outside these compiler pairs working, including a junction to their
source directory.

Grant the session's read-only `assets` link only with a valid source
and only when it resolves to that same workspace's real `assets`
directory. Refuse a substituted target or an escape through a child
link. Deny edits and writes inside the canonical assets directory
regardless of spelling, including an absolute path, an alias under
`src` and a new file. Never let a replaced `src` turn assets into
writable source. This grants no additional package roots.

## Searching declarations

Give compiler sessions (including a read-only session) one more
file tool, `grep`. Implement it in process through the host's SDK
plugin option. In the plugin's setup await
`ctx.tool.transform(editor => editor.add(...))`. Use the tool
name `grep`, a description explaining its scope, an input JSON
schema requiring two strings `path` and `pattern` and an async
execute returning `{ content: text }`. Permit the tool in the
compiler permission rules alone and match any permission ask to
that same tool. Count and narrate a call like a read. Never
enable a shell, a command, a general directory search or another
built-in tool to do it. One-shots, loops and the operator do not
get this plugin.

Search one readable TypeScript declaration file (.d.ts, .d.mts
or .d.cts) for a nonempty case-sensitive literal up to 256
characters. No regular expressions. Reuse the compiler's read
checks on the spelled and canonical paths when the tool runs,
whether or not the SDK asks. Reject escapes, blocked paths,
other file kinds and missing files uniformly. Read only a regular
file up to 16 MiB. Return matching lines in order with one-based
numbers, at most 40 lines, at most 240 characters per line and an
explicit indication when clipped. Honor the turn's cancellation.
Tell the writer briefly in its initial prompt that grep searches
one local declaration by literal, with an example using a symbol,
and that local files use read or grep, never webfetch or shell.
Do not add these words on every resume.

## The conversation

Use `client.sessions.create({location:{directory},model,permissions,title})`
with a fixed title so no model writes a title. On resume check the
recorded location, then switch the session's model when needed.
Subscribe with `client.events.subscribe({signal})` and receive
`server.connected` before prompting. `client.sessions.prompt` takes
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
words. A failure of the configured provider adds the provider, the model
and the address asked, and for a refused credential the command that
sets the key: `<its words> (provider openai, model gpt-6.2-sol, address
https://api.openai.com/v1). Set a valid api-key: cernanto config
cernanto/assistant/opencode api-key=<key>`. Let OpenCode retry transient
provider errors internally. A transient host startup failure is
retryable. Never replay an operator turn.

Account each `session.step.ended` of this turn exactly once, even
when a later step fails. Tokens input plus cache.read and cache.write
are input, output plus reasoning are output, the sum is units,
reasoningTokens the reasoning. Add the step's cost where the catalog
has a price for the model, omit costUsd everywhere else. Report these counts through the os module's usage,
including each ask of a correction. Narrate sessions live on the
console in whole lines stamped `+<seconds>s`. Start with session,
SDK, model and effort, then tool name and path, query or command as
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
JPEG, GIF and WebP on vision models. For a responseJsonSchema request
only JSON in the prompt. On `ollama` and `openai-compatible` also put
`response_format:{type:"json_schema",json_schema:{name:"answer",strict:true,schema}}`
in the model's body. On every other provider write the schema into the
prompt and accept a reply inside one code fence, as a loop turn does.
Validate the parsed reply with a fresh Ajv per ask. Return structured beside text
only on success. Correct a whole invalid answer at most once with
validation feedback, holding both asks to one budget and accounting
both. A fragment never retries and never carries structured.

A length cutoff or exhaustion of maxTurns answers truncated true
with the text so far. When maxTurns is supplied, enforce the bound
before a further model request reaches the endpoint. OpenCode can
continue a length cutoff even with agent steps set. In the per-host
fetch count the POSTs under the provider's address before forwarding,
across corrections.
Past the bound return a local nonretryable 400 response without
forwarding and recognize that local cutoff alone as a fragment.
If the denied continuation left an
empty assistant message, return the preceding fragment from the
current request. A turn with one admitted response whose finish is
length and whose text is PART answers PART, truncated true, even when
the client creates an empty follow-up step. A request sending
maxTurns 1 must still permit its first model response.

## The operator and discovery

An operator works in the folder named, on the operator's own settings,
commands and skills, with no compile root or restrictions. Operator
and discovery hosts use the machine's usual OpenCode settings. An
operator's turn that names no model runs on the setting `model`, and on
the machine's own default when that is not set. A model of the
configured provider and an `ollama/<tag>` run as in every other turn,
with their provider's entry added to the machine's settings. A name of
any other provider belongs to the machine's own settings and is taken
as named, with nothing added and nothing asked of the configured
provider. `models` lists with the configured provider's entry added.
Keep operator sessions across turns with a separate SDK database at an
absolute path under the agent's data folder. A resume checks the
existing session and directory. Mode auto or absent means ordinary
OpenCode checks with every pending permission refused immediately,
mode bypass approves pending permissions once except mandatory asks
(metadata.required true), always respecting explicit denies. Report
the mode actually used as `default` or `auto-approve` respectively.
Append narration as it happens to narrationFile when given. Include
mode at the start, shell command lines at start and end under bash and
ran, output under out and exit code under exit, writes and edits with
their paths and any reported diff and line counts. Use the SDK's
chosen shell. When programFolders are supplied, register a host-local
plugin in the SDK options with `id` and `setup`. Use its
`ctx.shell.hook("create.before", ...)` to prepend those folders in
order to the command's PATH using the native delimiter. Keep the
rest of that environment unchanged.

In the operator's folder ask `client.command.list({location})` and
`client.model.list({location})` without a prompt. A cold host can
answer with an empty catalog while it is activating its built-ins.
Before discovery, await `client.plugin.list({location})` with nonempty
data, retrying every 50 milliseconds for up to five seconds.
Repeat an empty command or model listing during
that startup window. An early empty response is never the final list.
Observe cancellation and the discovery deadline throughout.
Keep returned order,
names and descriptions when present, with the configured model first.
Use the public provider/id as model value, each once, and variants' ids
as efforts, auto true for headless checks.
Local model discovery is asynchronous. Include Ollama completion
models from `/api/tags` and their available efforts from `/api/show`,
without duplicates, with bounded parallelism and time. Omit unavailable
providers. Neither discovery call requires a model turn.

## Turns with supplied servers

For a self-contained turn with caller-supplied servers use a fresh
private OpenCode profile. Allow the supplied HTTP servers on the
loopback only for this turn. Keep the HTTPS requirement on configured
servers. Give the turn the session's file tools confined to its own
folder, no shell, and web access only through the supplied search
server.

## Tests

Uses: npm:jimp, npm:fs-extra

Run live on a local model at low effort,
`ollama/qwen4:35b-a3b-dflash2-nvfp4` if it is in the model list,
otherwise `ollama/qwen4:35b-a3b`. Every call names both but a resume,
which names neither and answers the opening ones. Make disposable
folders under the test module's own folder with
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
Check the SDK version reported on both compiler and operator turns
has the form of a version and that the operator's narration names
the SDK with that same value. Never expect a particular release.
Prove two concurrent one-shots can each answer their own distinct
word without mixing replies or usage. Use the local model for both.

With two supplied servers named `twin`, check that the error names
`twin` and says the name is repeated or duplicated. With only
`orders` at `http://127.0.0.1:1/orders`, expect a returned result
whose status is `failed` and final text names `orders`. Neither
case needs a credential or model. Ending an absent turn answers false.
A single prompt that names the model `no-such-provider/any` is refused
in words that name `no-such-provider`.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
