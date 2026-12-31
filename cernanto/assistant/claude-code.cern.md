# Assistant Claude Code

Type: module

Implements: cernanto/assistant
Uses: cernanto/config, cernanto/machine, npm:@anthropic-ai/claude-agent-sdk, npm:fs-extra

The Claude Code coding assistant: it
runs the coding assistant's own tool as a child of its own process to evaluate
one prompt and to drive a coding session, every tool call of a
session answered by a policy without a model and the session's shell
fenced by the coding assistant's sandbox. An operator's turn runs the same
tool as its operator runs it, with no policy and no fence of this
agent's (THE OPERATOR'S SESSION below). Beside the interface it exports that
policy as `decideTool` and the shell's fence as `shellSandbox`, so
both are proven without a model. Every function of this module works
outside a call as it does inside one, standing on its arguments, the
configuration and the machine alone: this source's own tests call them
directly. Every session turn ends with the
call that owns it, its commands ended with it, and the coding assistant's
deadlines and tool budgets stay in force.

Record each `oneShot` as one billable write with
`operation('write', { prompt, attachments, settings }, async input => ...)`
from `./os.js`. Use the supplied input copy. Keep the whole evaluation,
including configuration, retries and usage, inside that callback. Return
the complete JSON reply, omitting absent fields. Do not nest operations
or wrap session, loop or operator turns.

## The credential

This coding assistant's own setting decides how it is credentialed: read
`mode` through cernanto/config fresh on every turn,
one-shot and session alike, one of `plan`, `api-key` and `bedrock`; an
unset value reads as `plan`, and a value that is none of the three
fails the turn terminal with exactly `claude is not credentialed by
"<the value>": cernanto config cernanto/assistant/claude-code mode=plan,
mode=api-key or mode=bedrock`. A one-shot that names no model
or effort runs on `sonnet` at `low`. A session that names no model or
effort runs on this agent's settings `model` and `effort`, read through
cernanto/config when it opens, else on `claude-sonnet-5-6` at
`medium`: the coding default of every compile on this coding
assistant, which names no model of its own. THE SESSION'S RECORD, the
file `sessions/<the session id>.json` under this agent's data folder,
written after the turn that opened the session, keeps the model and the
effort it opened on, so a resume that names none runs on them and a
setting changed while the session lives never moves it; a resume whose
record is gone runs on the settings as they are then. Every session
turn answers `effort`, the effort it ran at. The
login is the machine's own, used where it lies and kept current by
the coding assistant itself. This agent's data folder is the literal
`agents/assistant_claude_code` under the working folder, spelled
exactly; one-shots run in a scratch directory under it.

In `plan` mode, the laptop's mode, the coding assistant runs on this machine's
own login exactly where it lies, the machine's keychain or `~/.claude`,
which the bundled CLI resolves as it does for every other session on
the machine; the machine's `HOME` and user ride the environment for
that (THE CODING ASSISTANT'S ENVIRONMENT below).

In `api-key` mode the key is the secret setting
`api-key`, read through cernanto/config
fresh on every turn and trimmed (an unset value is absence; a value that
is not a plain key, a JSON login file for one, is ignored). The key reaches the coding assistant as `ANTHROPIC_API_KEY`, the
coding assistant alone (the shell's sandbox denies it to the session's commands,
THE SHELL below). With none, the turn fails terminal with exactly `no api key for claude: on a laptop, cernanto dev uses this machine's
Claude login; on a server, cernanto config
cernanto/assistant/claude-code api-key=<api key>`.

In `bedrock` mode the coding assistant gets `CLAUDE_CODE_USE_BEDROCK=1`;
`AWS_REGION` from the configuration's `region` (required:
without it the turn fails terminal with exactly `bedrock needs
cernanto/assistant/claude-code/region: cernanto config cernanto/assistant/claude-code region=<aws region>`);
`ANTHROPIC_BEDROCK_REGION_PREFIX` from `bedrock-prefix` when
set (one of us, eu, apac, jp, au, global); the model pins
`ANTHROPIC_DEFAULT_OPUS_MODEL`, `ANTHROPIC_DEFAULT_SONNET_MODEL` and
`ANTHROPIC_DEFAULT_HAIKU_MODEL` from `models` (its `opus`,
`sonnet` and `haiku`: full Bedrock model or inference-profile ids,
each passed when set); and `AWS_BEARER_TOKEN_BEDROCK`, the Bedrock API
key, from the secret setting `bedrock-key`, read as
the api key is; with none, the turn fails terminal with exactly `no
bedrock api key: cernanto config
cernanto/assistant/claude-code bedrock-key=<api key>`. The
aliases a caller names (`opus`, `sonnet`) stay as given: the coding assistant
maps them through the pins.

Its own words for a dead login: "not logged in", "please run /login",
"invalid api key", a 401, "unauthorized", a revoked or expired token;
what heals it: `cernanto dev` (it runs this machine's Claude sign-in
when none is there). An `assistant` message whose `error` is
`authentication_failed`, `oauth_org_not_allowed`, `account_on_hold` or
`billing_error` fails the turn terminal the same way, naming the kind.
A transient coding assistant failure is retried up to three times inside the
turn. An error result whose text begins `Prompt is too long` (the
CLI's refusal of a context, synthesized before a request or echoed
from one) is terminal: the turn fails at once with exactly `the prompt
is too long for the model: <the CLI's words>`.

## The machine's basics

