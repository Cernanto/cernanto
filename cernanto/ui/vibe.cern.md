# cernanto/ui/vibe

Type: job

Uses:

- cernanto/assistant
- cernanto/compile/grammar
- cernanto/config
- cernanto/controller
- cernanto/git/changes
- cernanto/git/plane
- cernanto/machine
- cernanto/naming
- npm:fs-extra
- file:vibe/

The coding assistant behind the web UI: a person writes what they want
of the plane's agents, and the plane's coding assistant does it by
itself, in a workspace of the namespace made for each conversation,
with the `cernanto` command at hand.

One conversation continues its session while the same coding assistant
serves it in the same folder. A message of the person is three
calls of one turn: `assistantFill` makes the conversation's folder
ready, every agent of the namespace as it runs with the person's
drafts in their places; `assistantAsk` runs the turn there; and
`assistantChanges` answers what the turn left, against the folder as
the fill left it. `assistantStop` stops a turn. `assistantRun` is the
call of this agent's own in which a turn runs the coding assistant,
and a turn alone calls it. `assistantCommands` and `assistantModels`
answer what the coding assistant offers.

THE DRAFTS AND WHAT A TURN LEFT ARE SECRET: the `drafts` of
`assistantFill` and the answer of `assistantChanges` carry the os
module's `Secret` mark, so no trace carries a draft's text or a file's
bytes. NO DEBUG LINE OF THIS AGENT CARRIES THE TEXT OF A SOURCE OR THE
BYTES OF A FILE, a draft's, a result's or the workspace's: where a
debug line tells a fill, a laying, a result or an answer, it tells
counts, ids, paths, hashes and outcomes alone.

## The folders

This agent's data folder is the folder `vibe` under the plane's root,
so it outlives a version of this agent: the plane's root is the `root`
entry of the `machine` object of `cernanto-agent`'s mark, the file
`materialized.json` in this copy's working folder, read with the file
system's own read (`machine.root`), and the working folder itself when
the mark cannot be read or names none. THE CONVERSATION'S FOLDER is
`conversations/<the conversation's id>` under it. It holds `turns`,
the marks of the turns; `files`; `narration`; `session`, a JSON file
holding `{assistant, sessionId}`, the full id of the coding assistant
and the session id that assistant returned; THE WORKSPACE, `workspace`;
THE RECORD, `record.json`; THE LOCK, `lock`; `results`, each turn's
result in a folder named by the turn's id; and `filling`, each fill's
own folder, named by the fill's id.

AN ID of a conversation or of a turn is made of letters, digits, `-`
and `_` alone, one to sixty-four of them; any other is refused with
exactly `an id is made of letters, digits, - and _ alone, one to
sixty-four of them`. A turn's NUMBER is its place in its
conversation, a whole number from 1.

THE NAMESPACE of a call is the namespace it names, and `default` when
it names none. One that is no namespace's name is refused first, and
then one that the plane does not list, asked of the plane at every
call, with exactly `no namespace "<the namespace>" on this plane:
cernanto namespace create <the namespace>`. Both refusals come before
anything of the call is written, a conversation's folder among it. A
CONVERSATION IS OF ONE NAMESPACE: its record names the namespace of
its first fill, and a call of the conversation that names another is
refused with exactly `the conversation <the conversation's id> is of
the namespace <the record's namespace>`.

THE FOLDER A TURN WORKS IN is decided by the turn's fill and kept in
the record. For the namespace `default` it is the folder that the
configuration names under `folder`, an absolute path read through
cernanto/config fresh at every fill, and a setting that names a folder
which is not there fails the call with exactly `the folder "<the
value>" is not there: cernanto config cernanto/ui/vibe folder=<a
folder of this machine>`. With no setting, and for any other
namespace, it is THE WORKSPACE. A turn, its run and its stop go by the
folder that the record names, whatever the setting says by then.

THE FOLDER OF THE COMMANDS AND THE MODELS is the folder that the
configuration names under `folder`, refused as above where it is not
there, and with no setting the folder `workspace/default` under this
agent's data folder, made when it is missing. Where this agent makes
that folder, it first runs THE CLI there with the one argument
`skill`, and tells each line it printed on the console as it is.

## The cli

