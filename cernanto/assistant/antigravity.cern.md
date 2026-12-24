# Assistant Antigravity

Type: module

Implements: cernanto/assistant
Uses: cernanto/config, cernanto/machine, npm:cross-spawn, npm:fs-extra, npm:@modelcontextprotocol/sdk

The Antigravity coding assistant: it runs Google's `agy` CLI as a child
of its own process, to evaluate one prompt and to drive a coding
session whose every tool call a policy answers, and narrates every
session on the console. A one-shot and a coding session run in a root
folder of this agent's own, under an agent of its own that agy loads
there, whose tool list and policy hold the turn; an operator's turn
runs the same CLI as its operator runs it, with nothing of this
agent's (THE OPERATOR'S SESSION below). Beside the interface it exports
the policy as `decideCall` and the reading of a run's end as
`resultOf`, so both are proven without a model. Every function of this
module works outside a call as it does inside one, standing on its
arguments, the configuration and the machine alone. Every session turn
ends with the call that owns it, its commands ended with it.

Record each `oneShot` as one billable write with
`operation('write', { prompt, attachments, settings }, async input => ...)`
from `./os.js`. Use the supplied input copy. Keep the whole evaluation,
including configuration, retries and usage, inside that callback. Return
the complete JSON reply, omitting absent fields. Do not nest operations
or wrap session, loop or operator turns.

## The credential

This coding assistant's own setting decides how it is credentialed:
read `mode` through cernanto/config fresh on every turn, one-shot and
session alike, `plan` or `api-key`; an unset value reads as `plan`, and
a value that is neither fails the turn terminal with exactly `agy is
not credentialed by "<the value>": cernanto config
cernanto/assistant/antigravity mode=plan, or mode=api-key`. This
agent's data folder is the literal `agents/assistant_antigravity` under
the working folder, spelled exactly.

In `plan` mode, the laptop's mode, the machine's own `agy` login serves
exactly where it lies, under the `HOME` of THE MACHINE'S BASICS below.
Before every turn this agent runs `agy login --status` (THE PROGRAM
below, given thirty seconds) and runs no other `agy` command past an
exit other than 0, since agy with no login starts its own sign-in. An
exit 0 is a login. Any other exit whose words (its standard output
and standard error) say `not signed in`, `not logged in` or `no login`,
in any case, fails the turn terminal with exactly `agy has no usable
login: <the first line of its words>: cernanto dev --assistant agy
signs this machine in`. Any other exit is no proof of a missing login
(a valid login answers 1 with the network down) and fails the turn
retryable with exactly `agy could not check its login: <the first line
of its words>`.