The machine's basics reach this agent through cernanto/machine alone
(THE MACHINE below), asked fresh on every turn: the basics of a child's
environment on this machine, whose `HOME` is the home the machine's own
login lives in, and the folder of the node the plane runs on. A turn
whose basics name no `HOME` fails terminal with exactly `the machine
names no HOME for the coding assistant`.

## The machine

The machine under this agent is reached two ways, each asked fresh on
every turn. cernanto/machine answers the basics of a child's
environment on it and the folder of the node the plane runs on; a
failure of it fails the turn in its words, terminal, and one of its
own kind `retryable` (its command was stopped with the call) fails the
turn retryable in the same words. `cernanto-agent` answers
THE TOOLBOX below: `cernanto-agent` is the program
`<release>/runtime/materialize/dist/agent/bin.js`, `<release>` the folder
`machine().release.folder` from the synchronous `machine()` of
`./os.js`, run with the node of that release, its own
`<release>/bin/node` when that file exists and otherwise the program
`node` in the folder cernanto/machine answers; the program is named
`node` on every system. This agent goes by what the two answer and
asks no system its name.

## The toolbox

The toolbox is `cernanto-agent`'s answer for this agent's own folder
`toolbox` under its data folder and THE PROGRAMS below, asked at
every turn as a command: `<node> <cernanto-agent> --toolbox <the folder>`
followed by every program of the list, each its own argument, started
with the child process module directly, hidden, and given sixty
seconds. `cernanto-agent` keeps the folder current with the programs of the
list the machine has, answers one JSON document on its standard
output, `{path, programs, shell}`, and exits 0; a command that exits
otherwise failed, in the words of the last line of its standard
error, which fail the turn terminal. A COMMAND THAT A SIGNAL ENDED
before its sixty seconds were over was stopped with the call that
owns the turn, whose commands the plane ends with it: such a turn
fails retryable saying the turn was stopped with its call, as a
session stopped with its call does. `path` is the `PATH` value this
agent hands on, under which the coding assistant's shell finds those programs
alone on every system; `programs` are the programs of the list the
toolbox holds; and `shell` is the toolbox's own shell program, present
where the toolbox is a root of its own and holds one, and absent
where the machine's own programs are linked. THE PROGRAMS: `bash`, `sh`, `ls`, `find`,
`tree`, `pwd`, `basename`, `dirname`, `realpath`, `readlink`, `cat`,
`head`, `tail`, `tac`, `sed`, `nl`, `wc`, `stat`, `grep`, `egrep`,
`fgrep`, `rg`, `sort`, `uniq`, `cut`, `tr`, `awk`, `paste`, `comm`,
`diff`, `cmp`, `jq`, `echo`, `printf`, `env`, `true`, `false`, `test`,
`[`, `expr`, `date`, `sleep`, `xargs`, `file`, `strings`, `od`,
`hexdump`, `md5`, `shasum`, `openssl`, `sandbox-exec`, `bwrap`,
`socat`, `security`: the read-only programs a coding assistant's shell needs,
every one of which reads, formats or shells; the helpers the coding
assistant runs its sandbox with, `sandbox-exec` on macOS and `bwrap` and
`socat` on Linux; and, on macOS, the keychain's `security`, which the
coding assistant asks for its login.

## The coding assistant's environment

