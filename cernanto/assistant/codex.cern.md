# Assistant Codex

Type: module

Implements: cernanto/assistant
Uses: cernanto/config, cernanto/machine, npm:@openai/codex-sdk, npm:fs-extra, npm:@modelcontextprotocol/sdk

The Codex coding assistant: it runs the
coding assistant's own tool as a child of its own process to evaluate one
prompt and to drive a coding session inside codex's own sandbox, on
the machine's login or the plane's key, and narrates every session on
the console. An operator's turn runs the same tool as its operator
runs it, outside that sandbox (THE OPERATOR'S SESSION below). Every
session turn ends with the call that owns it, its
commands ended with it, and the coding assistant's deadlines and tool budgets
stay in force.

Record each `oneShot` as one billable write with
`operation('write', { prompt, attachments, settings }, async input => ...)`
from `./os.js`. Use the supplied input copy. Keep the whole evaluation,
including configuration, retries and usage, inside that callback. Return
the complete JSON reply, omitting absent fields. Do not nest operations
or wrap session, loop or operator turns.

## The credential

This coding assistant's own setting decides how it is credentialed: read
`mode` through cernanto/config fresh on every turn,
one-shot and session alike, `plan` or `api-key`; an unset value reads
as `plan`, and a value that is neither fails the turn terminal with
exactly `codex is not credentialed by "<the value>": cernanto config
cernanto/assistant/codex mode=plan, or mode=api-key`. A login is used exactly where
it lies. This agent's data folder is the literal `agents/assistant_codex`
under the working folder, spelled exactly; one-shots run in a scratch
directory under it.

In `plan` mode, the laptop's mode, the machine's own login serves exactly
where it lies: the codex home the CLI runs with (`CODEX_HOME`) is
`.codex` under the operator's home directory, the `HOME` of THE
MACHINE'S BASICS below. Basics without it are a dead login, failing
terminal with the words that heal it.

In `api-key` mode the key is the secret setting `api-key`,
read through cernanto/config fresh on every turn and
trimmed (an unset value is absence; a value that is not a plain key, a
JSON login file for one, is ignored). The key is the coding assistant's api key for the turn, handed to the
coding assistant alone; the configuration's `base-url`, when set, is
the endpoint the key is used at (an Azure OpenAI deployment). The
codex home is then the private `codex-home` under this agent's data
folder, which holds the CLI's session records. With no key the turn
fails terminal with exactly `no api key for codex: on a laptop, cernanto dev uses this machine's
ChatGPT login; on a server, cernanto config
cernanto/assistant/codex api-key=<api key>`.

Its own words for a dead login: "not logged in", "run codex login", a
401, "unauthorized", "refresh token was already used", a revoked or
expired token; what heals it: `cernanto dev` (it runs this machine's
ChatGPT sign-in when none is there).

## The machine's basics

The machine's basics reach this agent through cernanto/machine alone
(THE MACHINE below), asked fresh on every turn: the basics of a child's
environment on this machine, whose `HOME` is the home the machine's own
login lives in. A turn whose basics name no `HOME` fails terminal with
exactly `the machine names no HOME for the coding assistant`.

## The machine

The machine under this agent is reached two ways, each asked fresh on
every turn. cernanto/machine answers the basics of a child's
environment on it and the folder of the node the plane runs on; a
failure of it fails the turn in its words, terminal, and one of its
own kind `retryable` (its command was stopped with the call) fails the
turn retryable in the same words. `cernanto-agent` answers
THE TOOLBOX below: `cernanto-agent` is the program
`<release>/runtime/process/dist/agent/bin.js`, `<release>` the folder
`cernanto-agent`'s mark names (`machine.release.folder` of the file
`materialized.json` in this copy's working folder, read with the file
system's own read), run with the node of that release, its own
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
turn stopped with its call does. A command still running at its
sixty seconds is ended there, and the turn fails terminal saying the
toolbox did not answer within sixty seconds. `path` is the `PATH` value this
agent hands on; `programs` are the programs of the list the toolbox
holds; and `shell` is the toolbox's own shell program, present where
the toolbox is a root of its own and holds one, and absent where the
machine's own programs are linked. THE PROGRAMS: `bash`, `sh`,
`ls`, `find`, `tree`, `pwd`, `basename`, `dirname`, `realpath`,
`readlink`, `cat`, `head`, `tail`, `tac`, `sed`, `nl`, `wc`, `stat`,
`grep`, `egrep`, `fgrep`, `rg`, `sort`, `uniq`, `cut`, `tr`, `awk`,
`paste`, `comm`, `diff`, `cmp`, `jq`, `echo`, `printf`, `env`, `true`,
`false`, `test`, `[`, `expr`, `date`, `sleep`, `xargs`, `file`,
`strings`, `od`, `hexdump`, `md5`, `shasum`, `openssl`: the read-only
programs a coding assistant's shell needs, every one of which reads, formats or
shells.

## The coding assistant's environment

The coding assistant's CLI subprocess sees exactly the environment this agent
composes: first the basics of a child's environment on this machine as
cernanto/machine answers them (THE MACHINE above), every one of them as
answered, then, over them, `CODEX_HOME` pointing at the home the mode
names in THE CREDENTIAL above, and `PATH` the toolbox (THE TOOLBOX
above). In `api-key` mode the private home holds
the CLI's session records alone; in `plan` mode the operator's own
codex home is the CLI's, as for any session of theirs. The SDK runs
its own bundled CLI, found by itself; codex announces no tool version,
and a turn answers without `cli`.

## The turns

A turn runs in the session's workspace as its working directory (a
workspace that is no git repository opens as any folder), on the
model and effort the call names, codex running unattended with every
approval settled in advance. A one-shot naming no model runs on
`gpt-6.2-sol` at `medium` effort; a session naming no model or effort
runs on this agent's settings `model` and `effort`, read through
cernanto/config when it opens, else on `gpt-6.2-sol` at `medium`:
the coding default of every compile on this coding assistant, which
names no model of its own. THE SESSION'S RECORD, the file
`sessions/<the session id>.json` under this agent's data folder, written
after the turn that opened the session, keeps the model and the effort
it opened on, so a resume that names none runs on them and a setting
changed while the session lives never moves it; a resume whose record
is gone runs on the settings as they are then. Every session turn
answers `model`, the model it ran on, since codex reports no served
model and the one a turn runs on is always named to it, and `effort`,
the effort it ran at. A transient coding assistant failure is
retried up to three times inside the turn; a codex api refusal (a 4xx
other than 401, 408 and 429) is terminal, naming the status and the
api's words. The session id a turn answers is the thread codex
started, and a turn codex reports as failed answers `failed` with
codex's own message.