THE CLI is the `cernanto` command of this plane, and it is found
fresh at every call. Where the release holds one it is the release's
own: the file `cli/dist/main.js` under `<release>`, the folder
`cernanto-agent`'s mark names (`machine.release.folder` of the file
`materialized.json` in this copy's working folder, read with the file
system's own read). This agent then runs it with the node of that
release, the file as the first argument: the release's own
`<release>/bin/node` when that file exists, otherwise the program
`node` in the folder cernanto/machine answers for the node the plane
runs on, and the program `node` found by its name when it answers no
folder; the program is named `node` on every system. The folder `bin`
under this agent's data folder holds one link named `cernanto` to the
cli's file, made through cernanto/machine when it is missing or leads
elsewhere. THE PROGRAM FOLDERS of a turn are
then that `bin` folder and the folder of the node the plane runs on as
cernanto/machine answers it, in that order, the second left out when
it answers none. Where the release holds no such file, THE CLI is the
`cernanto` command on the `PATH` of the machine's basics. When the
basics name a command interpreter in `ComSpec`, this agent runs the
command through it. THE PROGRAM FOLDERS are then none. When the
machine has no `cernanto` command, the call fails with exactly `the
cernanto command is not on this plane's PATH: npm install -g cernanto,
and start the plane from a shell that has it`.

A run of THE CLI by this agent is started with the child process
module directly, hidden, in the folder it runs for, under the basics
of a child's environment as cernanto/machine answers them, and given
sixty seconds. One that exits otherwise than 0 fails the call with the
last line it printed that is not empty; one that a signal ended before
its sixty seconds were over was stopped with the call that owns the
turn, and the call fails retryable saying the turn was stopped with
its call.

THE SKILL is laid by THE CLI itself, AT EVERY TURN, before the coding
assistant runs: this agent runs THE CLI with the one argument `skill`,
which lays the author's skill for the coding assistants in the folder
the turn works in or leaves a current one as it is. At the first turn
of a session, one with no matching saved session, it tells each
line that THE CLI printed on the console as it is; at a later turn it
tells nothing of it.

THE PLANE'S NAME is asked of THE CLI at every turn, with the one
argument `context`: it prints the planes this machine knows, a line
each, an optional `*`, the name, a tab and the address. When a line
names `local`, every command of the turn carries `--context local`;
otherwise a command goes bare.

## The record and its lock

THE RECORD holds, as JSON: `namespace`; `folder`, the absolute path
the turn works in, and `own`, true where it is the folder the
configuration names; `turn`, the id of the turn that holds the folder,
and `number`, its number; `fill`, the id that its fill drew; `state`,
one of `filling`, `ready`, `running`, `ended` and `left`; `call`, the
id of the turn's own call, and `run`, the id of the call in which the
coding assistant runs, each once it is known; `stop`, true where a
stop was asked of the turn; `answer`, what the turn's fill answered;
`start`, below; `result`, true where the turn ended with a result;
and `ended`, every turn of the conversation that ended or was left,
each `turn` and `number`, in order.

THE LOCK is the file `lock` in the conversation's folder, made so that
the making fails where it is there, holding the moment until which it
holds, a minute after it was made, by the wall clock. EVERY MOVE OF
THE RECORD is made under it: the lock is made, the record read, held
to what the move expects, written where that holds, and the lock
removed, whatever happened between. A lock found past its moment was
left by a process that stopped inside a move: it is removed and made
again. A MOVER THAT FINDS THE LOCK HELD WAITS FOR AN EVENT, AND NEVER
LOOKS AGAIN ON A CLOCK: it begins a watch of the conversation's folder
with Node's own `fs.watch`, tries the making once more, and then waits
for the watch to tell a change of the folder, or for one timer set to
the moment the lock holds, whichever comes first, and tries again;
the watch and the timer end with the wait. What takes time, a fill's laying and a result's making, is done
before the move, in a folder of its own, and the move puts it in its
place.

THE MOVES, each with what it expects and what it sets; a move whose
expectation does not hold writes nothing:

- TAKE, by a fill: as the fill says; it sets `filling`, for the fill's
  turn and number and the id the fill drew, with the namespace, the
  folder and `own`, and `stop` false.
- PUBLISH, by the fill, last: its own turn and fill id, `filling`; it
  sets `ready`, with the start and the fill's answer.
- BEGIN, by `assistantAsk`, first: its own turn, `ready`; it sets
  `running`, with its own call's id and the coding assistant's id
  for this turn in `assistant`. Where a stop was asked or the lookup
  of the coding assistant failed, it sets `ended` and `unbegun` true,
  and adds the turn to `ended`, with no result. The first asking of
  the changes makes it.