The coding assistant's CLI subprocess sees exactly the environment this agent
composes. It always gets `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` and
`CLAUDE_CODE_DISABLE_ORG_MEMORY=1` (the coding assistant's memory across turns
and compiles and its organization memory both off, for one-shots and
sessions alike), `CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT=1`
(the API's own limit is the one limit on a prompt's size, whatever
model the plane names) and the variables of the mode in THE CREDENTIAL
above, exactly the ones it names; in `plan` mode the environment is the
basics alone. The basics:
the basics of a child's environment on this machine as cernanto/machine
answers them (THE MACHINE above), every one of them as answered (the
bundled CLI resolves the machine's own login under their `HOME`), with
`PATH` replaced by the toolbox (THE TOOLBOX above). The coding assistant runs on the settings this agent hands it alone: the
mcp servers the session's policy grants are the ones loaded, and the
operator's own mcp configuration, user settings, project files and
plugins stay out of every session. THE OPTIONS THAT KEEP THEM OUT, by
the SDK's own names, ride every turn, one-shot and session alike:
`settingSources` empty (no settings file of the user, the project or
the folder is read), `strictMcpConfig` true (the coding assistant loads no mcp
configuration but what this agent hands it) and `permissionMode`
`default`; a one-shot carries `persistSession` false as well, so it
leaves no session record on the machine. The SDK runs its own bundled CLI,
found by itself; a turn answers `cli`, the version that served it, as
the coding assistant announces it at the turn's start.

## The turns

A turn runs in the session's workspace as its working directory, on
the model and effort the call names, with the coding assistant's own standing
instructions and the doctrine appended to them: the same bytes for
every session of the plane, the session's own context riding its first
user message. THE STANDING INSTRUCTIONS are the SDK's system prompt
preset `claude_code` with its `excludeDynamicSections` set, on a
one-shot and on a session turn alike, the doctrine the preset's
`append`: that option is what takes the per-session context (the
working directory, the date and the like) out of the instructions and
puts it in the first user message. A resume continues the recorded
session. When a schema is asked, it is asked through the coding assistant's own
structured-output mechanism and the value answered as `structured`
beside the text (THE TEXT ROAD below when that fails).

AN ERROR RESULT is a result the coding assistant marks as an error (`is_error`)
or whose `subtype` is anything but `success`. ITS WORDS are its
`errors` joined with `; `, and with none its `subtype` read with a
space for each underscore (`error_max_structured_output_retries` reads
`error max structured output retries`). A session turn that ends in an
error result answers `failed` with those words as its final text; a
one-shot fails with them.

A turn's time is judged by the clock. A turn that ran past
`turnTimeoutMs` is stopped and fails terminal saying the coding assistant did
not finish its work in time; a timer that wakes before that time is
the end of the call that owns the turn, since the plane wakes a
stopped call's timers, and such a turn fails retryable saying the
turn was stopped with its call.

A TURN ENDS AT ITS RESULT. The coding assistant's run reports one
result, which is the turn's: a one-shot, a session turn and a turn
with supplied servers answer with it. A command the coding
assistant's shell started can outlive that result (a program that
waits on its standard input for ever, one left in the background),
and the coding assistant's CLI process then stays open behind it, its
stream with it, for as long as the command lives. So from the result
on the run is given five seconds to end by itself and is then closed
(the SDK's `close` on the query), nothing more read of it: the close
ends the CLI process, and the plane ends what descends from it with
it. The read that was waiting on the stream when the run is closed is
dropped, and whatever it comes to after the close, an end or a
failure, is nothing of the turn's. A run that ended by itself within
that time is closed as it always was.

A one-shot answers from the prompt alone; with the web asked, exactly
web search and fetch are on. THE TOOLS A ONE-SHOT HOLDS are named to
the coding assistant in the SDK's `tools` option, on every ask of a
one-shot: `WebSearch` and `WebFetch` when the web was asked, an empty
list otherwise. The coding assistant then holds those two whole, or no
tool of its own; left with its own set it keeps the web search behind
`ToolSearch` and fetches a page through a sub-agent, which a one-shot
denies, and every prompt carries the whole set's descriptions.
THE TOOLS OF A ONE-SHOT are decided by
name, wherever the coding assistant asks: `WebSearch` and `WebFetch` are allowed
when the web was asked; `StructuredOutput` is allowed whenever a
schema was asked, since the coding assistant's structured-output mechanism hands
its answer in through that tool of its own (the SDK's declarations do
not name it), asks a `PreToolUse` hook about it and never the
permission callback, and a turn refused it ends with no answer; every
other tool is denied by name. The turn budget is `maxTurns`, else 8
with the web and 3 without. A one-shot reports `truncated: true` when
the token limit, context window or turn budget cuts the reply short.

For a one-shot alone, a result of subtype `error_max_turns` ends the
request immediately with a fragment, even when a schema was requested.
Return the result's reply text if present, otherwise the top-level
assistant's text blocks so far concatenated in order with no added
separator, or the empty string if it wrote none. An empty result
text also uses this fallback. Retain
these text blocks only during a one-shot. A session or operator turn
can run for an hour and must never accumulate a second copy of its
narration for this purpose. Exclude tool output, reasoning and error
messages. In particular, skip every text block of an assistant message
carrying an `error` field, including `rate_limit` and `overloaded`.
Keep any earlier ordinary text. When only error messages arrived
the fallback text is empty. Keep the credential checks and error
narration unchanged.

Omit `structured` for this fragment. Keep the reported model, usage and
cost. Never retry this result or take the text road for it. Other
errors and the rules of session and operator turns are unchanged.

A completed one-shot answers the reply's text, the structured value,
the usage and the cost as the coding assistant reports them. The `model` a turn
answers (one-shot and session alike) is the model the coding assistant announces
at the turn's start as the one serving the conversation. A run that
produces no result fails retryable saying the coding assistant likely failed to
start. A CODING ASSISTANT RUN THAT THROWS with no result yet is read by its
words, the error's message and, after `: `, the tail of what the CLI
wrote on its standard error: the words of a sandbox that cannot start
fail the turn terminal as THE SHELL says, a dead login's fail it
terminal as THE CREDENTIAL says, a transient failure's are tried again
within the three times, and any other words fail it retryable the same
way, `the coding assistant likely failed to start: <the words>`. AN ERROR
RESULT whose words are a transient failure's is tried again within the
same three times, a structured-output failure excepted, which takes
THE TEXT ROAD below.

WHAT A TURN COST is said through the os module's `usage` the moment the
coding assistant's result reports it, for a one-shot and a session turn alike:
its input tokens with the cache's reads and writes among them, its
output tokens and its cost in US dollars; a result that ends in
an error and reports its accounting is said as well, and a one-shot
asked once more on THE TEXT ROAD below says each of its two asks.
THE COST OF A TURN IS THE TURN'S OWN. The result's `total_cost_usd` is
a running total: a session that is resumed goes on from what its
earlier turns cost, so the result of a turn that resumes one carries
them again. The cost of such a turn is the result's total less THE
TOTAL THE SESSION HAD AS THE TURN BEGAN. This agent asks Claude Code
for that total the moment the run that resumes the session exists,
before it reads the run's first message: the run's own read of the
session's usage, its method
`usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET` called
with `skipBehaviors` true so that no transcript is scanned, whose
answer's `session.total_cost_usd` is the total, in whatever process
the session's earlier turns ran. The read never fails a turn and is
never waited for past the turn's result: where the method is not
there to call, where the read fails or has not answered by then, or
where it answers no number, the total is the one the same session's
last result reported, which this agent keeps by session id for the
life of its process, under the id each turn answers, and where it
kept none the turn's cost is the result's total as it is. A total
below the one the turn began at is counted as it is. A one-shot's
cost and the cost of a session's first turn are the total as it is.
That one figure is the cost said through `usage` and the `costUsd`
the turn answers, for a session turn and an operator's turn alike.

A one-shot that carries attachments shows them to the model before
the prompt, in the given order: each is introduced by a line of its
own, `Image N (label):` or `Document N (label):` (the number counted
within its kind, the label when given), and follows as the picture or
the document itself, an image under its content type and a document
under `application/pdf`; the prompt comes last. A one-shot without
attachments carries the prompt as text. Everything else of the turn
(the standing instructions, the tools, the output format, the turn
budget, the retries, the text road) is the same on both roads. A
content type outside the four image types and PDF is refused in words
before any turn.

THE TEXT ROAD FOR A STRUCTURED ANSWER: a one-shot that asked a schema
and ends in an error result whose words contain `structured output`
is asked ONCE MORE on the same road as the first ask, its attachments
shown as before, with the schema in the prompt in place of the
coding assistant's mechanism: the prompt followed by a
blank line and `Answer with exactly one JSON object and nothing else,
matching this JSON schema:`, a newline and the schema as JSON; the
reply's text is read as JSON (the text trimmed of surrounding
whitespace and code fences, else the last span from a `{` to its
matching `}` that parses) and answered as `structured` beside the
text; a reply that yields no JSON fails the turn with the words of the
first ask's error result followed by `; the text road answered no
JSON`. Any other error result fails as it did.

## The narration

Everything a session does is narrated on the console as it happens,
one line per thing, each line stamped with the seconds since the turn
began (`+12.2s`), read off the coding assistant's own stream of the turn; the
words, exactly:

- a tool the coding assistant uses, at the ask: the tool's name in lower case
  and what it was about: the path relative to the workspace, the
  pattern, the url or query, or the command (`+12.2s read