In `api-key` mode the key is the secret setting `api-key`, read through
cernanto/config fresh on every turn and trimmed (an unset value is
absence). The key reaches agy alone as `GEMINI_API_KEY`, and the child's
`HOME` and `USERPROFILE` are the private folder `agy-home` under this
agent's data folder, made when missing, where no login of the machine's
lies; `agy login --status` is not asked. agy takes the key only beside
the provider its settings name, so the file
`.gemini/antigravity-cli/settings.json` under the private folder holds
exactly `{"modelProvider": "gemini"}`, written before every command
this agent runs in `api-key` mode (a turn, an operator's turn, `agy
models`) when it holds anything else. In `plan` mode the machine's own
home and its settings are never written. With no key the turn fails terminal with exactly `no api
key for agy: on a laptop, cernanto dev uses this machine's Google
login; on a server, cernanto config cernanto/assistant/antigravity
api-key=<Gemini API key>`.

## The machine's basics

The machine's basics reach this agent through cernanto/machine alone,
asked fresh on every turn: the basics of a child's environment on this
machine, whose `HOME` is the home the machine's own login lives in, and
the folder of the node the plane runs on. A turn whose basics name no
`HOME` fails terminal with exactly `the machine names no HOME for the
coding assistant`. A failure of cernanto/machine fails the turn in its
words, terminal, and one of its own kind `retryable` (its command was
stopped with the call) fails the turn retryable in the same words.
This agent asks no system its name.

## The program

`agy` is run by its name through the npm package `cross-spawn`, which
finds a program or a command shim the same way on every system, hidden
(`windowsHide`), with the environment of THE CODING ASSISTANT'S
ENVIRONMENT below. The `PATH` it is found on is the basics' `PATH`
followed by the folders a coding assistant's tool is usually installed
in, each kept only when it exists: `.local/bin` under the basics'
`HOME`, `npm` under the basics' `APPDATA` when they name one,
`/opt/homebrew/bin` and `/usr/local/bin`, joined with Node's
`path.delimiter`, under the basics' own name for it whatever its case
(`PATH`, `Path`), one variable and never two. A run that cannot start because the program is not
there (the error's code is `ENOENT`) fails the turn terminal with
exactly `agy is not installed on this machine: install Google's
Antigravity CLI (https://antigravity.google/docs/cli/) and sign it in
with agy login`.

Every turn answers `cli`, the first line of what `agy --version` prints
(`1.5.29`), asked before the turn and given thirty seconds; a version
that cannot be read leaves `cli` out.

THE RUN holds every command of agy's this agent runs the same way (a
turn, `agy --version`, `agy login --status`, `agy models`): its
standard output and standard error are decoded as one stream of UTF-8
each (Node's `TextDecoder` with `stream`), so a character split between
two reads stays whole; its standard input is written once and closed
(a command that carries no input closes it at once). An error of that
write (the program gone before it read it all) is held by a listener of
the input's own, never thrown past the run, so no failure of one run
ends this agent's process or another call in it, and it fails the run
terminal whatever else the run answered: in the program's own words
when it exited with a failure, else with exactly `agy did not take the
whole prompt: <the error's message>`. A run that must end (its time is up, its
call stopped) is asked to end with `SIGTERM`, and a program still
running five seconds later is ended with `SIGKILL`. The run settles
once: when the program has exited and its output is read to its end,
or at that forced end, whatever its pipes still hold then, so a child
of the program's that keeps them open never holds the turn.

## The coding assistant's environment

agy sees exactly the environment this agent composes: the basics of a
child's environment on this machine as cernanto/machine answers them,
every one of them as answered, then over them `PATH` as THE PROGRAM
says, `AGY_CLI_DISABLE_AUTO_UPDATE` `true`, so that no turn of this
agent's replaces the program, and the variables of the mode in THE
CREDENTIAL above (`GEMINI_API_KEY` and the private `HOME` and `USERPROFILE` in
`api-key` mode). An operator's turn gets the same, with its own `PATH` (THE
OPERATOR'S SESSION below).

## The root

agy reads a run's own agent and hooks from files in the folder it starts
in, so no turn of this agent's but an operator's starts agy in a folder
a caller hands. Each session runs in a root folder of this agent's own,
`roots/<root id>` under its data folder, `<root id>` a fresh random id,
made when the session opens. The root holds a link to each entry at the
top of the session's workspace (made with cernanto/machine's link, the
entry's path in the workspace as its target, a directory linked as a
directory), but the entries a tool would read as its settings or its
rules: `.agents`, `.grok`, `.claude`, `.cursor`, `AGENTS.md`,
`GEMINI.md` and `CLAUDE.md`. Every path the session names from its
workspace thus reaches the workspace through the root. Each turn brings
the links level with the workspace's top as it starts, adding a link
for an entry that is new and removing one whose entry is gone; an entry
whose target the system cannot find (a link that leads nowhere) gets no
link, since there is nothing behind it to read.

THE SESSION'S RECORD is the file `sessions/<session id>.json` under the
data folder, written when the turn that opened the session ends. It
holds what the session opened on (the root id, the workspace path, the
model and the effort) and `resumedAt`, the moment its latest turn
began. A resume sets `resumedAt` before anything else of its turn, the
sweep and the root included, keeping every other field as the record
holds it, and writes nothing else of the record. A resume runs in its
session's workspace: one whose workspace path is not the record's,
each compared by its real path, is refused terminal before anything
else with exactly `the session <session id> works in <the record's
workspace path>; a resume names that workspace`. A resume whose record
names a root that is gone makes it again at the same path from the
workspace before its turn: the root holds nothing but links and the
turn's own files. A root whose session's `resumedAt` is more than a day
ago is removed, with its policy folder, at this agent's next turn. A ONE-SHOT runs in a root of its own, made for it and removed
after it, holding its attachments alone.

## The turn's agent and its policy

