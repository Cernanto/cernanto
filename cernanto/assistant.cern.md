# Assistant

Type: interface

The coding tools: evaluating a single prompt, driving an interactive
coding session, and running as an operator runs them, by themselves in
a folder. The implementor that serves a consumer which names
none is the one the plane binds, `cernanto/assistant/default`: on a
laptop `cernanto dev` writes it after its login discovery, on a server
the operator does, and the compile binds by name the coding assistant its
request names when it names one. Every implementor resolves its own
credential inside its own call, by its own settings (its mode): on
the laptop the machine's own login used exactly where it lies, on a
server a key among the plane's secret settings. A coding assistant whose own
words say it has no usable login fails the turn terminal, quoting the
first line of what it said and naming exactly what heals it. A login
is the machine's own, made where the coding assistant runs.

`oneShot` evaluates one prompt and answers the reply with its
accounting. It takes the `prompt`; optionally: `web` (the reasoning
may consult the web; every other tool stays off), `responseJsonSchema`
(the reply must satisfy it and the parsed value arrives in
`structured` beside the text; a coding assistant with a native
structured-output mechanism is asked through it), `model` and
`effort` (names the coding assistant
understands; unnamed, the coding assistant's own account defaults serve), and
`maxTurns` (the turn budget for a web-enabled evaluation), and
`attachments`, pictures and documents the model sees beside the
prompt, each a `contentType` (image/png, image/jpeg, image/gif,
image/webp or application/pdf), its `bytes` and an optional `label`:
the coding assistant shows them to the model before the prompt's text, in the
given order, each introduced by its number and label, and refuses in
words a content type it cannot show. It answers
the reply `text`; `structured` when a schema was asked and honored;
`truncated`, true when the reply stopped before the model finished
(the text then a fragment); `usage` with `units` (total tokens) and
the coding assistant's reported `inputTokens` and `outputTokens`; `costUsd` when
the coding assistant prices the turn; and `model`, the model that served as the
coding assistant reports it, the served name where an alias was asked.

`openSession` opens an interactive coding session inside a workspace
directory on this machine and runs its first turn; `resumeSession`
continues a recorded session with one more turn. An open carries
`workspacePath`, `initialPrompt`, and optionally `doctrine` (text that
becomes part of the session's standing instructions for its whole
life), `model`, `effort`, `turnTimeoutMs` (how long one turn may run
before it is aborted), and `grantedMcpServers` (the mcp servers whose
tools the session's policy admits). A resume carries `sessionId`,
`workspacePath`, `input`, and the same options. A session that names
no model or effort runs on the coding assistant's own choice, fixed when
the session opens and kept for its resumes, so a setting changed while
a session lives never moves it.
Three more options serve a judge's session, carried by an open and a
resume alike: `readOnly` (true: a reading session, its
policy denying every write anywhere, its shell the read-only toolbox,
sub-agents off, the web off unless `web` asks for it; a verdict is
read off its final text), `web` (true: the session may consult the web,
exactly web search and fetch on, for a judgment whose answer lives in
a provider's documentation; every other rule of the read-only session
holds) and `maxToolCalls` (how many tool calls one turn may make
before it is aborted, a search or a fetch counted like any call; a
turn that outruns it fails terminal saying the judge's budget of tool
calls is spent). A turn answers the `sessionId`
(reusable for a resume), `status` (`completed`, or `failed` when the
coding assistant said so), `finalText` (the coding assistant's last words), usage and cost
as in a one-shot, `effort` (the reasoning effort the turn ran at, the
one named else the coding assistant's own) when the turn ran at one,
and `model`, `reasoningTokens` and `cli` (the
version of the coding assistant that served the turn) when the coding assistant
reports them. A turn that outruns `turnTimeoutMs` is aborted and
fails terminal saying the coding assistant did not finish its work in time.
Everything a session does is narrated on the console as it happens,
one line per thing, every line whole, each stamped with the seconds
since the turn began (`+12.2s`), so the compile's screen and the
trace read the coding assistant's work live.

`operatorTurn` runs one turn of an operator's session: the coding
assistant as its operator runs it in their own terminal, in a folder of
this machine, acting by itself. It takes the `folderPath` and the
`input`, and optionally `sessionId` (the session a previous turn
answered, continued with this turn; absent, a new session opens),
`instructions` (text that becomes part of the session's standing
instructions), `model` and `effort` (unnamed, the operator's own choice
for the coding assistant serves, by their own settings), `mode`
(`auto`: the coding assistant's own check reads each step before it
runs and lets it through or refuses it; `bypass`: nothing checks a
step; unnamed, `auto`), `programFolders` (folders whose programs the
session's shell finds before the machine's own, in the given order),
`narrationFile` (a file of this machine the turn's narration is added
to as well, a line each as it is told, for a caller that reads it
while the turn runs) and `turnTimeoutMs`. An operator's session loads the operator's own
settings, instructions, skills, commands and mcp servers and the
folder's, runs every tool of the coding assistant's own under the
machine's own programs, and asks nobody: a step that would wait for a
person is refused, in words the coding assistant is told, and the turn
goes on. A coding assistant that has no check of its own runs every
turn as `bypass`. It answers the `sessionId`, `status`, `finalText`,
usage and cost as a session turn does, `model` and `cli` when the
coding assistant reports them, and `mode`, the one the turn ran in:
`auto`, `bypass`, or the coding assistant's own word where it took
neither. An operator's turn is narrated as a session's is, with these
beside it: the first line ends with ` mode ` and the mode the turn
runs in; a shell command is told again when it ends, as `ran` and the
command, then `out` and each line of what it printed, then `exit` and
its code; a file the coding assistant wrote or changed is told as
`wrote` or `changed` and its path, then `diff` and each line of the
change where the coding assistant reports one, then `lines
+<added> -<removed>`; a step refused is told as `refused`, the step's
own words, `: ` and the reason; and the coding assistant's words are
told as `said` a line at a time, each line when it is finished where
the coding assistant tells a message in pieces, a blank line as `said`
alone.

`loopTurn` runs one turn of a loop agent: the coding assistant acting
by itself in a folder of this machine, inside a fence, with the tools
of the MCP servers the call hands it beside its own. It takes the
`folderPath`, the turn's folder, which is the session's workspace; the
`instructions`, the session's standing instructions; the `input`, the
turn's message; the `servers`, each a `name` and a `url`, an MCP server
reached over HTTP at that address on every request, whose tools the
turn calls with no question, and one of which may be marked `web`, the
one that stands for the web; and optionally `answerSchema` (the final
reply must satisfy it and arrives parsed in `structured`), `model` and
`effort` (unnamed, the coding assistant's own choice), `web` (true: the
turn reads the web), `turnTimeoutMs`, `toolTimeoutMs` (how long the
coding tool lets one call of a server's tool stay open, which the
coding assistant hands its tool wherever the tool's own limit can be
shorter) and `narrationFile` (as an operator's turn has it). It answers
`status`, `finalText`, `structured` when a schema was asked and
honored, usage and cost as a session turn does, `model`, `effort` and
`cli` when the coding assistant reports them, and `given`, what the
turn was given of its own: `shell`, one of `programs` (the shell with
the loop's programs), `read-only` (a compile session's shell) and
`none`; and `web`, one of `tools` (the coding assistant's own web
tools), `server` (the server marked `web`, handed on as it is) and
`none`.

WHAT A LOOP TURN IS, for every implementor:

1. The coding assistant's own loop in the folder, in a session that
   begins empty and leaves nothing in the coding tool's own files: no
   session to continue, as a one-shot leaves none.
2. ITS OWN TOOLS ARE A SESSION'S, WIDENED: its file tools, held to the
   folder, where it reads, searches and writes; and its shell, under
   the coding tool's sandbox, with the read-only programs of a compile
   session, the plane's own Node with `npm` and `npx`, and of
   `python3`, `git`, `curl`, `tar` and `unzip` the ones the machine
   has, its network closed. Sub-agents, schedules and messages are
   refused by name, and nothing of the person's own settings,
   instructions, skills or servers is read. The tools of the servers
   handed in are allowed with no question.
3. THE WEB, WHERE `web` IS ASKED: the coding assistant's own web search
   and fetch are on, the shell's network admits the npm registry and
   nothing else, and the server marked `web` is left out of what the
   coding tool is handed. Where the coding assistant has no web tools
   it can hold inside the fence, it hands that server on instead and
   answers `web` `server`. Where `web` is not asked the server marked
   `web` is handed on like any other and the turn has no web of its own.
4. THE FENCE IS FOUR THINGS HELD WHATEVER THE MODEL RUNS, by the coding
   tool's own sandbox: no reach to an address of the machine itself, a
   private one or one a cloud keeps for a machine's own facts, whatever
   name it was reached by, the handed servers' own addresses aside,
   which the coding tool itself reaches and no command does; no read of
   the plane's files, of another agent's folder or of the operator's
   home and keys; writes in the turn's folder alone; and the coding
   tool's own sign-in hidden from every command. WHERE ONE OF THE FOUR
   CANNOT BE HELD THE TURN IS GIVEN LESS, AND NEVER NO FENCE: on a
   machine with no sandbox the shell is a compile session's
   (`read-only`: its fixed programs, no interpreter, no network); a
   coding tool whose reads cannot be held to the folder has no shell
   (`none`); and a coding tool whose web fetch can reach the machine's
   own addresses has no web tools. A coding assistant that can hold
   none of it runs no loop turn and refuses in words.
5. A server that does not connect ends the turn before the model is
   asked, failed, in words that name it.
6. THE FINAL REPLY IS HELD TO `answerSchema` by the coding tool's own
   way of holding a one-shot's answer to a schema. A schema the tool's
   form cannot say is never handed to the tool in another shape: the
   reply is then asked as JSON text, the schema said in the turn's
   message, and read off the final text.
7. IT IS NARRATED AS A SESSION IS, a line for each thing, read off the
   coding tool's own stream and added to `narrationFile` as an
   operator's turn adds its lines: a tool of a server is told by the
   server's name and its own, its arguments and its answer left out.
8. IT RUNS LIVE AND CAN BE ENDED AT ANY MOMENT: by `loopEnd`, by its
   own time and with the call that owns it. What it cost is said
   through the os module's `usage` the moment the coding tool's result
   reports it, and a turn that is ended before its result says what it
   had cost by then, where the tool's stream tells it.

`loopEnd` ends the loop turn that runs in a folder, through the coding
tool's own handle, with everything that descends from it, and answers
`ended`, whether one ran there. It is asked in the process that runs
the turn. A turn that was ended so answers its `loopTurn` with the
status `failed` and the final text `the loop turn was ended`.

`commands` answers the commands the coding assistant offers an
operator in a folder, each with its `name`, its `description` and its
`argumentHint` when it has one, in the coding assistant's own order; a
coding assistant that lists none answers none. `models` answers what
an operator may choose for a turn in a folder: `models`, each with its
`value` (the word `model` takes), the `name` it shows, its
`description`, the `efforts` it takes and `auto` (true when it has the
check of the mode `auto`), in the coding assistant's own order; and
`efforts`, the efforts a turn takes where the coding assistant lists no
model.

Each implementor records `oneShot` as one `write` operation over the
prompt, attachments and settings. On replay the caller gets the
recorded outcome. If the answer was lost, the write is uncertain and
is never repeated. Jobs run it live. Session turns run live too.
The implementor may embed its coding tool or run it as a child.
A transient coding assistant failure is
retried inside the turn; a terminal one (a dead login, the coding assistant's
refusal) fails at once in the coding assistant's own words. Every session turn
ends with the call that owns it; deadlines and tool budgets are the
coding assistant's ordinary policies.

## Tests

The implementor's coding assistant is provisioned on this plane and must run:
prove `oneShot` live with one real turn, and with one more carrying
a picture the implementor's own Tests section says how the tests
draw, whose answer is what the picture shows. An error of any kind, a CLI
or endpoint that fails to launch included, is a test failure.
Sessions are proven by the plane's own compiles. A loop turn is proven
by each implementor's own Tests section.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