- RUN, by `assistantRun`, first: the turn it names, `running` under
  the call that called it, and no stop asked; it sets `run`, its own
  call's id.
- STOP, by `assistantStop`: the turn it names, `filling`, `ready` or
  `running`; it sets `stop`.
- END, by `assistantAsk`, last: its own turn, `running`, under its own
  call; it sets `ended`, and `result` where it made one, and adds the
  turn to `ended`. Where the record is no longer this, the result the
  turn made is removed.
- LEAVE, by `assistantStop` asked to leave: the turn it names,
  `running`; it sets `stop`, `left` and `result`, and adds the turn to
  `ended`.

## A fill

`assistantFill` makes the conversation's folder ready for a turn. It
takes `conversation`; `turn`, the turn's id; `number`, the turn's
number; `after`, the number of the last turn whose result the browser
took, absent at a first; `drafts`; `left`, optional, the drafts that
the browser keeps out of the folder, each `agentId` and `why`, its
words: nothing of them is written, the note names each with its words,
and each is `unresolved` with them in what the fill answers and in the
turn's result; and `namespace`, optional and last. A draft is
`agentId`; `base`, the digest of the package it was made over, absent
for an agent never deployed; `text`, its source; and `lines`, each
line of the source that names a file or a folder: its `place`, the
path from the workspace's root, `folder`, true where the line names a
folder, and `files`, each `path` and its `sha256`,
with `bytes`, its bytes in base64, where the browser sends them, or
`from`, the `conversation` and the `turn` whose result holds it, and
with neither where it is a file of the package the draft was made
over. The bytes of one fill are at most 64 MiB, and a fill that
carries more is refused with exactly `the drafts carry more than 64
MiB`.

A FILE'S `path`, IN WHAT A FILL TAKES AND IN WHAT A RESULT TELLS, IS
ITS PATH FROM ITS LINE'S PLACE: empty for the file that a line names
itself, and the path under the folder for a file of a folder that a
line names. Its path from the workspace's root is the place, a slash
and the `path`, or the place alone where the `path` is empty; this
agent turns the one into the other at its two edges, and works on
paths from the root between them.

A FILL GOES IN THIS ORDER, and takes the record at its fourth step
alone:

1. THE NAMESPACE AND THE FOLDER, as above. A conversation whose folder
   holds a `session` and no record began before it had a workspace:
   its `session` is removed.
2. THE TURNS NOT TAKEN: where the record's `ended` holds a turn whose
   number is above `after`, the fill answers `held`, and takes nothing.
3. THE FILES OF RESULTS: every file that a draft names by `from` is
   looked for in the folder `results/<that turn>` of that
   conversation, by its `sha256`, the conversation being of the same
   namespace. Where any is not there, the fill answers `missing`, each
   `namespace`, `agentId`, `path` and `sha256`, and takes nothing.
4. THE TAKE, under the lock, asked in this order. Where the record is
   this turn's `ready`, the fill answers the record's `answer` and
   does nothing again. WHERE THE RECORD NAMES ANOTHER TURN AND THE
   FILL'S NUMBER IS NOT ABOVE THE RECORD'S, the fill answers `stale`
   and takes nothing, whatever the record's state: it is a request
   that came late. Otherwise the fill takes the record where there is
   none; where it is `filling` or `ready` for a turn of a lower
   number; and where it is `ended`, and `after` is not below its
   number: the browser took that turn's result, and may have counted
   turns of its own after it that never reached this agent. Any other
   record answers `held`. A take removes what earlier fills left
   under `filling`, and
   where the record named another folder than this fill's, the
   conversation's `session` is removed.
5. Where the folder is the person's own, the fill lays and writes
   nothing there: it publishes at once, with no start, and answers
   `own`. Otherwise the fill works in its own folder,
   `filling/<the fill's id>`, which nothing else writes, as the
   sections below say, and publishes last.

WHAT RUNS IS WHAT THE PLANE'S ENTRIES NAME. The namespace is listed
once, and every agent that runs is laid from that one listing, six at
a time, each into an empty folder of its own under the fill's folder,
as a commit lays an agent that is new there, from the entry that the
listing answered: its source, its package carrying the proof that its
entry carries, and the files its source names; a package of the
registry as its file is. Each laid folder is then read by the tree's
facts:

- WHAT NO TREE CAN HOLD leaves the agent out, named, and it is not
  laid again: a file called `cernanto.json`; a file over 64 MiB; a
  place under a folder named `node_modules` or under a name that
  begins with a dot, the agent's own package in its folder `.cern`
  aside.