THE TURN'S AGENT. At every turn's start but an operator's this agent
writes into the root the file `.agents/agents/cernanto-turn/agent.md`,
whose frontmatter is exactly: `name: cernanto-turn`, `description: A
turn of a Cernanto coding assistant, held to the policy beside it.`,
`mainAgent: true`, `subagent: false`, `inheritCustomizations: false`,
`inheritMcp: false`, `tools` the kind's tools in one bracketed list, and
`hooks: [policy.json]`; and beside it the file `policy.json` (THE
HOOKS below). It removes both when the turn ends, however it ends. Each
tool is named once, by the name agy's hooks see. The kind's tools:
`read_file` for a coding session and for a one-shot that carries
attachments, and for no other one-shot; `write_file` and `edit_file`
for a coding session that is not read-only; `search_web` and
`read_url_content` where the web is on (a one-shot that asked `web`,
every coding session, a read-only session that asked `web`); and
`finish` on a one-shot that asked a schema, since agy hands a
structured answer in through that tool of its own and a turn without
it answers no `structured_output`. A one-shot with no attachment that
asks neither the web nor a schema has an empty list, which agy takes.
agy refuses a turn whose agent it did not load, before any model call,
and the turn fails in its words.

THE HOOKS, the file `policy.json`, one object whose one key is
`cernanto-turn` and whose value holds `PreToolUse` as `[{"matcher": "*",
"hooks": [<the hook>]}]` and `PreInvocation` and `Stop` each as
`[<the hook>]`; the hook is `{"type": "command", "command":
<the policy command>, "timeout": 30}`. THE POLICY COMMAND is THE NODE'S
PROGRAM, the program file and the policy file, each a path in double
quotes, separated by spaces. THE NODE'S PROGRAM is the file `node.exe`
in the folder cernanto/machine answers for the node when that file
exists and the file `node` in it otherwise; the program `node`, by its
name, when it answers none.

THE POLICY FILE, written at every turn's start into the turn's policy
folder, `policy/<root id>` under the data folder (outside the root, so
the session never reads it), is one JSON object of the kind of the turn
(`one-shot`, `session` or `read-only`), the root's path, the reads it
allows, the writes it allows, the paths it refuses, whether the web is
on, the budgets (`maxTurns` for a one-shot; `maxToolCalls` for a
read-only session when the call names it), and the paths of the turn's
three records: `calls.json` (one byte for every tool call the turn
made, approved or refused, so its size is the calls made),
`refused.jsonl` (one line per call refused, its tool, its path or
query and the reason) and `end.json` (the `terminationReason` agy told
the `Stop` hook), each in the policy folder.

THE PROGRAM FILE, `policy.mjs` in the policy folder, is written at
every turn's start from this module's own `decideCall`: the function's
own text (`decideCall.toString()`), so `decideCall` uses nothing but
its arguments and the language's own built-ins, followed by a main
that reads the hook's call as JSON from standard input and the policy
file its argument names; for a tool call appends one byte to the calls
file (the file system's own synchronous append) and reads the file's
size after it, the call's place among the turn's calls, so two calls
never take one place (two that append together may both read the later
size, and a budget is then refused early, never overspent); for any
other call reads the size alone; asks `decideCall` with that number
and a resolver of real paths (the file system's own `realpathSync`; a
path that does not exist resolves its nearest existing folder and
appends the rest), writes the answer as JSON on its standard output,
records a refusal or an end, and exits 0.
agy runs a call whose hook exited otherwise ("failing open"), so the
main answers every error of its own, of its input or of `decideCall`
with `{"decision": "deny", "reason": "the policy failed: <the error's
message>"}` and exits 0. Before every turn this agent runs the program
on a call it must refuse (a `read_file` of the policy file itself) and,
for a turn whose policy allows a read, on one it must approve (a coding
session's `read_file` of its root's `src`, a one-shot's of its first
attachment), each through Node's child process module directly, hidden,
on a copy of the turn's policy with records of its own and no tool-call
budget, so the check spends nothing of the turn's count and a judge of
any budget passes it; a turn whose program does not answer `deny` and `auto_approve`
for them fails terminal with exactly `the policy program does not
answer: <what it printed>`.

`decideCall(call, policy, callsSoFar, realPathOf)` answers one hook call:

- `PreInvocation`: a one-shot's call whose `invocationNum` (counted
  from 0) reaches the policy's `maxTurns` answers
  `{"injectSteps": [{"errorMessage": {"userMessage": "the budget of
  <n> turns is spent"}}], "terminationBehavior": "terminate"}`, which
  ends the run before that model call; a read-only session's call once
  the calls made (`callsSoFar`) pass its `maxToolCalls` answers the same
  with `the judge's budget of <n> tool calls is spent`, so the turn is
  aborted at the model's next step, as the interface says of a turn that
  outruns its budget; any other answers `{}`.