src/index.ts`, `+3.8s bash grep -rn waitForEvent src`, `+15.8s
toolsearch select:WebFetch`);
- a refused tool call: `refused`, the same words, then `: ` and the
  reason (`+3.8s refused bash node src/index.ts: node is not a
read-only program; the compile runs tsc, the lint rules and the
tests and resumes this session with the report`);
- the coding assistant's reasoning: `thought` and the text of each thinking
  block of the coding assistant's messages; a block whose text the coding assistant
  withholds (an empty block beside its signature) still prints one
  line, `thought (the coding assistant keeps the text)`; a redacted block reads
  `thought (redacted)`;
- the coding assistant's own words between actions and at the end: `said` and
  the text of each text block of the coding assistant's messages, every one, the
  last among them; a block whose whole text, trimmed of whitespace
  and code fences, is one JSON object (a judge's verdict) reads as
  its entries instead, one `said` line per entry, `<name>: <value>`:
  a string's further lines each as a `said` line of their own, a list
  of strings its items joined by `, `, any other value as JSON on one
  line;
- the coding assistant's plan, each time the coding assistant writes it: one `plan` line
  per item, `[ ]` pending, `[-]` in progress, `[x]` done, from the
  items of the plan tool's call (`TodoWrite`, each item's `content`
  and `status`);
- a tool that failed: the tool's line again, `failed:` and the
  coding assistant's error text, the content of the tool's result marked as an
  error; a shell command that failed (exit code 2 or more, or killed)
  reads `bash <command> exit <code>` followed by the last twenty lines
  of its output, each as its own line, from that content; a shell
  command that ended with exit code 1 prints its own line alone,
  whatever the coding assistant marked the result as;
- a tool that took two seconds or more: its line again and ` took
<seconds>s`, measured from the ask to the tool's result;
- a wait: `api retry <attempt>/<max> after <status or error>,
<delay>s` when the coding assistant retries an API request; `rate limit
<status> <type>, resets <time>` when the coding assistant reports a rate limit
  at the status `allowed_warning` or `rejected`, the time in epoch
  seconds; `compacting context` when the coding assistant starts compacting the
  conversation, and `context compacted <before> -> <after> tokens`
  when it has; `still running <tool> <seconds>s` every ten seconds a
  tool keeps running, from the coding assistant's progress reports; `thinking
~<n> tokens` while the model thinks, from the coding assistant's estimate,
  printed at most once every fifteen seconds and whenever the
  estimate crosses a further thousand tokens, so a long think reads
  as a rising count;
- once per turn, first: `session <cli version> model <model>
tools <count>` from the coding assistant's announcement at the turn's start,
  and `mcp <server> <status>` for each mcp server it lists;
- once per turn, last: `turn done <n> model calls, model <api
seconds>s of <wall seconds>s` from the turn's result (the model calls
  it counts, its API time and its wall time);
- a provider-side problem mid-turn: `error <kind>` from the error kind
  the coding assistant's message carries (`rate_limit`, `overloaded`,
  `server_error`, `max_output_tokens`, ...); `model refusal
