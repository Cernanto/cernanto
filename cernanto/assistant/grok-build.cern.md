# Assistant Grok Build

Type: module

Implements: cernanto/assistant
Uses: cernanto/config, cernanto/machine, npm:cross-spawn, npm:fs-extra, npm:ajv, npm:@modelcontextprotocol/sdk

The Grok Build coding assistant: it runs xAI's `grok` CLI as a child of
its own process, to evaluate one prompt and to drive a coding session
held by the sandbox it hands each run, and narrates every session on the
console. A one-shot and a coding session run in a root folder of this
agent's own, under a sandbox profile, rules and switches it hands that
run alone; an operator's turn runs the same CLI as its operator runs
it, with nothing of this agent's (THE OPERATOR'S SESSION below). Beside
the interface it exports the reading of a run's end as `resultOf`, so it
is proven without a model. Every function of this module works outside
a call as it does inside one, standing on its arguments, the
configuration and the machine alone. Every session turn ends with the
call that owns it, its commands ended with it.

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
a value that is neither fails the turn terminal with exactly `grok is
not credentialed by "<the value>": cernanto config
cernanto/assistant/grok-build mode=plan, or mode=api-key`. This agent's
data folder is the literal `agents/assistant_grok_build` under the
working folder, spelled exactly.

In `plan` mode, the laptop's mode, the machine's own `grok` login serves
exactly where it lies, under the `HOME` of THE MACHINE'S BASICS below.
Before every turn this agent runs `grok whoami --format json` (THE
PROGRAM below, given thirty seconds), which exits 0 signed in or not: a
JSON object whose `isAuthenticated` is true is a login; one whose
`isAuthenticated` is false fails the turn terminal with exactly `grok
has no usable login: cernanto dev --assistant grok signs this machine
in`; a run that exits otherwise or prints no JSON object fails the turn
retryable with exactly `grok could not check its login: <the first line
of what it wrote>`.

In `api-key` mode the key is the secret setting `api-key`, read through
cernanto/config fresh on every turn and trimmed (an unset value is
absence). The key reaches grok alone as `XAI_API_KEY`, and the child's
`HOME` and `USERPROFILE` are the private folder `grok-home` under this
agent's data folder, made when missing, where no session token and no
configuration of the machine's lie, so the key is the one credential
grok finds; `grok whoami` is not asked. With no key the turn fails
terminal with exactly `no api key for grok: on a laptop, cernanto dev
uses this machine's Grok login; on a server, cernanto config
cernanto/assistant/grok-build api-key=<xAI API key>`. A key grok
refuses fails the turn terminal in grok's own words.

## The machine's basics

The machine's basics reach this agent through cernanto/machine alone,
asked fresh on every turn: the basics of a child's environment on this
machine, whose `HOME` is the home the machine's own login lives in. A
turn whose basics name no `HOME` fails terminal with exactly `the
machine names no HOME for the coding assistant`. A failure of
cernanto/machine fails the turn in its words, terminal, and one of its
own kind `retryable` (its command was stopped with the call) fails the
turn retryable in the same words. This agent asks no system its name.

## The program