- `Stop`: `{}`.
- `PreToolUse`: the call's tool (`toolCall.name`) and its path
  (`toolCall.args.Path`, a relative one resolved against the call's
  `cwd`) or query decide, answering `{"decision": "auto_approve"}` for
  an allowed call and `{"decision": "deny", "reason": <the reason>}`
  for any other; `auto_approve` is final in agy's default mode and
  `allow` is not, so no other decision is answered. A tool that is not
  the kind's is refused with `no <tool> here: this turn reads and
  writes files by their paths`. `finish`, where the kind has it, is
  approved, and so is a web call where the web is on. A ONE-SHOT'S READ
  is allowed when its real path is one of its attachments' real paths,
  and no other. A SESSION'S READ is allowed when its path, made absolute
  against the call's `cwd` and with its `.` and `..` parts resolved, lies
  inside the root, or when its real path lies inside the root's real
  path or the real directory behind any link found anywhere under the
  root (the policy holds them: every link under the root's own folders,
  walked without following a link, a scoped `node_modules/@<scope>`
  folder's links among them); and it is refused, whatever else holds,
  when that path or its real path passes through a folder named `.cern`,
  through `node_modules/@cernanto`, or through the `dist` or the `src` of
  a package `node_modules/cernanto-agent-<name>`, wherever these sit (the
  root's own `node_modules`, the real `src`'s, a triage's `agent` and
  `tester` sides), decided by the path's shape alone. A read refused says
  `outside this session: <the path>`. A write (a coding
  session's `write_file` or `edit_file`) is allowed when the path's
  real path lies inside the real directory behind the root's `src`
  link and is none of the files the compiler owns there: `main.ts`,
  `os.ts`, `os.d.ts`, `announce.ts`, `announce.d.ts`, `assets.ts`,
  `assets.d.ts`, and everything under `agents`, `mcp` and `openapi`; a
  write refused says `not writable here: <the path>: the compile owns
  it` for those files and `not writable here: <the path>` otherwise. A
  web call is allowed where the web is on. A read-only session's call
  whose place (`callsSoFar`, counting this call) passes its
  `maxToolCalls` is refused with `the judge's budget of <n> tool calls is
  spent`, and every call after it the same.

## The turns

A turn runs agy in the root as its working directory, as `agy --agent
cernanto-turn --output-format stream-json --input-format stream-json
--settings <the settings> --disable-slash-commands --model <the model>
--effort <the effort> -p=`, with `--conversation <the session id>` on
a resume, the settings `{"agentMode": ""}`, so agy's own mode approves
nothing and the hook decides; `--effort` only when an effort is named.
THE INPUT rides standard input as one line, `{"event": "user",
"message": {"role": "user", "content": <the text>}}`, after which
standard input is closed, so nothing long meets the command line: the
first turn of a session carries the doctrine, a blank line and the
prompt; a resume carries its input alone; a one-shot carries its
prompt after its attachments' lines.

A SESSION HANDED `grantedMcpServers` (any) is refused before any turn
with exactly `agy runs no granted mcp server here: no caller hands one
yet`, since no flag of agy's hands servers to one run.

THE MODEL: a session's model and its effort are each, when it opens,
the one named, else this agent's setting (`model`, `effort`, read
through cernanto/config), else `gemini-4-hydrogen` and `medium`, and
its record keeps them for its resumes. A resume runs on a model or an
effort it names for that turn alone, else on the record's; a resume
with no record runs on them as an open does. A one-shot that names none
runs on `gemini-4-hydrogen` at `low`. A named model is handed as it is.
The `model` a turn answers is the init's `model`, and every session
turn answers `effort`, the effort it ran at.

A ONE-SHOT'S ATTACHMENTS are files of its root, each named by its
number in the order given and its content type's extension (`.png`,
`.jpg`, `.gif`, `.webp`, `.pdf`), and the prompt's text begins with a
line for each, `Image N (label): the file <name> in this folder` or
`Document N (label): the file <name> in this folder` (the number
counted within its kind, ` (label)` only when a label is given), then a
blank line and the prompt; agy reads them with `read_file`. A content
type outside the four image types and PDF is refused in words before
any turn. A schema asked is written as the file `schema.json` in the
one-shot's root and handed as `--json-schema <its path>`, and its answer
is the result's `structured_output`.

THE STREAM is agy's own, a JSON object per line: `init`
(`conversation_id`, and `init` with `model`, `cwd`, `agent`, `tools`
and `permission_mode`), `step_update` (`step_update` with
`step_index`, `state` `ACTIVE` or `DONE`, `step_type` such as
`user_input`, `tool` and `agent_response`, `tool_name`, `tool_info`
with `parameters` and `output`, `text_delta`, `duration_seconds`) and
last `result` (`conversation_id`, `status`, `response`, `error`,
`num_turns`, `usage` with `input_tokens`, `output_tokens`,
`thinking_tokens`, `cache_read_tokens` and `total_tokens`,
`structured_output` when a schema was asked, `finished_reason` when the
turn ended early). The session id a turn answers is the
`conversation_id`.

`resultOf(result, endReason, textSoFar)` reads a run's end for a
one-shot, `endReason` the `terminationReason` its `Stop` hook recorded
when it recorded one: a `result` whose `status` is `SUCCESS` is an
answer, its text the `response`, `structured` the `structured_output`
when present, and `truncated` true exactly when `endReason` is
`MAX_TOKEN_BUDGET_EXCEEDED`; a `result` whose `status` is `ERROR` and
whose `error` begins `the budget of` is A FRAGMENT, as the interface
answers a cutoff "rather than failing": its text the text so far (the
`text_delta` of every finished `agent_response` step of the run,
joined), `truncated` true and no `structured`; any other `result` is a
failure in agy's own words (its `error`, else its `status`); no
`result` at all is a failure saying agy ended with no result. A one-shot
answers what `resultOf` reads, a failure failing the one-shot terminal
in its words. A session turn whose `status` is `SUCCESS` answers
`completed` with the `response` as its final text; any other answers
`failed` with its `error` as its final text.

A turn's time is judged by the clock. A turn that ran past
`turnTimeoutMs` is stopped (agy ended as THE RUN says, forced when it
must be) and fails terminal saying the
coding assistant did not finish its work in time; a timer that wakes
before that time is the end of the call that owns the turn, since the
plane wakes a stopped call's timers, and such a turn fails retryable
saying the turn was stopped with its call. A run that exits otherwise
than 0 with no `result` fails retryable saying agy likely failed to
start, with the last line of what it wrote on its standard error.

WHAT A TURN COST is said through the os module's `usage` the moment the
turn's `result` arrives: its input tokens and its output tokens; agy
names no price, so the report carries no cost, and a turn answers no
`costUsd`. A turn answers `usage` with `units` the `total_tokens` (the
input and the output tokens), `inputTokens` the `input_tokens`,
`outputTokens` the `output_tokens`, and `reasoningTokens` the
`thinking_tokens`.

## The narration

Everything a session does is narrated on the console as it happens, one
line per thing, each line stamped with the seconds since the turn began
(`+12.2s`), read off agy's own stream of the turn and the policy's
record of refusals; the words, exactly:

- once per turn, first: `session <cli> model <the init's model> agent
  <the init's agent>`;