- THE LAID AGENT IS HELD TO THE LISTING: its content digest, its pins
  and its claims, whether it carries a proof, and for a package of the
  registry its digest, each as its entry names it. One that does not
  hold is listed again and laid once more from its new entry; one that
  still does not hold, and one whose laying is refused, is left out
  with the words.

EVERYTHING THE WORKSPACE WILL HOLD IS JUDGED AS ONE SET OF PLACES
before a file of it is written, by these rules:

- a place holds one file, and two that claim one place with other
  bytes cannot both go;
- A LINE THAT NAMES A FOLDER CLAIMS THE WHOLE FOLDER, an agent's line
  as a draft's, read from the source's lines: the folder holds that
  line's files and nothing more, and no other claim, a source least of
  all, lies in it;
- a place cannot be a file for one claim and a folder, or a place
  under one, for another;
- a source whose place is a place that another source grants, or lies
  under one, cannot go, since the compiler reads it as that source's
  data;
- a file called `cernanto.json`, a file over 64 MiB, and a place under
  a folder `node_modules` or under a name that begins with a dot, an
  agent's own package in its folder `.cern` aside, cannot go; nor can
  a file at the root called `WORKSPACE.md`, the fill's note.

They are asked in this order, and what falls foul of what is in
already is the one that does not go:

1. THE AGENTS THAT RUN, by their ids, each with its source's place and
   every file that its laid folder holds for its lines. An agent that
   cannot go is left out whole, and named.
2. THE DRAFTS, by their ids, each in the place of its agent: its
   source at `<its agentId>.cern.md`, and every file of every line at
   the place the draft names. A DRAFT TAKES ITS AGENT'S PLACE WHOLE: it
   is judged against the claims of every other agent and draft, its
   own agent's source and the claims of its own agent's lines taken
   out first, its agent's package staying; and where it goes, nothing
   of its agent but that package is written. A place that another
   agent holds is that agent's, and a draft that names it with other
   bytes cannot go. A draft that cannot go is `unresolved`, with the
   words of the rule it falls foul of, and its agent stays in whole,
   as it runs.
3. WHAT IS CARRIED OVER, from the conversation's workspace as it lies,
   or from `workspace.old` where there is no `workspace` and there is
   that: every file that is no source, lies in no folder `.cern`, is
   called neither `cernanto.json` nor, at the root, `WORKSPACE.md`,
   and is no path that the record's start names or that a result of
   the conversation tells. A NAME THAT BEGINS WITH A DOT DOES NOT KEEP
   SUCH A FILE OUT: the coding tools keep their own files there, and
   the author's skill lies there. Any other rule above that it falls
   foul of does, and the file is then not carried over.

A DRAFT IS `behind` where its `base` is not the digest that its
agent's entry names, where it names no `base` while its agent runs,
and where a file it names with neither `bytes` nor `from` is not in
its agent's laid folder by its `sha256`. A draft that is behind is not
written, and its agent stays in as it runs. A draft of an agent that
the listing does not hold is a new agent.

THE WORKSPACE is written in the fill's folder, as `workspace`: every
agent that goes, from its laid folder; every draft that goes, its
source and every file of its lines, from its bytes, from its agent's
laid folder by `sha256`, or from the result that `from` names; what is
carried over; and THE NOTE, `WORKSPACE.md` at the root, in plain
words: the drafts that lie in the folder, by their ids; the drafts
that do not, and the agents that do not, each with its words.

THE WORKSPACE IS READ BACK by the tree's facts. Every agent and every
draft in it must read under its id, with its source's hash, and with
exactly its own files by their paths and their hashes: an agent that
runs, the files of its laid folder; a draft, the files that were sent
for it; an agent of the registry, its package alone. One that does not
is taken out, an agent left out and a draft `unresolved`, with the
words, and the workspace is written again without it and read again,
until every one reads as itself.

THE PUBLISH, under the lock, only while the record is still this
fill's, `filling`: the conversation's `workspace` is moved to
`workspace.old`, the fill's `workspace` is moved in its place, and the
record is set `ready` with THE START: the sha256 of every source and
of every file that a source names in the workspace, by its path; each
agent that runs, with the digest, the proof and the mark that its
entry named, the files its package carries by their paths in the
package with their sha256, and where its source's files lie, by the
tree's facts; and each draft sent, with its `agentId`, its `base`, the
sha256 of its text and of each file of each line, and how the fill
left it, `written`, `behind` or `unresolved`. Then `workspace.old` and
the fill's folder are removed. A fill whose record is no longer its
own removes its folder and answers `held`.