A turn's time is judged by the clock. A turn that ran past
`turnTimeoutMs` is stopped and fails terminal saying the coding assistant did
not finish its work in time; a timer that wakes before that time is
the end of the call that owns the turn, since the plane wakes a
stopped call's timers, and such a turn fails retryable saying the
turn was stopped with its call.

WHAT A TURN COST is said through the os module's `usage` the moment
codex reports the turn's completion, a turn retried inside its run
said at each completion: its input tokens and its output tokens with
the reasoning tokens among them; codex names no price, so the report
carries no cost.

A schema asked of a one-shot reaches codex in its strict form: every
object in it closed and every property required (an optional one
becomes nullable), all the way down. Codex one-shots run read-only in
a scratch directory under this agent's data folder, and `truncated` is
false on every answer (codex reports no truncation). A one-shot that
carries attachments shows each picture to the model as a file of the
one-shot's own folder under the scratch directory, named by its number
with its content type's extension, beside the prompt, and removes the
folder after the turn; a document (`application/pdf`) is refused in
words before any turn. A one-shot without attachments carries the
prompt as text.

The doctrine of a session rides the input of the thread's FIRST turn,
ahead of the prompt; a resumed thread holds it in its history already,
so a resume carries the input alone.

## The sandbox

A session runs in codex's workspace-write sandbox: the session's
workspace and the real workspace behind its `src` link are its
writable roots, the sandbox's network is off, and web search is on as
the model's own tool. The coding assistant's shell sees exactly the environment
this agent composes for it: the machine's basics of a child's
environment, and over them `PATH` the toolbox, `HOME` the private
codex home and `TMPDIR` `/tmp`; a program named by absolute path runs
inside the sandbox, with the network off and its writes confined to
the writable roots, and the programs the shell finds by name are the
toolbox's. On a one-shot the web is on exactly when `web` was asked;
for a session it is always on; the sandbox's network stays off in
both. Where the toolbox carries its own shell (`cernanto-agent`'s answer
names a `shell`, THE TOOLBOX above), the session runs
in codex's own unelevated Windows sandbox, in the form a default
install has, and the shell's `PATH` is the toolbox there as
everywhere.