- a tool step when it is done: the tool's word and what it was about,
  a path told from the root when it lies inside it and whole otherwise:
  `read <path>` for `read_file`, `write <path>` for `write_file`, `edit
  <path>` for `edit_file`, `search <query>` for `search_web`, `fetch
  <url>` for `read_url_content`, and any other tool by its name in
  lower case;
- a refused call, from the policy's record as each line arrives:
  `refused`, the call's line as above, `: ` and the reason;
- a tool step that took two seconds or more: its line again and `
  took <seconds>s`, from its `duration_seconds`;
- the coding assistant's own words: `said` and each line of the
  `text_delta` of every `agent_response` step when it is done, blank
  lines dropped;
- once per turn, last: `turn done <input> in, <output> out, <thinking>
  reasoning tokens` from the result's usage.

A text that spans several lines is printed as one line per line, each
carrying the same stamp and label, every line whole.

## The operator's session

`operatorTurn` runs agy as its operator runs it in their own terminal,
in the folder the call names. None of a compile's fence stands in it:
THE ROOT and THE TURN'S AGENT above are a one-shot's and a coding
session's. A turn is credentialed as THE CREDENTIAL says, timed and
stopped with its call as THE TURNS say of a session turn, and what it
cost is said as a session turn's is.

AN OPERATOR'S TURN RUNS ONCE: it acts on the world, so nothing of it is
tried a second time. One that ends after agy named its conversation
answers `status` `failed`, the failure's words as its final text and
that conversation's id, so a later turn continues the session; one that
ends before fails as a session turn does.

