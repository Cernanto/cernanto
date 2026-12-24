# Assistant Fake

Type: module

Implements: cernanto/assistant
Uses: cernanto/config, npm:fs-extra, npm:@modelcontextprotocol/sdk

The rehearsal coding assistant: it answers
every one-shot, every session turn and every loop turn from script files, so a test
plane runs whole compiles and whole loops with no model and no cost. Read three
JSON-array files, `ai-script.json` for one-shots,
`ai-session-script.json` for sessions and `ai-loop-script.json` for
loop turns, under the folder the
configuration's `rehearsal` names (an absolute path, read
through cernanto/config fresh at every turn), else under this agent's
own data folder, the literal `agents/assistant_fake` under the working
folder, spelled exactly; a missing file is an empty script.

Record each `oneShot` as one billable write with
`operation('write', { prompt, attachments, settings }, async input => ...)`
from `./os.js`. Use the supplied input copy. Keep the whole evaluation,
including configuration, retries and usage, inside that callback. Return
the complete JSON reply, omitting absent fields. Do not nest operations
or wrap session, loop or operator turns.

A one-shot takes the first entry whose every condition holds (`text`,
optional `truncated`, `structured` and `usage`, read as a session
entry's; the answered model is `fake`): an entry may carry `when`
(served to a one-shot whose prompt contains this text), `every` (true:
served to every one-shot it matches, and kept) and `label`; an entry
without a condition serves whoever asks, and a one-shot consumes the
entry it serves, an `every` entry excepted, the file written back with
the entry it served consumed; with no entry left for it the turn fails
terminal quoting the prompt. Whatever attachments a one-shot carries
ride along and change nothing.

A session entry may carry `text`, `files` (workspace-relative paths to
contents, written into the workspace before the turn answers),
`command` (a program and its arguments, a list of words, run in the
workspace as a coding tool runs one, with Node's own child process
module, once the entry's `files` are written; the turn waits for it to
end before it answers, and one that ends otherwise than with 0 fails
the turn terminal with the last line it printed),
`status`, `delayMs` (served after this long; a turn timeout that
passes first, by the clock, fails terminal with `the coding assistant did not
finish its work in time`, and a wait woken before its time is the end
of the call that owns the turn, since the plane wakes a stopped call's
timers, failing retryable saying the turn was stopped with its call),
`when` (served to a session whose workspace path contains
this text), `whenInput` (served to a turn whose input contains this
text), `whenReadOnly` (true: served to a read-only turn, a judge's;
false: to a writing turn), `whenFile` (served to a session whose
workspace holds this file, a workspace-relative path), `unlessFile`
(served to a session whose workspace lacks it), `every` (true: served
to every turn the entry matches, and kept), `usage` (`inputTokens`
and `outputTokens`, whole numbers, with `costUsd` when the turn is
priced: the turn's usage, its `units` the two summed; a turn whose
entry names none answers zero of each) and `label` (a word of the
script's own for the served log); an entry without a condition serves
whoever asks, and a turn takes the first entry whose every condition
holds. A session turn consumes the entry it serves, an `every` entry
excepted, so a scripted compile's turns arrive in order; a session
with no matching entry left echoes its input, completed. The session
id a turn answers is a word of this agent's own, reusable for a
resume, and a resume is served as an open is. Every served session
entry appends one line to `ai-session-served.log` beside the scripts:
the entry's `label` (its index in the file when it has none), a space
and the session's workspace path.

An operator's turn is served as a session turn is, from the session
script: the folder stands where a session's workspace does, the turn
is a writing one, and a call that names a session id is served as a
resume. It narrates on the console, each line stamped with the
seconds since the turn began (`+0.0s`): first `session mode ` and the
mode the call names, `auto` when it names none; then each text of the
entry's `lines`, when it carries any, as it is; then the entry's
`text` a line at a time, `said` and the line, a blank line as `said`
alone. Every line it narrates is also added, with a line end, to the
file the call names under `narrationFile`, when it names one. `mode`
answers the mode the call names, `auto` when it names
none. `commands` answers the entries of the JSON-array file
`ai-commands.json` beside the scripts, each with its `name`, its
`description` and its `argumentHint` when it has one, and none when
the file is missing. `models` answers the `models` and the `efforts`
of the JSON object in `ai-models.json` beside them, and with no file
one model, its `value` `fake`, its `name` `Fake`, its `description`
empty, no efforts and `auto` true, with no efforts of its own.

A LOOP TURN is served from the loop script, and plays a model that
asks the tools its entry names. An entry may carry `when` (served to a
turn whose folder path contains this text), `whenInput` (served to a
turn whose input contains this text), `whenInstructions` (served to a
turn whose instructions contain this text), `every`, `label`, `usage`
and `status`, each read as a session entry's; `calls`, a list of `{server,
tool, arguments, delayMs}`; `structured`, any JSON value; `text`; and
`lines`. A turn takes the first entry whose every condition holds and
consumes it, an `every` entry excepted, the file written back; every
served entry appends one line to `ai-loop-served.log` beside the
scripts, the entry's `label` (its index in the file when it has none),
a space and the turn's folder. A turn with no entry left for it answers
`completed` with its input as the final text and no `structured`.

The turn first connects to each server it was handed, as an MCP client
over the streamable HTTP transport at the server's `url`, with the MCP
library's own client: one that does not connect ends the turn
`failed`, with `the server <its name> did not connect: <the failure's
words>` as its final text. It has no tools of its own, so it hands on
every server, the one marked `web` among them, and answers `given`
with `shell` `none` and `web` `server` when a server is marked so and
`none` otherwise. Then it makes the entry's `calls` in order, each
after its `delayMs` when it names one: the tool `tool` of the server
named `server`, with `arguments` (an empty object when the call names
none), given as long as the call's `toolTimeoutMs`, ten minutes when
it names none. A CALL'S RESULT is what the server answered: its
structured content when the result carries one; else the texts of its
content joined by a line end, read as JSON when they parse and kept as
the text when they do not; and for a result the server marks as an
error, or a call that failed, `{error: <the words>}`. A call that names
a server the turn was not handed is such a failure, and the calls
after a failed one are still made. `structured` is answered as the
entry writes it, with one thing filled in: wherever a text in it is
exactly `$call:<n>`, the result of the entry's call of that number,
counted from zero, stands in its place. The final text is the entry's
`text`, else the results of the calls as one JSON list.

It narrates on the console, each line stamped with the seconds since
the turn began: first `session model fake tools mcp`; each call when
it is asked, `mcp__<the server>__<the tool>`, and again with ` failed:
` and the words when it failed; each text of the entry's `lines` as it
is; and the final text a line at a time, `said` and the line. Every
line is also added, with a line end, to the file the call names under
`narrationFile`, when it names one. The answered `model` is `fake`.

`loopEnd` ends the loop turn that runs in the folder it is handed:
this agent keeps the turns that run now in its process's memory, each
by the real path of its folder, stops the one kept there, its waits
and its call under way, and answers `ended` true, and `ended` false
with none there. A turn ended so answers `status` `failed` with the
final text `the loop turn was ended`. A turn that ran past the call's
`turnTimeoutMs` answers `failed` with `the coding assistant did not
finish its work in time`.

WHAT A TURN COST: a served entry, a one-shot's, a session turn's or a
loop turn's,
that carries `usage` is reported through the os module's `usage` as it
is served (its tokens, and its cost when it names one), so a rehearsal
is accounted as a real run is.

## Tests

Uses: npm:fs-extra, npm:@modelcontextprotocol/sdk
Mocks: cernanto/config

The scripted compiles of the test planes prove sessions and one-shots
alike. The tests here write a script folder of their own under a
temporary directory, hand its path to this agent as its setting `rehearsal` through a mock
of cernanto/config answering that name, and prove that a one-shot whose prompt contains
a `when` entry's text answers that entry's text and consumes it, that
an `every` entry serves twice, and that a one-shot with no entry left
fails terminal quoting the prompt. They prove as well that an
operator's turn whose input contains a `whenInput` entry's text
answers that entry's text with the mode the call names, that an
entry's `command`, a node program that writes a file, runs in the
workspace before the turn answers and leaves that file there, and that
`models` with no file answers the one model `fake`. A loop turn is
proven with a server the tests open themselves: an MCP server over
HTTP on the loopback, on a port the system picks, made with the MCP
library's own server and streamable HTTP transport, with one tool
`lookup` that takes a `key` and answers the text `{"value": 7319}`. A
turn handed that server under the name `facts`, served by a loop entry
whose `calls` ask `lookup` of `facts` with the key `alpha` and whose
`structured` is `{outcome: 'answer', answer: '$call:0'}`, ends
`completed` with a `structured` whose `answer` is an object with the
`value` 7319 and with `given.shell` `none`; a turn handed a server at
an address where nothing listens ends `failed` with a final text that
names the server; and `loopEnd` asked for a folder where no turn runs
answers `ended` false.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