WHAT A FILL ANSWERS is an object of one field, or of the three fields
of what it made, and of no other field: `held`, an object of the
record's `turn`, `number`, `state`, `call` and `run` where there are
any, and `stop`, and `ended`, the turns of the record's `ended` above
`after`, each `turn` and `number`; `stale`, an object of the record's
`turn` and `number`; `missing`, the list of the files not found;
`own`, true; or what it made: `agents`, how many agents the workspace
holds; `notLaid`, each `namespace`, `agentId` and `why` of an agent
left out; and `drafts`, each draft sent and each that `left` names,
with its `namespace`, `agentId`, `left`, one of `written`, `behind`
and `unresolved`, and `why` where it was not written.

## A turn

`assistantAsk` runs one turn. It takes the `message`; the
`conversation` and the `turn`, the ids the caller made; and
optionally `about`, what the caller's screen shows (`namespace`, the
namespace the screen shows; `agent`, an agent's id as that namespace
writes it; `tab`, the tab of that agent on screen; `call`, a call's
id; `selected`, a text selected in a source), `files`, the files
handed with the message, each a `name` and its `text`, and `settings`
(`model`, `effort` and `mode`, each handed on to the coding assistant
as it is when named). It answers `text`, the coding assistant's last
words; `status`, `completed` or `failed` as the turn ended; `mode`,
the one the turn ran in; `model`, when the coding assistant reports
one; and `began`, true when this turn began the coding assistant's
session, the conversation's folder holding no matching session, and
false when it went on with one. The turn's namespace is the one
`about` names. Everything the coding assistant does in the turn is
narrated on the console by the coding assistant itself.

A TURN RUNS ONCE. Once what it was handed is accepted (its ids and its
namespace), and before anything else, `assistantAsk` writes the turn's
mark, an empty file named by the turn's id in the folder `turns` of
THE CONVERSATION'S FOLDER, made so that the write fails when the file
is there. A turn whose mark is there was started before, by a body the
plane ran again after a failure: it runs nothing, writes nothing more,
and answers `status` `failed` with exactly `this turn was cut short
and is not run a second time: send the message again to go on`,
`mode` empty and `began` false.

THE BEGIN, under the lock. Where the record is not this turn's
`ready`, the turn answers `status` `failed` with exactly `this turn
has no folder made ready for it: send the message again`, `mode` empty
and `began` false. Where a stop was asked, the BEGIN move ends it, and
it answers `status` `failed` with exactly `the turn was stopped before
it began`, `mode` empty and `began` false. Otherwise the turn runs in
the folder that the record names.

ONE CODING ASSISTANT PER TURN. Read the default of `cernanto/assistant`
once through `cernanto/config`'s `defaultOf` before BEGIN, outside the
lock. Carry either its answer or its failure into BEGIN. Always check
the record and then the stop first, even where the lookup failed.
A stop during the lookup counts. On a lookup failure for this turn,
ready and with no stop, end it in that same move and answer `status`
`failed`, the words of the failure in `text`, `mode` empty and `began`
false. Leave any saved session alone and run nothing. On success,
keep that choice in the turn's record through RUN and END. A
change to the default takes effect on the next turn. Only a nonempty
session id saved with that same assistant may be resumed. A legacy
file with just an id, a malformed record or another assistant's session
starts a fresh session with `began` true. Say why in the narration
without printing the session id. Never choose the assistant from a
session file.

THE INSTRUCTIONS of a turn are the text of the granted file
`instructions.md`; then the text of `working-copy.md` when the folder
is THE WORKSPACE and of `own-folder.md` when it is the folder the
configuration names; then, when the plane is named, the sentence
`Every cernanto command carries --context local, right after the word
cernanto: the person's own cli may point at another plane.`; then, for
every turn, the namespace `default` among them, the sentence `Every
cernanto command that names or lists agents carries -n <the turn's
namespace>, right after its verb: the person's screen shows the
namespace <the turn's namespace>, and the cli's own context may keep
another.` The parts are joined by one blank line, each trimmed.

THE INPUT of a turn is the message as it is when it begins with `/`,
a command of the coding assistant's own. Any other message is led by
what the screen shows and what was handed with it, a line each, only
the lines that have something to say, and one blank line before the
message:

- `On the person's screen: the agent <agent>`, followed by `, its
<tab> tab` when a tab is named and by `, the call <call>` when a
  call is named; a screen that names a call and no agent reads `On
the person's screen: the call <call>`;
- `Selected there:` and the selected text between double quotes, its
  line ends turned into spaces;
- `Files handed with this message:` and the paths of the files,
  joined by `, `.

A file handed with the message is written, before the turn, into the
folder `files/<the turn's id>` of THE CONVERSATION'S FOLDER under its
own name, which must be a plain file name (no separator of a path, no
`..`, one to two hundred characters), any other name refused in words;
its path is the absolute one.

THE RUN. The turn hands what it made to `assistantRun`, called by name
as this agent's own id, on its own host, the `id` of the `machine`
object of the mark: the turn's namespace, conversation and turn, and
`prepared`, which holds THE INPUT, THE INSTRUCTIONS, THE PROGRAM
FOLDERS, the settings the call names, the matching session id when
there is one, THE NARRATION's file, and one hour for the turn. While
the run works, the turn tells its narration. Save a nonempty session
id returned by the run together with this turn's assistant, replacing
the file atomically under the END lock only while the turn still owns
the record. Write a sibling file named `session.<random UUID>.tmp` and
rename it to `session`, as for `record.json`. A call id contains slashes
and colons and must never form a file name. A late answer from a turn
that was left cannot replace a newer session.

THE END. A KNOWN END OF THE RUN is its answer, and a failure of its
call where the record's `stop` was asked by then. On a known end the
turn makes its result, whose first act is a call of the plane, the
listing of what runs, and then the END move; where its result cannot
be made, it ends with none. A failure of the run's call with no stop
asked is no known end: the turn writes nothing, and answers `status`
`failed` with exactly `the coding assistant's run ended with no
answer: leave the conversation to go on`, `mode` empty. A turn whose
own call ends while it waits writes nothing.

THE NARRATION of a turn reaches this agent's own console, where the
caller's stream reads it. The turn is handed a file to tell its
narration into, `narration/<the turn's id>` in THE CONVERSATION'S
FOLDER, made empty before the turn. While the turn runs, this agent
tells each line added to that file on its console as it is, in order
and each once, reading the file as it grows (the file system's own
watch of it, with what a watch misses read at the next change), and it
reads the file to its end once more when the run answers or fails, so
that no line is left untold. Only a line that ended is told; what the
file holds after its last line end waits for its end.

## The run

`assistantRun` runs the coding assistant for a turn, in a call of its
own, so that a stop can end it apart from the turn that waits for it.
It takes `namespace`, `conversation`, `turn` and `prepared`, as the
turn made it. THE RUN move comes first: where the record names this
turn `running` under the call that called this one, as the caller's
call id answers it, with no stop asked, it writes this call's id as
`run`; where a stop was asked, it answers at once, with `stopped`
true, and starts nothing; any other call is refused with exactly
`assistantRun is called by its turn alone`. It then runs an operator's
turn in the folder that the record names. Bind `cernanto/assistant`
explicitly by the assistant id saved at BEGIN, without a second default
lookup. When no assistant was bound, fail in words naming the missing
default without resuming any session. Run on what `prepared` carries
and answer that turn's
`sessionId`, `status`, `finalText`, `mode` and `model`. A FAILURE OF
THE CODING ASSISTANT IS ANSWERED, NEVER THROWN: `failed`, in its
words, with `status` `failed`.

## A stop

`assistantStop` stops a turn. It takes `conversation`, `turn`,
`leave`, optional, true to leave the turn and absent or false to stop
it alone, and `namespace`, optional and last. THE STOP move: where the record names this turn
`filling`, `ready` or `running`, it sets `stop`, and where the record
names the call in which the coding assistant runs, that call is asked
to end, by the language's own cancel. WITH `leave`, of a turn that is
`running`, the result is made first, from the folder as it lies, and
the LEAVE move then sets the conversation `left`: its folder is never
filled again. It answers `state`, the record's state after it, absent
where the record does not name this turn; and `reached`, true where
the cancel reached the call.

## A turn's result

A TURN'S RESULT is made once, in a folder of its own,
`results/<the turn's id>`, and nothing writes it after the move that
names it. It keeps what it tells: the text of every source that it
tells and the bytes of every file of every line that it tells, each
under its sha256, beside `result.json`. It is made from THE START, the
record's; THE WORKSPACE as the turn left it, read by the tree's facts;
and WHAT RUNS by then, the namespace listed once more, which is the
result's first act. A result of a turn that never began holds no edit.