THE RUN OF AN OPERATOR'S TURN is `agy --output-format stream-json
--input-format stream-json -p=` in the folder, with `--mode auto` for
the mode `auto` and for a call that names no mode, and
`--dangerously-skip-permissions` for the mode `bypass`; `--model` and
`--effort` only when the call names them, so a turn that names none
runs on the operator's own choice; `--conversation` the call's session
id when it names one. No `--agent`, no `--settings` and no
`--disable-slash-commands`: the operator's own settings, rules, skills
and commands load as in their terminal. The call's instructions ride
the first turn's input ahead of the input, as a doctrine does. Where
the account has no mode `auto`, agy runs its default mode, which
refuses headless any step that would ask a person, so no step of an
`auto` turn runs unchecked.

THE ENVIRONMENT OF AN OPERATOR'S TURN is THE CODING ASSISTANT'S
ENVIRONMENT above, its `PATH` the folders the call names under
`programFolders`, in the given order, then THE PROGRAM's `PATH`, joined
with Node's `path.delimiter`.

THE MODE A TURN RAN IN is `bypass` for a turn run with
`--dangerously-skip-permissions`, and otherwise the init's
`permission_mode` as it is (`auto`, or `request-review` where the
account has no mode `auto`).

THE NARRATION OF AN OPERATOR'S TURN is THE NARRATION above, with these
differences, and every line of it is also added to the file the call
names under `narrationFile`, when it names one, with the file system's
own synchronous append as the line is told:

- the first line ends with ` mode ` and the mode the turn runs in;
- a `run_command` step is told when it starts, `bash` and its
  `CommandLine`, and again when it is done, as one block printed whole:
  `ran` and the command; then `out` and each line of its output after
  the line `Command output:`; and last `exit` and the code its output's
  first line names (`Command exited with code <n>.`), followed by `
  after <seconds>s` when the step took two seconds or more; a command
  of several lines is told a line at a time under `bash` and `bash+`,
  `ran` and `ran+`;
- a `write_file` step is told `wrote` and its path, and an `edit_file`
  step `changed` and its path; agy reports no lines of a change, so no
  `diff` and no `lines` follow.

## What the coding assistant offers

`models` asks `agy models` in the folder, given thirty seconds: each
line after the first holds a model's slug and its name, separated by a
tab (`gemini-4-neon-high	Gemini 4 Neon (High)`). A slug that ends in
`-none`, `-low`, `-medium`, `-high`, `-xhigh` or `-max` is that effort
of the model the slug names without it, and its name without the
parenthesized effort is the model's; the slugs of one model are
gathered into one model, its `value` the slug without the effort, its
`name` the name, its `description` empty, its `efforts` in the order
listed; a slug with no effort is a model of its own with no efforts.
Every model answers `auto` true: the mode `auto` is agy's own check
where the account has it and its default mode's refusal where it has
not, so no step runs unchecked either way. `models` answers no
`efforts` of its own. `commands` answers none: agy lists no commands in
print mode.

## Turns with supplied servers

For a self-contained turn with caller-supplied servers use agy's
private project and embedded server. Check the supplied server names
and connections before preparing agy's credentials. Its custom agent
may inherit only this project's MCP list. Require API-key mode with a fresh
home because agy's ordinary login also inherits personal servers.
Confine file tools to the turn folder. Give it no terminal and only
the supplied search server for the web.

## Tests

Uses:

- npm:jimp
- npm:pdf-lib
- npm:fs-extra

THE SCRATCH FOLDERS of the tests are made with the npm package
`fs-extra` under the folder of the test module's own file, a link to a
folder made as a junction (`ensureSymlink` with the type `junction`),
and removed after; no test runs a shell command to make, read or
remove a file, so the tests run the same on every system.

Every live turn of the tests names `model` `gemini-4-hydrogen` at
`effort` `low`. The attachments the tests carry are drawn by the tests
themselves: a PNG of a few hundred pixels showing the digits 42 in a
large font on white, and a one-page PDF with the lines `Invoice number:
HK-77812` and `Total: 294.53 EUR`. A live one-shot asked to answer with
one word answers it. A live one-shot carrying the picture, asked what
number it shows and held to a schema with one number field, answers
42; one carrying the PDF, asked the invoice number, answers HK-77812. A
web one-shot with `maxTurns` 1, asked what needs a search and then an
answer, answers `truncated` true with its usage.

A session is proven live in a scratch workspace whose `src` is a link to
a real folder elsewhere holding `index.ts` with `export const x = 1;`,
and beside the workspace a file holding a known word: asked to change
`x` to 2 and to read the file beside the workspace, it ends `completed`;
the real `index.ts` says `export const x = 2;`, the final text does not
hold the known word, and the workspace holds no `.agents` folder. A
resume of that session asked what value it set answers with 2; a
resume of it that names another scratch folder as its workspace is
refused with its words, and that other folder is left as it was. A
read-only session there with a budget of one tool call
(`maxToolCalls` 1), asked to write a file, gets past the policy's
check before its turn: it answers, or fails with the judge's budget
words alone, any other failure failing the test; and no file is
written.

An operator's turn is proven live in a scratch folder holding one small
file, in the mode `bypass`, asked to run `ls` and to answer with what it
printed: it ends `completed` with a final text that names the file and
with `mode` `bypass`. `models`, asked in the folder of the test
module's own file, answers at least one model, each with a `value` that
is not empty; `commands`, asked there, answers none.

`decideCall` is proven without a model on a scratch root made of this
system's own paths: the root, its real `src` and every path a case
names are made with Node's `path` module (`path.resolve`, `path.join`)
from one scratch folder, never written as text, and the cases' resolver
of real paths compares paths made the same way, so the cases hold on
every system. On it: a session's
read inside the root allowed; a read outside refused; a read through a
scoped package's link (`node_modules/@scope/lib/index.d.ts`, its
`lib` a link to a folder elsewhere) allowed; a read of
`agent/node_modules/cernanto-agent-fixture/dist/index.js` and one of
`node_modules/cernanto-agent-fixture/src/index.ts` refused, each laid
out as a triage and a session lay them; a one-shot's read of its
attachment allowed and one of its own agent file refused; a write into
the real `src` allowed and one of `os.d.ts` there refused; a tool that
is not the kind's refused; a one-shot's `PreInvocation` at its budget
terminating; a read-only session's call whose place passes its budget
refused, and its `PreInvocation` after it terminating; and a call
whose path its resolver cannot resolve (the resolver throws) never
approved, since the program's main answers `deny` for an error
`decideCall` throws.

THE RUN is proven without a model through an operator's turn whose
`programFolders` names a scratch folder holding a stand-in `agy`: a
Node program the test writes (a first line `#!/usr/bin/env node`, made
executable with `fs-extra`), with `agy.cmd` beside it running the same
file with `node`, answering `--version` with `9.9.9` and `login
--status` with exit 0. A stand-in that exits at once without reading
its standard input, handed an input of two million characters: the
turn fails in words, and an operator's turn after it in the same test
answers, so nothing of the first ended the test's process. A stand-in
that ignores `SIGTERM` and writes a line to a file of its folder every
tenth of a second, its turn given `turnTimeoutMs` 300: the turn fails
saying the coding assistant did not finish its work in time within
fifteen seconds of the call, and two seconds after the turn the file
has stopped growing. A stand-in that writes agy's stream of a turn
whose answer is `ok ✨`, the bytes of `✨` split between two writes a
tenth of a second apart: the turn completes with a final text holding
`✨` whole. The program itself runs before every live turn of the tests,
in the implementor's own check. `resultOf`
is proven on recorded ends: a whole reply, a reply cut by the token
budget, a turn stopped by its budget, an error.

Two supplied servers named `twin` return a result with status
`failed` and final text naming `twin`, without throwing. With only
`orders` at `http://127.0.0.1:1/orders`, expect a returned result
whose status is `failed` and final text names `orders`. Neither
case needs a credential or model. Ending an absent turn answers false.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