A READ-ONLY session (`readOnly: true`, a judge's) runs in codex's
read-only sandbox, with no writable root and with web search off
unless `web` was asked, when web search stays on as in any session:
the session reads, and reaches the web when asked. `maxToolCalls`
counts the turn's tool items, the command executions, file changes,
mcp tool calls and web searches as they start, over the whole turn
with its retries of a transient failure, and the item past the cap
aborts the turn, failing terminal with `the judge's budget of <n>
tool calls is spent`. Codex confines each writable root as a whole,
so the previous compile's folder `previous/` under a coding session's workspace
is guarded there by the doctrine's words.

## The narration

Everything a session does is narrated on the console as it happens,
one line per thing, each line stamped with the seconds since the turn
began (`+12.2s`), read off codex's own stream of the turn; the words,
exactly:

- a tool the coding assistant uses: the tool's name in lower case and what it
  was about: the path relative to the workspace (a path under the
  real workspace behind the session's `src` link reads as `src/...`
  too, the same name as its twin), the pattern, the url or query, or
  the command;
- the coding assistant's reasoning: `thought` and the text of each reasoning
  item;
- the coding assistant's own words between actions and at the end: `said` and
  the text of each message of the coding assistant, every one, the last among
  them; an item whose whole text, trimmed of whitespace and code
  fences, is one JSON object (a judge's verdict) reads as its entries
  instead, one `said` line per entry, `<name>: <value>`: a string's
  further lines each as a `said` line of their own, a list of strings
  its items joined by `, `, any other value as JSON on one line;
- the coding assistant's plan, each time the coding assistant writes it: one `plan` line
  per item, `[ ]` pending, `[x]` done, from the plan's items and
  their completion;
- a shell command that failed (exit code 2 or more, or killed):
  `bash <command> exit <code>` followed by the last twenty lines of
  its output, each as its own line, from the command's exit code,
  status and output; a command that ended with exit code 1 prints its
  own line alone;
- a tool that took two seconds or more: its line again and ` took
<seconds>s`, measured from the ask to the item's completion;
- once per turn, last: `turn done <input> in, <output> out,
<reasoning> reasoning tokens` from the turn's completion, its input,
  output and reasoning token counts.

A text that spans several lines is printed as one line per line, each
carrying the same stamp and label, blank lines dropped, every line
whole.

## The operator's session

`operatorTurn` runs codex as its operator runs it in their own
terminal, in the folder the call names. None of a compile's fence
stands in it: THE SANDBOX and THE TOOLBOX above are a one-shot's and a
coding session's. A turn is credentialed as THE CREDENTIAL says, timed
and stopped with its call as THE TURNS say of a session turn, and what
it cost is said as a session turn's is. The session id it answers is
the thread codex started or continued.

AN OPERATOR'S TURN RUNS ONCE. It acts on the world, so this agent
tries nothing of it a second time: where a session turn would try a
transient failure again, an operator's turn ends there. One that ends
so after codex started or continued the thread answers `status`
`failed`, the failure's words as its final text and the thread's id,
so a later turn continues the session; one that ends before that fails
as a session turn does at its last try.

THE THREAD OF AN OPERATOR'S TURN, by the SDK's own names:
`workingDirectory` the folder; `skipGitRepoCheck` true; `sandboxMode`
`danger-full-access` and `approvalPolicy` `never`, so codex runs with
its operator's whole reach and asks nobody; `networkAccessEnabled`
true; `model` and `modelReasoningEffort` only when the call names
them, so a turn that names none runs on the operator's own choice; and
a call that names a session id resumes that thread with the same
options. The call's instructions ride the input of the thread's first
turn, ahead of the input, as a doctrine does. Codex has no check of
its own for a step, so a turn runs as `bypass` whatever mode the call
names, and `mode` answers `bypass`.

THE ENVIRONMENT OF AN OPERATOR'S TURN is the basics of a child's
environment on this machine as cernanto/machine answers them, every
one as answered, and over them `CODEX_HOME` as THE CREDENTIAL names it
for the mode. Its `PATH` is the folders the call names under
`programFolders`, in the given order, and then the basics' own `PATH`,
joined with the machine's own separator of a `PATH` (Node's
`path.delimiter`).

THE NARRATION OF AN OPERATOR'S TURN is THE NARRATION above, with the
differences below. Every line of it is also added to the file the call
names under `narrationFile`, when it names one: the line as the
console is told it, with a line end, added with the file system's own
synchronous append as the line is told. The differences, the words
exactly:

- once per turn, first: `session mode bypass`;
- a shell command of several lines is told a line at a time, at its
  start and at its end alike, so that it reads as the one command it
  is: its first line under the label (`bash` at its start, `ran` at its
  end) and every further line under that label with `+` after it
  (`bash+`, `ran+`), every line of it, a blank one as that label alone
  (`+5.7s bash cat > a.txt <<'EOF'`, `+5.7s bash+ one`, `+5.7s bash+`,
  `+5.7s bash+ EOF`);
- a shell command is told when it starts, as above, and again when it
  ends, as one block printed whole and at once: `ran` and the command;
  then `out` and each line of its output (`aggregated_output`), every
  line, a blank one as `out` alone; and last `exit` and its exit code,
  1 when a failed command names none, followed by ` after <seconds>s`
  when the command took two seconds or more from its start to its end
  (`+25.1s exit 0 after 19.4s`). A command is told without the shell
  codex runs it in: of a command that reads as a shell's path, `-lc`
  and one quoted word, the word alone, its quotes taken off;
- a file change is told when its item completes with the status
  `completed`, each file of it one line: `wrote` for the kind `add`,
  `changed` for `update` and `removed` for `delete`, and the path, told
  from the folder when it lies inside it and whole otherwise; codex
  reports no lines of a change, so no `diff` and no `lines` follow;
- the coding assistant's own words are told when each message is
  whole, a line each as `said`, a blank line as `said` alone, and a
  JSON object among the words is told as the words it is;
- a shell command is told at its end by its block alone: neither the
  line of a command that failed nor the line of one that took two
  seconds or more is told for it.

## Turns with supplied servers

For a self-contained turn with supplied servers both the machine's
login and API keys work. This one turn needs the installed `codex`
on the machine's PATH directly. The SDK cannot pass the isolation
flags and merges the operator's servers. Run `codex exec --json
--ephemeral --ignore-user-config --ignore-rules --no-subagents
--skip-git-repo-check --sandbox read-only` with approval policy
`never`, without user skills, project instructions, apps, plugins,
hooks, native web or image tools. The feature switches for the viewer,
browser and newer subagents are `features.view_image`,
`features.browser_use` and `features.multi_agent_v2`. Set
`web_search` to `disabled`. Omit the obsolete `tools.view_image`
and `tools.web_search` keys, which the CLI rejects. Codex cannot confine shell reads to the workspace,
so disable the shell. Check names for duplicates before constructing
Codex's settings or reading credentials. Require only the supplied
MCP servers and approve their tools without a prompt. Use the supplied
search server for web access. A missing flag is a terminal failure.

## What the coding assistant offers

Codex lists no command and no model through its SDK: `commands`
answers none, and `models` answers no model and the `efforts` `low`,
`medium` and `high`.

## Tests

Uses: npm:jimp

Every live turn of the tests names `model` `gpt-6.2-sol` at `effort`
`medium`. The picture the tests carry is drawn by the tests
themselves: a PNG of a few hundred pixels showing the digits 42 in a
large font on white. A live one-shot carrying it, asked what number
it shows and held to a schema with one number field, answers 42. An
operator's turn is proven live: in a scratch folder holding one small
file, asked to run `ls` in the shell and to answer with what it
printed, it ends `completed` with a final text that names the file and
with `mode` `bypass`. `commands` answers none there, and `models` no
model and three efforts.

With two supplied servers named `twin`, expect an exception naming
`twin` and saying it was given twice. With only
`orders` at `http://127.0.0.1:1/orders`, expect a returned result
whose status is `failed` and final text names `orders`. Neither
case needs a credential or model. Ending an absent turn answers false.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