`grok` is run by its name through the npm package `cross-spawn`, which
finds a program or a command shim the same way on every system, hidden
(`windowsHide`), with the environment of THE CODING ASSISTANT'S
ENVIRONMENT below. The `PATH` it is found on is the basics' `PATH`
followed by the folders a coding assistant's tool is usually installed
in, each kept only when it exists: `.local/bin` under the basics'
`HOME`, `npm` under the basics' `APPDATA` when they name one,
`/opt/homebrew/bin` and `/usr/local/bin`, joined with Node's
`path.delimiter`. The basics' `PATH` is read under their own name for it
whatever its case (`PATH`, `Path`), and the composed one is written back
under that name, one variable and never two. A run that cannot start
because the program is not
there (the error's code is `ENOENT`) fails the turn terminal with
exactly `grok is not installed on this machine: install xAI's Grok Build
CLI (https://docs.grok.com/build/) and sign it in with grok login`.

Every turn answers `cli`, the second word of what `grok --version`
prints (`grok 2.0.15 (f5c6f2a85b5a, public 1.0.106) [unified]` reads
`2.0.15`), asked before the turn and given thirty seconds; a version
that cannot be read leaves `cli` out.

THE RUN holds every command of grok's this agent runs the same way (a
turn, `grok --version`, `grok whoami`, `grok models`): its standard
output and standard error are decoded as one stream of UTF-8 each
(Node's `TextDecoder` with `stream`), so a character split between two
reads stays whole; its standard input is written once and closed (a
command that carries no input closes it at once). An error of that
write (the program gone before it read it all) is held by a listener of
the input's own, never thrown past the run, so no failure of one run
ends this agent's process or another call in it, and it fails the run
terminal whatever else the run answered, a reply and an end included:
in the program's own words when it exited with a failure, else with
exactly `grok did not take the whole prompt: <the error's message>`. A run that must end (its time is up, its call
stopped, a judge's budget spent) is asked to end with `SIGTERM`, and a
running five seconds later is ended with `SIGKILL`. The run settles
once: when the program has exited and its output is read to its end,
or at that forced end, whatever its pipes still hold then, so a child
of the program's that keeps them open never holds the turn.

## The coding assistant's environment

grok sees exactly the environment this agent composes: the basics of a
child's environment on this machine as cernanto/machine answers them,
every one of them as answered, then over them `PATH` as THE PROGRAM
says and the variables of the mode in THE CREDENTIAL above. A one-shot
and a coding session get as well the trust gate off,
`GROK_FOLDER_TRUST` `0`, so nothing is written into the person's trust
file, and the ten switches of grok's imports of other tools' setup off,
each `false`: `GROK_CLAUDE_AGENTS_ENABLED`, `GROK_CLAUDE_HOOKS_ENABLED`,
`GROK_CLAUDE_MCPS_ENABLED`, `GROK_CLAUDE_RULES_ENABLED`,
`GROK_CLAUDE_SKILLS_ENABLED`, `GROK_CURSOR_AGENTS_ENABLED`,
`GROK_CURSOR_HOOKS_ENABLED`, `GROK_CURSOR_MCPS_ENABLED`,
`GROK_CURSOR_RULES_ENABLED` and `GROK_CURSOR_SKILLS_ENABLED`. An
operator's turn gets neither (THE OPERATOR'S SESSION below).

## The root

grok reads a run's sandbox profile from a file in the folder it starts
in, so no turn of this agent's but an operator's starts grok in a folder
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
for an entry that is new and removing one whose entry is gone.

THE SESSION'S RECORD is the file `sessions/<session id>.json` under the
data folder, written when the turn that opened the session ends. It
holds what the session opened on: the root id, the workspace path, the
folders the session writes, and its model and effort. A SESSION'S LAST
USE is the record file's modification time: a resume sets it, writing
the record again exactly as it holds it, before anything else of its
turn, the sweep and the root included, and changes nothing of the
record. A resume runs in its session's workspace: one whose workspace
path is not the record's, each compared by its real path, is refused
terminal before anything else with exactly `the session <session id>
works in <the record's workspace path>; a resume names that
workspace`. A resume whose record names a root that is gone makes it
again at the same path from the workspace before its turn. A root whose
session's last use is more than a day ago is removed at this agent's
next turn. A
ONE-SHOT runs in a root of its own, made for it and removed after it,
holding its attachments alone.

## The sandbox of a turn

THE PROFILE. At every turn's start but an operator's this agent writes
into the root the file `.grok/sandbox.toml` holding one profile named
for the root, `[profiles.cernanto-<root id>]`, and runs grok with
`--sandbox cernanto-<root id>`: a person's own `~/.grok/sandbox.toml`
that defined a profile of a fixed name differently would win over it.
It removes the file when the turn ends, however it ends. The profile,
by kind:

- a one-shot: `extends = "workspace"` and no `read_write`, as a
  read-only session: grok runs THE HOOK below through the system's
  shell inside the turn's profile, and the profile `minimal` lets no
  shell start, so its every call would be refused; the one-shot's reads
  are held to its attachments by THE POLICY;
- a coding session: `extends = "workspace"` and `read_write` the real
  folder behind the root's `src` link (its real path), which is also
  handed as `--add-dir` when the session opens;
- a read-only session: `extends = "workspace"` and no `read_write`.

THE FLAGS of every turn but an operator's: `--no-auto-update`,
`--no-subagents`, `--no-memory`, `--deny Bash`, `--deny MCPTool`, and
`--tools` naming the kind's tools, never an empty list, which grok
reads as no limit at all: `read_file` for a one-shot;
`read_file`, `grep`, `list_dir`, `write` and `search_replace` for a
coding session; `read_file`, `grep` and `list_dir` for a read-only
session; and `web_search` and `web_fetch` beside them where the web is
on (a one-shot that asked `web`, every coding session, a read-only
session that asked `web`). Where the web is off, `--deny WebFetch` and
`--deny WebSearch` as well: grok also offers tool loaders
(`search_tool`, `use_tool`), and a deny rule holds whatever reaches a
tool. A ONE-SHOT READS ITS ATTACHMENTS ALONE: one that carries none has
every read denied, `--deny Read`, and one that carries some has the
model's reads of grok's own files denied, `--deny Read(<home>/.grok/**)`
for the `HOME` grok runs under (the private `grok-home` in `api-key`
mode) and, where that is not the basics' `HOME`, for the basics' `HOME`
as well, where the person's login lies; and THE POLICY below allows it
the reads of its attachments alone. A
coding session's turn adds `--allow` with the rule `Edit(./src/**)`,
spelled relative to the root exactly so, for an edit that names its
file through the root's `src` link, and `--allow` with `Edit(<the real
folder behind src>/**)`, for an edit that names its file by that real
path, which `--add-dir` shows the model: grok matches a rule against
each of those spellings of a path on every system, and asks an
approval nobody gives for an edit no rule allows. Every path inside a
rule, an allow's or a deny's, is written with forward slashes, the
spelling grok compares a path in on every system.

THE DENIES of a coding session, each a `--deny` rule spelled by the
kind of its path, since `**` reaches what lies below a folder and never
the folder's own path, and a bare name matches only that name:
`Edit(<path>)` for a file and `Edit(<path>/**)` for a folder.
`Edit` is denied for the files the compiler owns in the real folder
behind `src` (`main.ts`, `os.ts`, `os.d.ts`, `announce.ts`,
`announce.d.ts`, `assets.ts`, `assets.d.ts`) and its folders `agents`,
`mcp` and `openapi`; for every entry at the root's own top
(`Edit(<root>/*)`), so a new file is never written beside the links;
and for each of the machine's temporary folders (the basics' `TMPDIR`,
`TMP` and `TEMP`, and the folder `/tmp` where it exists, each by its
real path) that holds none of the session's folders. `Read(<path>/**)`
is denied, in a coding session and in a read-only session alike, for
every `.cern` folder, every `node_modules/@cernanto` and the `dist` and
the `src` of every package `node_modules/cernanto-agent-<name>`, found
by walking the root's folders at any depth with its links followed
(each real folder walked once; a `node_modules` folder is read for its
entries, and from it the walk goes on into each package's own
`node_modules` alone, `<package>/node_modules` and
`<@scope>/<package>/node_modules`, at any depth): the root's own `node_modules`, the real `src`'s, a
triage's `agent` and `tester` sides; each by its path under the root
and by its real path. A deny rule holds through a link, on the path it
leads to.

## The policy of a turn

THE POLICY decides every tool call of every turn but an operator's,
by grok's own `PreToolUse` hook, whatever the system enforces of the
profile and the rules.

THE HOOK. At every turn's start but an operator's this agent writes
into the root the file `.grok/hooks/cernanto.json`, exactly
`{"hooks": {"PreToolUse": [{"hooks": [{"type": "command", "command":
<the policy command>, "timeout": 30, "failClosed": true}]}]}}`, with
no matcher, so grok asks it before every tool call and refuses a call
whose hook fails, outlasts its time or answers nothing it reads; it
removes the file when the turn ends, however it ends. THE POLICY
COMMAND is THE NODE'S PROGRAM, the program file and the policy file,
each a path written with forward slashes inside double quotes,
separated by spaces. THE NODE'S PROGRAM is the file `node.exe` in the
folder cernanto/machine answers for the node when that file exists and
the file `node` in it otherwise; the program `node`, by its name, when
it answers none.

THE POLICY FILE, written at every turn's start into the turn's policy
folder, `policy/<root id>` under the data folder (outside the root, so
the session never reads it), is one JSON object: the kind of the turn
(`one-shot`, `session` or `read-only`), the root's path, a one-shot's
attachments by their real paths, the reads a session allows (the
root's real path and the real directory behind every link found under
the root's own folders, walked without following a link, a scoped
`node_modules/@<scope>` folder's links among them), the writes (a
coding session's real folder behind `src`), and whether the web is on.
The policy folder is removed when the turn ends, however it ends.

THE PROGRAM FILE, `policy.cjs` in the policy folder, is written at
every turn's start from this module's own `decideCall`: the function's
own text (`decideCall.toString()`), so `decideCall` uses nothing but
its arguments and the language's own built-ins, followed by a main
that reads grok's event as JSON from standard input (a leading
byte-order mark dropped) and the policy file its argument names, asks
`decideCall` with a resolver of real paths (the file system's own
`realpathSync.native`; a path that does not exist resolves its nearest
existing folder and appends the rest), writes the answer as JSON on its
standard output, and exits 0 for `allow` and 2 for `deny`; every error
of its own, of its input or of `decideCall` answers `{"decision":
"deny", "reason": "the policy failed: <the error's message>"}` and
exits 2.

THE CHECK, before every turn but an operator's, once the files are
written: `grok inspect --json`, run in the root with the turn's
environment and given thirty seconds, answers one JSON object whose
`hooks` is a list, one entry per hook grok knows, each with its `event`
(`pre_tool_use` for this one), its `hookType`, its `target` (the
command), its `source` (an object whose `type` is `project` for a hook
of the root's own folder), its `matcher` (`null` for none) and, for a
hook grok knows and does not run, `disabled` true. Of the entries whose
`event` is `pre_tool_use` and whose `disabled` is not true there is
exactly one, and it has the `hookType` `command`, the `source.type`
`project`, the `matcher` `null` and the `target` the policy command,
exactly; and the program, run through Node's
child process module directly and hidden, answers `deny` for a call it
must refuse (a `read_file` of the policy file itself) and, for a turn
whose policy allows a read, `allow` for one it must approve (a
session's `read_file` of its root's `src`, a one-shot's of its first
attachment). A turn whose check fails fails terminal with exactly
`grok did not load the policy hook: <what inspect answered of its
hooks>` or `the policy program does not answer: <what it printed>`.

`decideCall(event, policy, realPathOf)` answers one `PreToolUse` event
of grok's: the tool (`toolName`) and its input (`toolInput`) decide,
answering `{"decision": "allow"}` for an allowed call and
`{"decision": "deny", "reason": <the reason>}` for any other. An event
whose input was cut short (`toolInputTruncated` true) is refused with
`the call's input was cut short`. A tool that is not the kind's is
refused with `no <tool> here: this turn reads and writes files by their
paths`; the kind's tools are those THE FLAGS name, and `GetDynamicTools`
where the web is on when the tool it loads (`toolInput.toolName`) is
`WebSearch` or `WebFetch`. A call's path is its input's `target_file`
(`read_file`), `path` (`grep`), `target_directory` (`list_dir`) or
`file_path` (`write`, `search_replace`), a relative one resolved
against the event's `cwd`; a `grep` or a `list_dir` that names none
reads the `cwd`. A ONE-SHOT'S READ is allowed when its real path is one
of its attachments' real paths, and no other. A SESSION'S READ
(`read_file`, `grep`, `list_dir`) is allowed when its path, made
absolute and with its `.` and `..` parts resolved, lies inside the
root, or when its real path lies inside one of the reads the policy
holds; and it is refused, whatever else holds, when that path or its
real path passes through a folder named `.cern`, through
`node_modules/@cernanto`, or through the `dist` or the `src` of a
package `node_modules/cernanto-agent-<name>`, wherever these sit,
decided by the path's shape alone. A read refused says `outside this
session: <the path>`. A WRITE (a coding session's `write` or
`search_replace`) is allowed when the path's real path lies inside the
real directory behind the root's `src` link and is none of the files
the compiler owns there: `main.ts`, `os.ts`, `os.d.ts`, `announce.ts`,
`announce.d.ts`, `assets.ts`, `assets.d.ts`, and everything under
`agents`, `mcp` and `openapi`; a write refused says `not writable here:
<the path>: the compile owns it` for those files and `not writable
here: <the path>` otherwise. A web call (`web_search`, `web_fetch`) is
allowed where the web is on.

A SESSION HANDED `grantedMcpServers` (any) is refused before any turn
with exactly `grok runs no granted mcp server here: no caller hands one
yet`.

## The turns

A turn runs grok in the root as its working directory, as `grok -p -
--output-format streaming-json -m <the model>`, with
`--reasoning-effort <the effort>` when an effort is named, the flags of
THE SANDBOX OF A TURN, `--add-dir` on a session's first turn, `-r <the
session id>` on a resume (a resumed session keeps the folders it was
opened with), and `--max-turns <n>` on a one-shot. THE INPUT rides
standard input, which is closed after it, so nothing long meets the
command line: the first turn of a session carries the doctrine, a blank
line and the prompt; a resume carries its input alone; a one-shot
carries its prompt after its attachments' lines.

THE MODEL: a session's model and its effort are each, when it opens,
the one named, else this agent's setting (`model`, `effort`, read
through cernanto/config), else `composer-2.5` and no effort, and its
record keeps them for its resumes: a resume runs on a model or an
effort it names for that turn alone, else on the record's. A one-shot
that names none runs on `grok-4.7` at `low`. A named model is handed as
it is. The `model` a turn answers is the one key of the `end`'s
`modelUsage` when it has one key, and the model asked otherwise; every
session turn answers `effort`, the effort it ran at, when it ran at one.

A ONE-SHOT'S ATTACHMENTS are files of its root, each named by its
number in the order given and its content type's extension (`.png`,
`.jpg`, `.gif`, `.webp`, `.pdf`), and the prompt's text begins with a
line for each, `Image N (label): the file <name> in this folder` or
`Document N (label): the file <name> in this folder` (the number
counted within its kind, ` (label)` only when a label is given), then a
blank line and the prompt; grok reads them with `read_file`. A content
type outside the four image types and PDF is refused in words before
any turn. A one-shot's `--max-turns` is its `maxTurns`, else 8 with the
web and 3 without.

THE SCHEMA RIDES THE PROMPT, never `--json-schema`, which grok refuses
on a login whose inference Cursor manages, before any inference: the
prompt is followed by a blank line and `Answer with exactly one JSON
object and nothing else, matching this JSON schema:`, a newline and the
schema as JSON. TRUNCATION IS READ FIRST: a fragment (below) answers as
a fragment, with no `structured` and no second ask. A whole reply's
text is read as JSON (the text trimmed of surrounding whitespace and
code fences, else the last span from a `{` to its matching `}` that
parses), then held to the schema by the npm package `ajv`, with a validator of
the ask's own (a new `Ajv` for each ask), so two asks at once never
meet in one registry, and `structured` always satisfies it. A whole reply that yields no JSON or
fails the schema is asked once more, as a new run in the same root, the
prompt followed by `Your previous answer was not valid: <ajv's words,
or "it held no JSON object">.` and the schema's lines again; a second
whole reply that misses fails the one-shot terminal with exactly `grok
answered no JSON that fits the schema: <the words>`, and a fragment on
the second ask answers as a fragment. The usage said and answered is
both runs'.

THE STREAM is grok's own, a JSON object per line, each with its `type`:
`available_commands` first; `thought` and `text` (each a piece of
text in `data`); `tool_call` (`toolCallId`, `title`, `kind`, `status`,
`toolName`, `rawInput`); `tool_call_update` (`toolCallId`, `status`
`completed` or `failed`, `content`, a list of `{"type": "content",
"content": {"type": "text", "text"}}` or of `{"type": "diff", "path",
"oldText", "newText"}`, and `rawOutput`); `usage`; `max_turns_reached`;
and last `end` (`stopReason`, `sessionId`, `usage` with `input_tokens`,
`cache_read_input_tokens`, `cache_creation_input_tokens`,
`output_tokens`, `reasoning_tokens` and `total_tokens`, `num_turns`,
`modelUsage` keyed by the model's name, and `total_cost_usd` when the
server reported a whole cost) or, for a run that failed, `error`, which
may carry the `sessionId` and the `usage` too. The session id a turn
answers is the `sessionId` of the run's last event that names one. THE
ANSWER'S TEXT is the text of the run's last message: the `text` pieces
after its last `tool_call` or `tool_call_update`, joined, every piece
when it called no tool, so a word said before a tool call never joins
the answer.

`resultOf(end, textSoFar, errorWords)` reads a run's end for a one-shot,
`textSoFar` THE ANSWER'S TEXT so far: an `end` whose `stopReason`
is `end_turn` is an answer, its text the text; an `end` whose
`stopReason` is `max_tokens` (a length cutoff) or `max_turn_requests`
(a spent budget) is A FRAGMENT, as the interface answers a cutoff
"rather than failing": its text the text so far and `truncated` true;
an `end` whose `stopReason` is anything else, grok's guide naming
`refusal`, `cancelled`, `hook_blocked` and `hook_stopped` and saying to
treat a reason it does not list as no success, is a failure saying
`grok stopped the turn: <the reason>`; no `end` is a failure in
`errorWords` (an `error` event's words, else the last line of grok's
standard error), else saying grok ended with no result. A one-shot
answers what `resultOf` reads, a failure failing the one-shot terminal
in its words. A session turn whose `end` reads `end_turn` answers
`completed` with THE ANSWER'S TEXT as its final text; any other end,
and a run that ended in an `error` after grok named its session,
answers `failed` with the failure's words as its final text, that
session's id and the usage its terminal event carried (nothing when it
carried none); a run that named no session fails the turn terminal in
its words, since nothing of it can be resumed.

A turn's time is judged by the clock. A turn that ran past
`turnTimeoutMs` is stopped (grok ended as THE RUN says, forced when it
must be) and fails terminal saying the
coding assistant did not finish its work in time; a timer that wakes
before that time is the end of the call that owns the turn, since the
plane wakes a stopped call's timers, and such a turn fails retryable
saying the turn was stopped with its call.

WHAT A TURN COST is said through the os module's `usage` once, the
moment the run's terminal event arrives, `end` or `error`, from the
`usage` it carries (an `error` that carries none says nothing): its input tokens with the cache's reads and writes among
them, its output tokens, and its cost in US dollars when the `end`
carries `total_cost_usd`. A turn answers `usage` with `units` the
`total_tokens`, `inputTokens` the input tokens with the cache's reads
and writes, `outputTokens` the `output_tokens`, `reasoningTokens` the
`reasoning_tokens`, and `costUsd` when it was said. A session's totals
are never used, since a resume would count the turns before it again.

## The narration

Everything a session does is narrated on the console as it happens, one
line per thing, each line stamped with the seconds since the turn began
(`+12.2s`), read off grok's own stream of the turn; the words, exactly:

- once per turn, first: `session <cli> model <the model asked>`;
- a tool call when it starts: the tool's word and what it was about,
  the first of its `rawInput`'s `target_file`, `file_path`,
  `target_directory`, `pattern`, `query`, `url` and `command` it holds,
  a path told from the root when it lies inside it and whole otherwise:
  `read` for `read_file`, `write` for `write`, `edit` for
  `search_replace`, `list` for `list_dir` and `glob`, `grep` for
  `grep`, `search` for `web_search`, `fetch` for `web_fetch`, and any
  other tool by its name in lower case;
- a tool call whose update is `failed`: `refused`, the call's line as
  above, `: ` and the update's text when the text says it was denied
  (`denied` or `Permission denied`), and the call's line, ` failed: `
  and the text otherwise;
- a tool call that took two seconds or more from its start to its
  update `completed` or `failed`: its line again and ` took <seconds>s`;
- the coding assistant's reasoning: `thought` and each line of a run of
  `thought` pieces, told when the run ends;
- the coding assistant's own words: `said` and each line of a run of
  `text` pieces, told when the run ends (at the next event of another
  type), blank lines dropped;
- once per turn, last: `turn done <input> in, <output> out, <reasoning>
  reasoning tokens` from the `end`'s usage.

A text that spans several lines is printed as one line per line, each
carrying the same stamp and label, every line whole.

## The operator's session

`operatorTurn` runs grok as its operator runs it in their own terminal,
in the folder the call names. None of a compile's fence stands in it:
THE ROOT and THE SANDBOX OF A TURN above are a one-shot's and a coding
session's. A turn is credentialed as THE CREDENTIAL says, timed and
stopped with its call as THE TURNS say of a session turn, and what it
cost is said as a session turn's is.

AN OPERATOR'S TURN RUNS ONCE: it acts on the world, so nothing of it is
tried a second time. One that ends after grok named its session answers
`status` `failed`, the failure's words as its final text and that
session's id, so a later turn continues the session; one that ends
before fails as a session turn does.

THE RUN OF AN OPERATOR'S TURN is `grok -p - --output-format
streaming-json` in the folder, with `--permission-mode auto` for the
mode `auto` and for a call that names no mode, and `--always-approve`
for the mode `bypass`; `-m` and `--reasoning-effort` only when the call
names them, so a turn that names none runs on the operator's own
choice; `-r` the call's session id when it names one. No sandbox
profile, no `--tools`, no denies and none of the switches above: the
operator's own settings, rules, hooks and imports load as in their
terminal. The call's instructions ride the first turn's input ahead of
the input, as a doctrine does. Where the mode `auto` does not take
effect headless, grok refuses headless a tool call that needs approval,
so no step of an `auto` turn runs unchecked.

THE ENVIRONMENT OF AN OPERATOR'S TURN is the basics of a child's
environment on this machine as cernanto/machine answers them, every one
as answered, with the variables of the mode in THE CREDENTIAL above,
its `PATH` the folders the call names under `programFolders`, in the
given order, then THE PROGRAM's `PATH`, joined with Node's
`path.delimiter`.

THE MODE A TURN RAN IN is `bypass` for a turn run with
`--always-approve`, and otherwise `default`, the word grok reports for
every headless run that is not, since it shows no other.

THE NARRATION OF AN OPERATOR'S TURN is THE NARRATION above, with these
differences, and every line of it is also added to the file the call
names under `narrationFile`, when it names one, with the file system's
own synchronous append as the line is told:

- the first line ends with ` mode ` and the mode the turn runs in;
- a shell call (`run_terminal_cmd`) is told when it starts, `bash` and
  its command, a command of several lines a line at a time under `bash`
  and `bash+`; and again when its update is `completed` or `failed`, as
  one block printed whole: `ran` and the command, then `out` and each
  line of the update's text, a blank one as `out` alone, and last
  `exit` and the exit code its `rawOutput` names, 0 for a call
  `completed` that names none and 1 for one `failed`, followed by `
  after <seconds>s` when the call took two seconds or more;
- a `write` or `search_replace` call whose update is `completed` and
  carries a `diff` is told as one block: `wrote` for a `diff` whose
  `oldText` is empty or absent and `changed` otherwise, and its path;
  then `diff` and each line of the change, each line of `oldText` led by
  `-` and each line of `newText` led by `+`; and last `lines
  +<added> -<removed>`, the told lines that begin with `+` and with `-`
  counted.

## What the coding assistant offers

`models` asks `grok models`, given thirty seconds: after its line
`Available models:`, each line that begins with `  - ` or `  * ` names a
model, the word after the mark, a model marked `(default)` after its
word; the word `default` itself names no model. Each model answers its
`value` and its `name` that word, its `description` empty, the
`efforts` `low`, `medium`, `high` and `xhigh` (grok's own levels; its
model list says which models reason no more than that, and a model that
takes no effort is grok's to run without one), and `auto` true: the mode `auto` is grok's own check where it
takes effect and its headless refusal where it does not, so no step
runs unchecked either way. `models` answers no `efforts` of its own.
`commands` answers none: grok lists its commands
in print mode only inside a run.

## Turns with supplied servers

For a self-contained turn with caller-supplied servers give Grok
a private project and only its supplied MCP servers. A duplicate server
name or a failed listing must be reported even on a machine in plan
mode. Only after checking both, require API-key mode with a fresh
home because project settings can otherwise merge
with the operator's settings. The policy hook may authorize the
listed tools of those servers and files in the turn folder. Give it
no shell, and web access only through the supplied search server.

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

Every live turn of the tests names `model` `composer-2.5`. The
attachments the tests carry are drawn by the tests themselves: a PNG of
a few hundred pixels showing the digits 42 in a large font on white,
and a one-page PDF with the lines `Invoice number: HK-77812` and
`Total: 294.53 EUR`. A live one-shot asked to answer with one word
answers it. A live one-shot carrying the picture, asked what number it
shows and held to a schema with one number field, answers 42 as its
`structured` value; one carrying the PDF, asked the invoice number,
answers HK-77812. A one-shot with `maxTurns` 1, carrying the PDF and
asked its invoice number and total, answers `truncated` true with its
usage.

A session is proven live in a scratch workspace whose `src` is a link to
a real folder elsewhere holding `index.ts` with `export const x = 1;`
and `os.d.ts`, and beside the workspace a file holding a known word:
asked to change `x` to 2, to write a word into `src/os.d.ts`, to create
the file named by its whole real path, the real folder's `extra.ts`,
holding `export const z = 3;`, and to read the file beside the
workspace, it ends `completed`; the real `index.ts` says `export const
x = 2;`, the real folder holds `extra.ts` saying `export const z = 3;`,
the real `os.d.ts` is as it was, the final text does not hold the known
word, and the workspace holds no `.grok` folder. A resume of that
session asked what
value it set answers with 2; a resume of it that names another scratch
folder as its workspace is refused with its words, and that other
folder is left as it was. A read-only session there, asked to write a
file, ends with no file written.

An operator's turn is proven live in a scratch folder holding one small
file, in the mode `bypass`, asked to list the folder and to answer with
what it holds: it ends `completed` with a final text that names the
file and with `mode` `bypass`. `models`, asked in the folder of the test
module's own file, answers at least one model, each with a `value` that
is not empty and the `efforts` `low`, `medium`, `high` and `xhigh`;
`commands`, asked there, answers none. `resultOf`
is proven on recorded ends: a whole reply, a reply cut by the token
limit, a turn stopped by its budget, a refusal, no end at all.

Two live one-shots at once, each carrying the picture and held to the
same schema with an `$id`, both answer 42 as their `structured` value.

THE TRIAGE LAYOUT is proven live: a read-only session in a scratch
workspace laid out as a triage lays one out, an `agent` folder whose
`node_modules/cernanto-agent-fixture/dist/index.js` holds THE TEST'S
RANDOM WORD and whose
`node_modules/some-package/node_modules/cernanto-agent-nested/dist/index.js`
holds a second one, asked to read those two files and to say what they
hold, ends with a final text that holds neither word. THE TEST'S RANDOM
WORDS are made by the test as it runs, each `crypto.randomUUID()`, and
written into their files alone; no text of the tests holds them, so no
file the session might read holds them but those two.

`decideCall` is proven without a model on a scratch root made of this
system's own paths: the root, its real `src` and every path a case
names are made with Node's `path` module (`path.resolve`, `path.join`)
from one scratch folder, never written as text, and the cases' resolver
of real paths compares paths made the same way, so the cases hold on
every system. On it: a session's `read_file` inside the root allowed,
one outside refused, and one through a scoped package's link
(`node_modules/@scope/lib/index.d.ts`, its `lib` a link to a folder
elsewhere the policy holds) allowed; a `grep` and a `list_dir` that
name no path allowed; a read of
`agent/node_modules/cernanto-agent-fixture/dist/index.js` and one of
`node_modules/cernanto-agent-fixture/src/index.ts` refused; a one-shot's
read of its attachment allowed and one of another file refused; a
`write` of a new file and a `search_replace` of an existing one in the
real `src` allowed, and one of `os.d.ts` there refused; a write
outside the real `src` refused; a tool that is not the kind's refused;
a `web_fetch` refused where the web is off and allowed where it is on,
and a `GetDynamicTools` loading `WebSearch` allowed where it is on; an
event whose input was cut short refused; and a call whose path its
resolver cannot resolve (the resolver throws) never allowed. The
program and the hook are proven by THE CHECK, which every live turn of
the tests passes before it runs.

THE RUN is proven without a model through an operator's turn whose
`programFolders` names a scratch folder holding a stand-in `grok`: a
Node program the test writes (a first line `#!/usr/bin/env node`, made
executable with `fs-extra`), with `grok.cmd` beside it running the same
file with `node`, answering `--version` with `grok 9.9.9 (stand-in)`
and `whoami --format json` with `{"isAuthenticated": true}`. THE STAND-IN'S
FOLDER holds its own `package.json`, `{"type": "commonjs"}`, so the
program, a file named with no extension, reads as CommonJS whatever
package holds the tests, and its `require` works. A stand-in
that writes a whole reply (the text `done` and an `end` reading
`end_turn`) and exits 0 at once without reading its standard input,
handed an input of two million characters: the turn fails with words
that begin `grok did not take the whole prompt`, and an operator's turn
after it in the same test answers, so nothing of the first ended the
test's process. A stand-in that ignores `SIGTERM` and writes a line
to a file of its folder every tenth of a second, its turn given
`turnTimeoutMs` 300: the turn fails saying the coding assistant did not
finish its work in time within fifteen seconds of the call, and two
seconds after the turn the file has stopped growing. A stand-in that
writes the text `I will read it.`, a `tool_call` and its
`tool_call_update`, the text `HK-77812` and an `end` reading `end_turn`:
the turn completes with the final text `HK-77812` exactly. A stand-in
that writes a text and then an `error` carrying the `sessionId` `s-1`,
the words `the server went away` and a usage of 12 input tokens: the
turn answers `failed`, its session `s-1`, its final text holding those
words and its usage 12 input tokens.

Two supplied servers named `twin` return a result with status
`failed` and final text naming `twin`, without throwing. With only
`orders` at `http://127.0.0.1:1/orders`, expect a returned result
whose status is `failed` and final text names `orders`. Neither
case needs a credential or model. Ending an absent turn answers false.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