<category>: <original model> -> <fallback model>` when the coding assistant
  falls back to another model after a refusal, and `model refusal: `
  and the text when it reports a refusal with no fallback; `warn ` and
  the text of a warning the coding assistant reports.

A text that spans several lines is printed as one line per line, each
carrying the same stamp and label, blank lines dropped, every line
whole.

## The policy

A compile session is unattended: every tool call is answered by the
policy below, which the coding assistant consults at the ask, before the call
runs and for every call, the reads it would otherwise allow without
asking included, on both roads the coding assistant offers for the decision,
with one decision and one narration for both; the policy's answer
carries the amended input when it amends the call. The session writes
code; the compile runs tsc, the lint rules and the tests and resumes
the session with the report. The rules, exactly:

Writes are allowed inside the session's workspace alone, and there
everywhere but what the compiler owns: the project files
(package.json, tsconfig.json, platform.d.ts, package-lock.json), the
generated files (src/main.ts, src/os._, src/announce._, src/assets.*,
and everything under src/agents, src/mcp, src/openapi), assets/,
node_modules, dist, types, everything under `.cern`, and the previous
compile's folder `previous/`, which the compile writes before the
session opens and the coding assistant reads.

A READ-ONLY session (`readOnly: true`, a judge's) answers every write
with a refusal: the Write, Edit, MultiEdit and NotebookEdit tools are
denied naming the mode, the shell's sandbox carries an empty
`allowWrite` (the sandbox's own temp directory stays) and `denyWrite`
the whole workspace, and WebSearch and WebFetch are denied as
sub-agents are unless `web` was asked, when exactly those two are
allowed (each counted by `maxToolCalls` like any call); reads follow
a coding session's rules. `maxToolCalls` counts every tool call the policy
sees in the turn: the call past the cap, and every call after it, is
denied with `the judge's budget of <n> tool calls is spent: answer
now from what you have read`, and the turn goes on, so what the
session says next is its answer.

Reads are free inside the workspace except `.cern` and the platform's
own packages under node_modules (`@cernanto/*`); another agent's
package under node_modules (`cernanto-agent-*`) carries its
declarations (`types/`) and its manifest there, which are readable,
and a path under such a package's `dist` or `src` is refused as the
implementation. A path a tool names may be absolute or relative (the
coding assistant's Read, Write and Edit tools name files by absolute path): a
relative path is resolved against the workspace, an absolute one is
taken as it is, and the call is denied when the path climbs with `..`
or lands outside the workspace, naming the path (the workspace
itself, `.` or its own absolute path, is inside); a Glob pattern that
is absolute or climbs is denied; a Grep pattern is a regular
expression. A path under the real workspace behind the session's
`src` link names the same file as its twin under the session's
workspace, and the coding assistant may use either name. A Glob or Grep naming
no path searches `src`: the policy fills the path in through the
amended input.

THE SHELL (the Bash tool) is fenced by the coding assistant's sandbox: the
command runs in bash exactly as the coding assistant wrote it, pipes, quoting of
every kind (`$'\x1b'`, `$(...)`, backticks, heredocs), loops, `cd` and
redirects to files included, and the operating system decides what it
may touch. The policy refuses the tool's `run_in_background` option
alone (a compile session runs everything in the foreground) and
narrates the command. On session turns the sandbox is on and required:
every command runs inside it, bash is admitted under it without a
question, and a machine that cannot sandbox fails the turn terminal naming
the two packages to install (Seatbelt on macOS, bubblewrap and socat
on Linux). The sandbox's network admits no domain, so the plane's own
ports are out of its reach, and the credential variables
`ANTHROPIC_API_KEY` and `AWS_BEARER_TOKEN_BEDROCK` are denied to the
commands by the sandbox's own `credentials` (its `envVars`, each of the
two by its `name` with the `mode` `deny`). The filesystem lists, with
every path absolute, the workspaces and the toolbox by their real paths
(a link resolved before it is listed): `allowRead` is the session's workspace, the real
directory behind every link at the top of it and behind every link at
the top of each directory in it (the `src` link of a code workspace,
where the compile's files live; the `previous` and `current` links of
a judge's root, where the previous compile's code and the current
contracts live; the `agent/src` and `tester/src` links of a triage
root and their `node_modules`, where the code and the tests the judge
reads live), and the toolbox; `allowWrite` is the two workspaces
alone, the sandbox's own session temp directory writable beside them
and named by `$TMPDIR`; `denyRead` is the operator's home directory
(the basics' `HOME`) and the directory holding the node the plane runs
on (the folder cernanto/machine answers, when it answers one), the plane's
working folder (the current directory),
every home directory and every mounted volume (`/Users`, `/home`,
`/root`, `/Volumes`, `/mnt`, `/media`; the workspaces and the toolbox
under them are re-opened by `allowRead`), `/usr/local` and
`/opt/homebrew`, and, in both the session's workspace and the real
one, `.cern`, `node_modules/@cernanto` and every
`node_modules/cernanto-agent-*` package's `dist` and `src`;
`denyWrite` is, in both workspaces, the project files
(`package.json`, `tsconfig.json`, `platform.d.ts`,
`package-lock.json`), the generated files (`src/main.ts`,
`src/os.ts`, `src/os.d.ts`, `src/announce.ts`, `src/announce.d.ts`,
`src/assets.ts`, `src/assets.d.ts`, `src/agents`, `src/mcp`,
`src/openapi`), `assets`, `node_modules`, `dist`, `types`, `.cern` and
`previous`. A program outside the toolbox is "command not found"; an
interpreter or a network tool named by absolute path is unreadable,
which is unrunnable; a command the sandbox blocks fails inside the
shell with the operating system's own words, which reach the coding assistant as
the tool's output and the screen as a failure line. The command line
itself runs as written.

WHERE THE TOOLBOX CARRIES ITS OWN SHELL, the toolbox and the policy are
the fence: when `cernanto-agent`'s answer names a `shell` (THE TOOLBOX above;
the coding assistant has no sandbox on such a system), the turn carries no
sandbox; the coding assistant's
`Bash` tool is allowed and narrated as the shell is above, running
over the toolbox's own `bash` (the coding assistant is told where it is through
`CLAUDE_CODE_GIT_BASH_PATH` in its environment, whose value is the
answer's `shell`, the very text `cernanto-agent` answered; there this agent's
`toolbox` folder is the root above the toolbox's `PATH`
value), with the same refusal of `run_in_background`; the
coding assistant's `PowerShell` tool is denied with `use the Bash tool: the
shell here is bash, and PowerShell has the network and the system
compiled in`; and a shell command whose words name a program or a
file outside the workspaces and the toolbox is refused with `the shell
reaches the workspace and the toolbox alone here: <the word>`, the
command narrated as refused. Such a word is a path spelled with a
drive, `C:\...` or `C:/...` or bash's `/c/...`, that is outside every
workspace and the toolbox's folder (its real path, compared without
regard to case or the separator's direction); a plain posix path
(`/dev/null`, `/tmp`, `/usr/bin`) is the toolbox root's own and
passes. The words are read for that one rule: the fence is the
toolbox, where a program outside it is "command not found", and the
rule keeps a drive path from reaching around it.

Execution beyond that shell is denied: a sub-agent (`Agent`, `Task`)
with "no sub-agents here: do it in this session, with the shell or
with Glob and Grep", and every other running, scheduling or messaging
tool by name. Web tools are on for sessions; an mcp server's tools
when the session's policy granted that server; `ToolSearch` (the
coding assistant's own way of loading a tool's definition) is allowed and
narrated with its query; `TodoWrite` is allowed and narrated as the
plan, its decision carrying the label `plan` and, as its detail, the
plan's lines as the narration prints them after the label, one per
item (`[-] write code`); asking the operator a question is denied
(nobody attends a compile: decide and record the assumption in a
comment); anything else is denied by name.

## The operator's session

`operatorTurn` runs the coding assistant as its operator runs it in
their own terminal, in the folder the call names. None of a compile's
fence stands in it: THE POLICY, THE SHELL, THE TOOLBOX and THE OPTIONS
THAT KEEP THEM OUT above are a one-shot's and a coding session's. A
turn is credentialed as THE CREDENTIAL says, timed and stopped with
its call as THE TURNS say of a session turn, and what it cost is said
as a session turn's is. The session id it answers is the one the
coding assistant's first message of the turn names.

AN OPERATOR'S TURN RUNS ONCE. It acts on the world, so this agent
tries nothing of it a second time: where a session turn would try a
transient failure again, an operator's turn ends there. One that ends
so after the coding assistant's first message of the turn arrived
answers `status` `failed`, the failure's words as its final text and
that message's session id, so a later turn continues the session; one
that ends before that message fails as a session turn does at its
last try.

THE OPTIONS OF AN OPERATOR'S TURN, by the SDK's own names: `cwd` the
folder; `settingSources` exactly `user`, `project` and `local`, so
the operator's own settings, instructions, skills, commands, hooks and
mcp servers and the folder's are loaded as in their terminal;
`permissionPrompts` `none`, so nobody is asked: a step that would
wait for a person is denied at once by the coding assistant itself,
which tells the model why, and the turn goes on; `permissionMode`
`auto` for the mode `auto` and for a call that names no mode, and
`bypassPermissions` with `allowDangerouslySkipPermissions` true for
the mode `bypass`; `includePartialMessages` true; `model` and `effort`
only when the call names them; `resume` the call's session id when it
names one; `systemPrompt` the preset `claude_code`, with the call's
instructions as its `append` when it names any; and `abortController`,
`stderr` and `env` as a session turn's. It carries no hook, no
`canUseTool`, no `sandbox`, no `strictMcpConfig`, no `tools` and no
`mcpServers` of this agent's.

THE ENVIRONMENT OF AN OPERATOR'S TURN is the basics of a child's
environment on this machine as cernanto/machine answers them, every
one as answered, with the variables of the mode in THE CREDENTIAL
above and nothing else. Its `PATH` is the folders the call names
under `programFolders`, in the given order, and then the basics' own
`PATH`, joined with the machine's own separator of a `PATH` (Node's
`path.delimiter`).

THE MODE A TURN RAN IN is the `permissionMode` of the coding
assistant's first message of the turn: `auto` reads `auto`,
`bypassPermissions` reads `bypass`, and any other word is answered as
it is.

THE NARRATION OF AN OPERATOR'S TURN is THE NARRATION above, read off
the same stream, with the differences below. Every line of it is also
added to the file the call names under `narrationFile`, when it names
one: the line as the console is told it, with a line end, added with
the file system's own synchronous append as the line is told. The
differences, the words exactly:

- the session's line ends with ` mode ` and the mode the turn runs in
  (`+0.3s session 2.1.327 model claude-sonnet-5-5 tools 25 mode
auto`);
- a tool the coding assistant uses is told when the message that asks
  it arrives, no policy answering it: the tool's name in lower case and
  what it was about (the shell's tool reads `bash` and the command), a
  path told from the folder when it lies inside it and whole
  otherwise; what a sub-agent does inside its own run (a message that
  names a parent tool use) is not told;
- a shell command of several lines is told a line at a time, at its
  ask and at its end alike, so that it reads as the one command it is:
  its first line under the label (`bash` at its ask, `ran` at its end)
  and every further line under that label with `+` after it (`bash+`,
  `ran+`), every line of it, a blank one as that label alone
  (`+5.7s bash cat > a.txt <<'EOF'`, `+5.7s bash+ one`, `+5.7s bash+`,
  `+5.7s bash+ EOF`);
- a shell command is told again when its result arrives, as one block
  printed whole and at once: `ran` and the command; then `out` and each
  line of what it printed, its standard output and then its standard
  error, every line, a blank one as `out` alone; and last `exit` and
  its code, 0 for a result that is no error, else the number the
  result's own text names after `Exit code`, and 1 when it names none,
  followed by ` after <seconds>s` when the command took two seconds or
  more from its ask to its result (`+25.1s exit 0 after 19.4s`). Where
  the result carries no standard output or error of its own, what the
  command printed is the result's text, and of that text two things
  are the tool's own and are not told: a first line that reads `Exit
code <n>`, which the `exit` line says, and the marks
  `<tool_use_error>` and `</tool_use_error>` around a text;
- a file the coding assistant wrote or changed with its own tools
  (Write, Edit, MultiEdit, NotebookEdit) is told when the tool's result
  arrives and is no error, as one block printed whole and at once:
  `wrote` for a file that was not there before and `changed`
  otherwise, and the path; then `diff` and each line of the change,
  each hunk of the result's `structuredPatch` as its header (`@@
-<oldStart>,<oldLines> +<newStart>,<newLines> @@`) and its lines as
  they are, and for a file that was not there before the header `@@
-0,0 +1,<its lines> @@` and each line of its content led by `+`; and
  last `lines +<added> -<removed>`, the told lines that begin with `+`
  and with `-` counted;
- a step the coding assistant refuses is told when its message of the
  refusal arrives (type `system`, subtype `permission_denied`), in one
  line: `refused`, the step's own line as it was told at the ask, the
  first line alone of a command of several, `: ` and the reason, the
  message's `decision_reason` when it has one and its `message` up to
  its first full stop otherwise, a reason of several lines joined by
  single spaces;
- the coding assistant's own words are told a line at a time, as each
  line is finished: `said` and the line, read off the partial messages
  (a `stream_event` that names no parent tool use, its event a
  `content_block_delta` whose delta is a `text_delta`), a line told
  when its end arrives and what is left of a block when the block
  stops (`content_block_stop`); a blank line is told as `said` alone;
  the text blocks of the whole message that follows are not told a
  second time, and a JSON object among the words is told as the words
  it is;
- a shell command is told at its end by its block alone: neither the
  line of a command that failed nor the line of one that took two
  seconds or more is told for it.

## Turns with supplied servers

For a self-contained turn with caller-supplied servers, use the
session's isolation with the turn folder as the only writable workspace.
Nothing in that folder is the compiler's, so the turn's file tools and
its shell write everywhere in it, and a Glob or Grep naming no path
searches it. Use Claude Code's strict server configuration. The web is
the supplied search server. The tool's own fetch cannot bind its
address check to the connection, so its native web tools stay off.

SUCH A TURN RUNS ONCE. Its tools act on the world, so where a session
turn would try a transient failure again, this one ends there and
answers `failed` with the failure's words. A dead login and a sandbox
that cannot start fail it terminal, as they fail a session turn. Each
supplied server is loaded whole (`alwaysLoad` true), and one whose
status in the coding assistant's announcement is anything but
`connected` ends the turn.
`StructuredOutput` is allowed when the call names an `answerSchema`, as
it is for a one-shot with a schema. A turn that is ended says through
`usage` what its messages had reported of its cost by then.

THE CODING ASSISTANT'S OWN FOLDER OF THE TURN IS THE TURN'S TO READ.
Claude Code shows the model a tool's answer inline up to a size of its
own, saves a larger one whole in a file and tells the model the file's
path. The file lies under the folder Claude Code keeps for the turn's
working directory, `<HOME>/.claude/projects/<name>`, `<HOME>` the
basics' and `<name>` the turn folder's real absolute path with every
character that is neither an ASCII letter nor a digit written as `-`.
A turn folder is no other turn's, so that folder holds this turn's
files alone, and the turn reads everything under it: the policy
allows a read there as it allows one inside the turn folder, and the
sandbox lists it in `allowRead` beside the turn folder, never in
`allowWrite`. THE FOLDER STANDS BEFORE THE RUN BEGINS: where it is not
there, this agent makes it, with the folders above it, before it
starts the run, so the path the sandbox is handed exists when the
sandbox is made, on every system alike; one that cannot be made is
left for Claude Code to make. WHEN THE TURN ENDS, however it ends,
this agent removes that one folder with what it holds, by its whole
path, only where `<name>` is not empty AND ONLY WHERE THE FOLDER WAS
NOT THERE WHEN THE TURN BEGAN, before this agent made it: a folder
that stood before the turn is somebody's own and is left as it is.
Nothing else under `projects` is touched, so no turn leaves a folder
behind in the operator's home. A name so made that is longer than 200
characters is one Claude Code writes another way, which this agent
does not guess: for such a turn nothing is made, nothing opened and
nothing removed.

Where a sandbox is available, the shell also has the plane's Node,
npm and npx, and the machine's Python 3, Git, curl, tar, unzip and
ordinary file utilities (`mkdir`, `cp`, `mv`, `rm`, `touch`, `chmod`
and `tee`). The toolbox holds programs of the system's own folders
alone, so Node, npm and npx come from the folder cernanto/machine
answers for the node, which follows the toolbox on the turn's `PATH`;
the sandbox opens that folder's parent for reading, since npm lies
there beside it. Only a web grant opens the npm registry, and npm's
cache and user configuration are the turn folder's own `.npm` and
`.npmrc` (`npm_config_cache`, `npm_config_userconfig`).
On macOS a Homebrew Node must start even with Homebrew's configuration
closed to the shell: its libraries lie under `/opt/homebrew`, so this
sandbox denies the `var` and the `etc` of `/opt/homebrew` and
`/usr/local` where a session's denies the two whole, and
`OPENSSL_CONF` is `/dev/null`. Git must start without access to any
personal or system configuration (`GIT_CONFIG_GLOBAL` `/dev/null`,
`GIT_CONFIG_NOSYSTEM` `1`). Keep the same protections on credentials,
home directories, the plane and other workspaces as for a session.
Claude Code allows reads by default. Include both `machine().root` and
`machine().plane` from `./os.js` in the sandbox's denied
reads, even on a plane outside the operator's home. For a workspace
inside those directories allow the turn folder and its tools alone.
On a machine without the sandbox the turn keeps a session's restricted
shell: the session's toolbox alone on its `PATH`, with no Node, no
interpreter and no network.

## What the coding assistant offers

`commands` and `models` ask the coding assistant itself with no turn
sent: a query opened with THE OPTIONS and THE ENVIRONMENT OF AN
OPERATOR'S TURN in the folder, in the mode `auto`, on an input that
sends nothing (an async iterable that waits until the answer is read),
asked `supportedCommands()` or `supportedModels()`, and closed at once
whatever the answer. `commands` answers each command's `name`,
`description` and `argumentHint` (left out when it is empty), in the
order given. `models` answers each model's `value`, its `displayName`
as `name`, its `description`, its `supportedEffortLevels` as `efforts`
(none when the model names none) and its `supportsAutoMode` as `auto`
(false when the model names none), in the order given, and no
`efforts` of its own. Either waits thirty seconds at most and fails
terminal past them, saying the coding assistant did not answer.

## Tests

Uses:

- npm:jimp
- npm:pdf-lib
- npm:@modelcontextprotocol/sdk

The coding assistant is provisioned on this plane and must run: name `model`
"opus" at `effort` "medium" on the live one-shot. The attachments the
tests carry are drawn by the tests themselves: a PNG of a few hundred
pixels showing the digits 42 in a large font on white, and a one-page
PDF with the lines `Invoice number: HK-77812` and `Total: 294.53
EUR`. A live one-shot carrying the picture, asked what number it
shows and held to a schema with one number field, answers 42; one
carrying the PDF, asked the invoice number, answers HK-77812. The
shell is proven live as well: a session opened in a scratch workspace
holding one small file, naming no model and no effort, asked to run
`ls` in the shell and to answer with what it printed, ends `completed`
with a final text that names the file, and answers a `model` and an
`effort`, neither empty (the tests read no setting of this agent's). An operator's turn
is proven live the same way: in a scratch folder holding one small
file, on `model` "sonnet" at `effort` "low" in the mode `bypass`, asked
to run `ls` in the shell and to answer with what it printed, it ends
`completed` with a final text that names the file and with `mode`
`bypass`. `models` is proven live in a scratch folder: it answers at
least one model, each with a `value` that is not empty; `commands`
answers a list there. In a separate scratch folder on Sonnet at low effort,
ask for the same tool on two local test servers that answer different
numbers. Require both numbers, the names from `ls` and the versions
of npm, npx and Git in the structured reply. Require a file holding 42
written by a Node script which reads a granted file and multiplies 6
by 7. Run without the web. Ending a turn in an unused folder answers
false.

A TURN ANSWERS AT ITS RESULT, proven live: a session opened in a
scratch workspace on Sonnet at low effort, under a `turnTimeoutMs` of
ten minutes, asked to call the shell once with the command `sleep
600` and a timeout of 3000 milliseconds for that call, and then to
answer the one word `done` whatever the call came to, ends `completed`
within ninety seconds of its start: Claude Code moves the command to
the background when the call's time is over, and the `sleep` it left
running does not hold the turn. THE SESSION OF THAT TURN IS RESUMED AS
ANY OTHER IS: resumed at once and asked to answer the one word
`again`, the same session ends `completed` and answers a `costUsd`
above zero and below the first turn's, since the run that was closed
at its result had saved what the session held and the total it had
reached. A RESUMED TURN COSTS WHAT IT
COST ALONE, proven live in another scratch workspace on Sonnet at low
effort: a session asked to answer the one word `one`, and resumed at
once, asked to answer the one word `two`, answers for each turn a
`costUsd` above zero, the second turn's below the first's (the first
writes the standing instructions into the model's cache and the
second reads them from it, where a running total would be above the
first's). A TURN WITH A SUPPLIED SERVER READS AN ANSWER LARGER THAN IT
IS SHOWN, proven live in a scratch folder on Sonnet at low effort
without the web: a local test server's one tool answers, as one JSON
text of more than a hundred thousand characters, a list of twenty
thousand numbers of six digits each, 947113 once, at the list's
thirteen-thousandth place, and every other below 900000, so that the
largest is a number no turn can guess and none reads off the list's
first or last lines; asked for the largest number the tool lists and
held to a schema with one number field, the turn ends `completed` and
its structured reply names 947113.

`shellSandbox` is
proven on a scratch workspace: the toolbox it answers is `cernanto-agent`'s
toolbox for this agent's own folder under its data folder (its real
path, holding a link named `ls`), listed in `allowRead` and absent
from `allowWrite`.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