AN AGENT IS WHAT IT RUNS where, in the workspace, it is fit to land,
its source and its files current for the package beside it, and that
package is what runs: its content digest, its pins and its claims are
the ones its entry names.

THE LINES OF A SOURCE are read from its labels, in its own part and in
its Tests section: each grant of a file or a folder, and each document
it implements that is written as a path. A line's `place` is the path
it writes, taken from the folder of the source, or from the root where
it opens with a slash; the line names a `folder` where that path ends
with a slash.

FOR EVERY DRAFT THE FILL WAS SENT, ONE OUTCOME, the first that holds:
`behind` or `unresolved`, as the fill left it, and `unresolved` where
the tree does not read it as its agent; `removed`, where the fill wrote
its source and that file is gone; `deployed`, where its agent is what
it runs and its entry names another digest than at the start;
`discarded`, where its agent is what it runs and its entry names the
digest of the start; `changed`, where its source or its files are not
as the start recorded them; and `unchanged`. A draft that is `changed`
is told among `drafts` as well, and only then.

WHAT IS COMPARED IS WHOLE, BOTH WAYS. An agent's or a draft's files
are every file under the places of its lines, each by its path and its
sha256; they are as the start recorded them only where the two maps
are the same, a file added, removed or changed under any of those
places, the last file of a folder among them, making them other.

EVERY EDIT OF THE WORKSPACE: every agent whose source or whose files
are not as the start recorded them, and every new source, at a place
that no draft the fill wrote holds, the place of a draft that the fill
did not write among them; an agent whose source is gone from the
workspace while its agent still runs is no edit. For each, the first that holds: the tree
does not read it as an agent, or it names a file over 64 MiB:
`unresolved`, with its path and the words; its agent is what it runs:
`deployed`, with its digest, where its entry names another than at
the start, and nothing where it names the start's; else it is a draft,
`changed` for an agent that ran at the start and `new` for one that
did not.

A RESULT HOLDS `outcomes`, each `namespace`, `agentId`, `outcome` and
`why` where there is one; `deployed`, each `namespace`, `agentId` and
`digest` of an edit that runs; `unresolved`, each `path` and `why` of an
edit that is no draft; and `drafts`, every source that it tells as a
draft, a draft sent whose outcome is `changed` and every edit that is a
draft: its `namespace`, `agentId`, `path` and `text`; `kind`, `changed`
or `new`; `base`, the digest its agent's entry named at the start,
absent where it did not run then; `moved`, true where its entry names
another digest by now; `beside`, true where it lies at the place of a
draft that the fill did not write; `unread`, true where the source does
not read as a source, its lines then absent; and `lines`, every line of
its source that names a file or a folder, each `place`, `folder`, and
`files`, every file under that place, each `path`, `sha256`, `size`
and `carried`, true where the package its agent ran at the start
carries that very file for that line, by the start; and `emptied`,
true on a line whose place holds no file.

## The changes

`assistantChanges` answers a turn's result. It takes `conversation`,
`turn`, `have`, optional, the sha256 of the files the browser holds
already, and `namespace`, optional and last. ITS ANSWER IS AN OBJECT OF THE FIELDS NAMED
HERE AND OF NO OTHER FIELD. A turn that the record names `filling`,
`ready` or `running` answers `state`, `call` and `run` where there are
any, and `stop`, and nothing else. A turn that ended or was left
answers its result, the fields `outcomes`, `deployed`, `unresolved`,
`drafts` and `left`, from its folder
under `results`, whichever turn of the conversation it is, and
WHATEVER FOLDER THE RECORD NAMES NOW: a turn's result is read first,
and the folder the record names decides nothing of an earlier turn's.
The record's own turn that ended with no result has it made, as the
turn would have, and named by a move under the lock. With its result, each file of `drafts` carries
`bytes`, in base64, where its sha256 is not among `have`. AN ANSWER
CARRIES AT MOST 64 MiB OF BYTES, and names under `left` the sha256 of
each file whose bytes it left out. A turn that the conversation does
not know is refused with exactly `no turn <the turn's id> in the
conversation <the conversation's id>`. Where the turn has no result
and it worked in the person's own folder, it answers `own`, true, and
nothing else.

## The commands and the models

`assistantCommands` answers `{commands}`, the commands the plane's
coding assistant offers in THE FOLDER OF THE COMMANDS AND THE MODELS,
and `assistantModels` what it offers to choose there, each as the
coding assistant answers it.

## Tests

Uses: npm:fs-extra
Mocks: cernanto/assistant, cernanto/config, cernanto/controller

The tests hand this agent a temporary folder of their own as its
setting `folder`, through a mock of cernanto/config answering that
name; a mock of the controller that lists the namespaces `default`,
`staging` and `cernanto`, and whose listing of `staging` holds no
agent; and a mock of the coding assistant whose operator's turn
records what it was handed, writes into its folder the files the test
names, and answers a session id, `completed`, a text of the test's own
and the mode it was handed. They prove that a fill of `staging` with
one new draft, whose one line names a folder with one file, `a.txt`
by its path from the folder's place, sent by its bytes, writes the
draft's source into the conversation's workspace and that file at the
folder's place joined with `a.txt`, writes `WORKSPACE.md` naming the
draft, and answers it `written`, the answer holding `agents`,
`notLaid` and `drafts` and no other field; that a second new draft,
whose line names one file sent with the empty path, has that file
written at the line's place; that a third new draft whose source would
lie under the folder that the first draft's line names is answered
`unresolved`, while the first is written; that a draft that `left`
names is written nowhere and is answered `unresolved` with its words;
that a turn of that conversation then runs in that
workspace, the mock handed the input, the instructions and the
session, and answers the mock's text and mode; that the changes of
that turn tell the draft `changed`, with its new text, where the mock
changed its source, and `unchanged` where it did not; that a turn
that adds one file, `b.txt`, to the first draft's folder and leaves
its source as it was tells that draft `changed`, once, and tells it
among `drafts` with both files of that line, each by its path from the
place; that a turn that removes every file of that folder tells it
`changed`, its line `emptied`; that a second
fill of that conversation whose `after` is behind the turn is `held`
with it, and one whose number is not above the record's is `stale`,
its `after` the record's number as well, and takes nothing; that a
fill whose `after` is above the number of the record's ended turn
takes the record;
that a fill whose draft names a file by `from` that no result holds
answers `missing` and leaves the record as it was; that a file a turn
left under a name that begins with a dot, `.tool/state.json`, stands
in the workspace that the next fill of the conversation makes; that a turn whose
record is not `ready` for it answers `failed` with the words of a turn
with no folder made ready; that a stop asked after a fill ends the
turn at its begin; that `assistantRun` called by a call that is not
its turn's is refused in its words; that the same turn asked a second
time answers `failed` with the words of a turn cut short; that a fill
of a namespace that the plane does not list, `former`, is refused with
exactly `no namespace "former" on this plane: cernanto namespace
create former` and leaves no folder of its conversation; that a fill
of `default` answers `own`, true, and no other field, and writes
nothing into the setting's folder; and that `assistantCommands` and `assistantModels` answer what
the mock answers, the commands under `commands`. They remove the
temporary folder after, and the folders of the conversations they
made.

The tester makes its own fresh temporary folder with `mkdtemp` in
its before hook. Its empty child `own` is the setting `folder`.
The configuration mock runs in several copies. Give them all the
same path through one file whose name under `/tmp` is unique to the
test pair. Use the two agents' own `agentId()` from the os module,
replacing the tester's `-tester-` with `-under-test-` and replacing
slashes with underscores. The tester writes the absolute temporary
path into that file with exclusive creation (`wx`) before any call.
Fail if it exists. The mock only reads the file. It never creates
a folder. Write the choice of assistant for it to read beside `own`.
Remove the shared file with unlink only if this tester created it.
Remove recursively only the temporary folder handed back by
`mkdtemp` and the conversations this test made. Never remove a path
learned from a command's answer or a path made from an empty name.
The top-level after hook alone cleans up. Leave the choice file to
go with the temporary folder. No nested after hook removes it.
Keep the checks of the commands and models and of the folder the
commands were asked in.

The configuration mock can switch between two assistant ids without
changing the plane. Check that two
turns under the same assistant continue the session. After a switch,
the next turn begins fresh and hands no old id to the mock. A later
turn under that new assistant resumes its own session. In an independent
test with a new conversation and its own first turn, replace its
session file with the raw text `legacy-id` alone, with no quotes or
JSON. Check that the next turn begins fresh without handing on that
id and the one after resumes. Each test sets its own starting choice.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
