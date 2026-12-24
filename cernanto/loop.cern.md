# Loop

Type: module

Uses:
- cernanto/assistant
- cernanto/router/mcp
- cernanto/schemas
- cernanto/compile/grammar
- file:loop/prompts/

Runs a loop agent: an agent whose package holds no code, whose work a
coding assistant does at each call from the source's sentences, with
what the source uses as its tools. This module is linked into every
loop agent. The agent's body, which the runtime writes, hands it what
the agent's version was laid from, asks it for the model's next move,
and makes every call a move asks for itself, as the loop agent. This
module keeps the rest: the tools, the port the coding assistant
reaches them at, the prompt and the session. It reads no setting and
no record of the plane, and it never calls a tool: it says what the
model asked for, and it is told what came of it.

It exports one plain function, `laid`, and three that answer a
promise, `open`, `next` and `close`. Everything it keeps is in its
process's memory: the version, the tools, the port, the turns and the
sessions.

## What the body hands it

`laid(version)` is a plain function, run once when the copy loads the
agent's body, outside every call, and it answers nothing. `version` is
what the agent's version was laid from:

- `source`, the agent's source, its whole text;
- `contract`, the agent's own contract;
- `folder`, a folder of this copy's own for its turns, an absolute
  path;
- `files`, the granted files, each `{name, path}`: the name as the
  source grants it, a posix path, and the absolute path it is laid at;
- `entries`, what the source's `Uses:` line grants, each `{key, kind,
  id, description?, contract?, listing?}`: `key` names the entry to
  the body and is handed back as it is; `kind` is `agent`, `interface`,
  `module` or `server`; `id` is the agent's id, or a granted server's
  module name; `description` says what an agent does; `contract` is
  the contract of an agent, an interface or a module; and `listing` is
  a granted server's tool listing, the JSON text of `{server, tools,
  instructions?}`.

`laid` keeps the version, removes `folder` with everything in it and
makes it again, empty, with the file system's own synchronous calls,
and starts THE MAKING below without waiting for it. A second `laid` in
one process replaces the version and starts the making again.

`open(functionName, args, settings)` begins the turn of a call:
`functionName` is the function of the agent's contract that was
called, `args` its arguments as one record keyed by the declared
parameters' names, as the wire carried them, a date as its text and
bytes as base64, and `settings` the loop agent's own settings as the
configuration answered them, a record of names to values. It answers
nothing.

`next(answer)` answers the model's next move. `answer` is what came of
the call the last move asked for, absent at a turn's first move:
`{value}`, the tool's answer as JSON carries it, `value` left out
where the tool answered nothing; or `{failed: {message, kind?,
status?}}`, its failure. A MOVE is one of three: `{call: {entry, tool,
arguments}}`, a tool to call, `entry` the key of the entry it is of,
`tool` the tool's name and `arguments` its arguments as one record;
`{reply: {outcome, answer?, failed?}}`, the model's reply, `outcome`
`answer` with the function's answer, or `failed` with `{message,
status?, kind?, body?}`; or `{end: {message}}`, the turn's end, a turn
that cannot go on, in words. Beside its move `next` may answer `lines`
and `sessions` (THE LINES below).

`close()` lets the call's turn go and answers nothing.

## The making

THE MAKING is what a copy does once for its version, outside every
call, in this order:

1. THE PORT: an HTTP server of Node's own, listening on `127.0.0.1` on
   a port the system picks, kept for the life of the process. A port
   that stands from an earlier making is kept as it is.
2. THE WORK: the source's prose as the compiler's grammar reads it off
   `version.source`, a last line that is the heading `## License`
   dropped with the blank lines before it. A source the grammar
   refuses fails the making with its problems, joined by `; `.
3. THE FUNCTIONS: every function of the agent's own contract and of
   each entry's contract as JSON Schema, asked in one ask, the
   contracts in the entries' order after the agent's own.
4. THE SERVERS (below) and THE STANDING INSTRUCTIONS (below).

A making that fails is kept as failed, with the failure's words, and
is tried again from its first step: five seconds after the failure,
then ten, twenty and forty seconds after the next ones, and every
sixty seconds from then on, for as long as it fails. The tries are
started by a timer of the making's own, set where the making runs,
outside every call, and never from `open`.

## The servers

One MCP server stands at the port for each entry, with two exceptions:
the entries whose `id` is `cernanto/llm` or `cernanto/decision` have
none, since a loop's own model judges and decides. Each server has:

- A SHORT NAME: the last segment of an agent's id, or a granted
  server's `id`, every sign that is not a lowercase letter, a digit or
  a dash written as a dash; where an earlier entry already has the
  name, the name with `-2` after it, then `-3`, and so on.
- ITS WORDS: the name it gives an MCP client is its short name, its
  version `1`, and its instructions the entry's `description`, or the
  `instructions` of a granted server's listing, when there are any.
- ITS TOOLS. For an agent, an interface and a module: each function of
  the entry's contract that has an `input` and answers no stream, made
  a tool by the router's MCP module, under the function's name. A
  function left out is told once, on the console: `<the entry's id>:
  <the function> is no tool of this loop: <its inputError, or "it
  answers a stream">`. For a granted server: the tools of its listing
  as they are, each its `name`, its `description` (an empty text when
  it has none), its `inputSchema` and its `outputSchema` when it has
  one.
- THE WEB'S MARK: the server of the entry whose `id` is
  `cernanto/search` stands for the web.

## The port

A request's address is `/<secret>/<short name>`: the secret of a
session (THE SESSION below) and the short name of a server. A request
whose secret is no running session's, or whose name is no server's, is
answered 404 with no body. The port's function runs outside every
call, and it asks the router's MCP module what each request means:

1. The request is read whole, and that module is asked what it asks,
   handed the request (its method, its whole url as
   `http://127.0.0.1:<the port><the path>`, its headers by their
   lowercase names, and its body's bytes when it has any) and the
   server's words.
2. A reply to write back as it is, is written back: its status, its
   headers and its body.
3. The list of the tools is answered with the server's tools.
4. A TOOL'S CALL: a name that is no tool of the server is refused, `no
   tool <the name> on <the short name>`. The arguments (an empty
   record when the request carries none) are held to the tool's
   `inputSchema` by that module's check, closed, with dates and bytes
   held to their form; what does not fit is answered to the model at
   once as the tool's own failure, the text `the arguments do not fit
   <the tool>: <the faults, joined by "; ">` marked as an error.
   Otherwise the request WAITS: it is added to the session's waiting
   requests, in the order they came, with the entry's key, the tool,
   its arguments and what its answer is to be written back through,
   and a move takes it (THE MOVE below).
5. A WAITING REQUEST IS SETTLED by one move's answer, and by nothing
   else: a value is framed by that module as the tool's result, with
   the tool's `outputSchema` where it has one; an answer of nothing as
   the text `done: the tool answered nothing`; and a failure as the
   text of its message, with ` (status <n>)` after it where it carries
   a status and ` (<kind>)` where it carries a kind, marked as an
   error. The reply is written back to the request.

   A LARGE LIST STAYS IN THE TURN'S FOLDER. A tool with no MCP
   output schema can answer a list larger than a coding assistant
   displays. Where the JSON text of the list exceeds 32,768 bytes,
   write that exact text as a UTF-8 file at the root of this session's
   own working folder, exclusively created with a fresh random name
   `result-<UUID>.json` and mode 0600. Never follow or overwrite an
   existing path. Reply with a short text saying how many items there
   are and that the whole list is in that relative file in the current
   folder for the model to read. A write failure is a tool error in
   words, never another request to the tool. A small list, an object
   and any tool with an output schema keep their ordinary framing.
   Do this only inside the live move. The history and the journal
   keep the original value and no path. Each new session materializes
   such lists anew from the kept history for its prompt, using the
   same rule and its own files. Closing the turn removes the files.
6. A REQUEST ITS CLIENT CLOSED BEFORE ITS ANSWER IS GONE, AND ITS
   SESSION IS ENDED AT ONCE. When the connection of a tool's call
   closes before its reply was written, the request is let go at the
   router's MCP module and taken off the session; the session is ended
   (THE SESSION below, how one is ended), and its waiting requests
   that no move has taken are let go the same way. A coding tool that
   lost its patience with a slow tool asks the same tool again, and
   that second request must never become a move: the call is being
   made already.

## The turn

`open` does these, in this order, and asks the kernel for nothing
else: no timer, no read of the clock, no random draw and no recorded
operation, since what it asks it must ask alike at every run of the
call.

1. It waits for the making, where one is under way. A making that
   failed, the one it waited for or the last one where none is under
   way, fails the call for good: `this loop agent's tools could not be
   made: <the failure's words>`.
2. THE FUNCTION is the one of the agent's own contract named
   `functionName`. None fails for good, `this loop agent has no
   function <functionName>`; one with an `inputError`, `<functionName>
   cannot be a loop's function: its arguments cannot be said as a
   schema: <the error>`; one with an `outputError`, the same with `its
   answer` for `its arguments`; one that answers a stream,
   `<functionName> answers a stream, and a loop's function answers one
   value`.
3. THE ARGUMENTS are held to the function's `input` by the router's
   MCP module's check, with dates and bytes held to their form and the
   schema's objects read open, so a member the declaration does not
   name is let through, at any depth. What does not fit is refused
   with an error whose `kind` is `contract-violation`: `the arguments
   do not fit <functionName>: <the faults, joined by "; ">; its
   parameters: <their names in order, a "?" after one the schema does
   not require>`.
4. THE CODING ASSISTANT is bound, at every run alike: by the name the
   setting `assistant` gives when it is a text that is not empty, and
   with no name otherwise, so the plane's own binding answers.
5. A NEW TURN is kept under the call's id, IN PLACE OF WHATEVER WAS
   KEPT UNDER THAT ID: the function, the arguments, the bound coding
   assistant, the settings as read, an empty history and no session.
   The settings as read: `model` and `effort`, each a text that is not
   empty, else none; `turn-minutes`, a number above zero, else 60;
   `wait-seconds`, a number above zero, else 120.

A TURN IS ONE ATTEMPT'S. Whatever a timer or a move's live work holds
is the turn it was started for, the object itself and never the call's
id: work that finds another turn under its call's id, or none, takes
no request, starts no session and drops nothing but what is its own.

`close` lets go of the turn kept under the call's id, when one is: its
timer is cleared, its waiting requests are let go, its folder and its
narration file are removed, and the turn is forgotten. It asks no
link and nothing of the kernel; a session still running then ends with
its call.

## The move

`next` finds the turn of the call's id (none fails for good, `no turn
of this call is open`), and does these in this order:

1. Where the turn's last move was a call, it notes that call with
   `answer` in the turn's history.
2. It asks ONE RECORDED OPERATION of the policy `read`, whose input is
   `{move: <the number of moves the turn has answered so far>}` and
   nothing else, and whose answer is the move: `{call}`, `{reply}` or
   `{end}`, plain JSON. THE LIVE WORK below is its callback.
3. It counts the move, keeps it as the turn's last, and answers it,
   with THE LINES where the live work ran.

Outside the operation `next` asks the kernel for nothing: no timer, no
clock, no random draw. A replay runs `next` again with its operation
answered from the journal, so the turn's history is made again and no
session is started for a move the journal holds.

THE LIVE WORK of a move, in order:

1. THE REQUEST IT ANSWERS. Where the turn holds a pending request, the
   one its last move was taken from, and that request still waits, it
   is settled with `answer` (THE PORT, step 5), the turn's timer is
   cleared, and the session goes on. Where the turn holds none, or the
   request is gone, the turn has no session it trusts. A SESSION IS
   REPLACED ONLY AFTER ITS OWN `loopTurn` HAS SETTLED AND WHAT IT
   ANSWERED WAS READ, whoever asked it to end, and in whatever order
   the asking and the answer came. So a session of the turn that still
   runs is ended and its `loopTurn` is awaited; and the answer of the
   turn's last session, where no move has read it yet, is the next
   thing, read exactly as step 2 reads a session's end. An end at its
   minutes and a coding assistant's refusal end the turn there, in the
   words step 2 gives them, however long the tool took, and even where
   this module, or a client that closed its request, had asked the
   session to end a moment before. An end with a reply is checked as a
   reply. The answer of a session that was ended is nothing to read.
   And any other end with no reply counts as the first such end of
   this move. Then, where the turn has not ended, A NEW SESSION is
   started (THE SESSION below), with the history.
2. THE NEXT THING. It waits for whichever comes first of the session's
   next waiting request and the session's end.
   - A WAITING REQUEST, the first in the order they came, is taken:
     it becomes the turn's pending request, and the move is `{call:
     {entry: <its entry's key>, tool, arguments}}`.
   - THE SESSION'S END WITH A REPLY: the turn ended `completed`. Its
     reply is its `structured` value, or, where it has none, its final
     text read as JSON (the text trimmed of surrounding whitespace and
     code fences, else the last span from a `{` to its matching `}`
     that parses). THE REPLY'S CHECK below makes the move of it.
   - THE SESSION'S END AT ITS MINUTES: the coding assistant's words say
     that it did not finish its work in time. The move is `{end:
     {message: 'the coding assistant did not finish within <turn-minutes>
     minutes'}}`.
   - THE ANSWER OF A SESSION THAT WAS ENDED, `failed` with the final
     text `the loop turn was ended`, is no end of the turn's own: a
     new session is started, with the history, and it counts as none
     of the ends below.
   - ANY OTHER END HAS NO REPLY: a failed turn, and one that completed
     with nothing that reads as a reply. The first
     such end in a move starts a new session once, with the history; a
     second in the same move is `{end: {message: 'the coding assistant
     ended twice with no reply: <its final text, or the failure's
     words>'}}`.
   - A CODING ASSISTANT THAT REFUSES A TURN, its `loopTurn` failing
     with an error, is `{end: {message: <the error's words>}}` at
     once, with no second session.
3. THE LONG WAIT. Where the move is a call, a timer of `wait-seconds`
   is set before the move is answered, and kept as the turn's timer.
   When it fires, and the turn still holds that same pending request,
   still waiting, the session is ended: the call's answer is slow, and
   no coding tool is kept open for a wait. The request is let go, and
   the move that brings the answer starts a new session with the
   history. Where ending the session is refused because the call's
   attempt has ended, the timer's own work drops its turn as `close`
   does, since no `close` will come for a call that was stopped.

LIVE WORK IS ITS MOVE'S, AND IT IS OVER WHEN THE MOVE IS ANSWERED.
Where the operation of a move answers, from the journal, while that
move's live work has not finished, the live work is over from that
moment. It is woken, and BEFORE IT RETURNS IT ENDS THE SESSION OF ITS
TURN that it started or waited on, where one still runs, by the way a
session is ended; it takes no request and starts no session. The same
holds for live work that finds another turn, or none, under its call's
id: it ends its own turn's session and goes no further. A session left
standing there would keep a coding tool open through a wait of any
length. And a failure of the live work is
never thrown out of the operation: whatever it cannot settle by the
rules above is the move `{end}`, in the failure's words.

## The session

A SESSION is one run of the coding assistant for a turn: `loopTurn` of
the bound coding assistant, started inside a move's live work and
living on between moves, its promise kept by the session and awaited
by no function. This is this module's own exception to the rule that
what a function starts it awaits: the coding tool waits at the port
while the body makes a call, and the next move finds the session where
it was left. A session is started and ended inside a move's live work
and its long wait's timer, and by the port's function for a request
its client closed, and nowhere else.

- A MOVE THAT NEEDS A SESSION STARTS IT AT ONCE. The copy runs as
  many sessions as its turns need, side by side, and no move waits
  for another's session.
- THE TURN'S FOLDER is made when the turn's first session starts:
  `<version.folder>/<a random id>`, with each granted file copied into
  it under its name, its folders made. THE NARRATION FILE is
  `<version.folder>/<the same id>.lines`, beside the folder and not in
  it. A later session of the turn runs in the same folder, made again
  with the granted files where it is gone.
- A SESSION HAS ITS OWN SECRET, two random UUIDs of the global
  `crypto` with their dashes dropped, drawn when it starts, inside the
  live work. Its servers are every server of THE SERVERS, each `{name:
  <the short name>, url: 'http://127.0.0.1:<the port>/<the
  secret>/<the short name>'}`, the one that stands for the web marked
  `web: true`.
- IT IS STARTED with: the turn's folder; THE STANDING INSTRUCTIONS;
  THE MESSAGE of the turn as it stands then; its servers; and the
  settings `answerSchema` THE REPLY'S SCHEMA, `model` and `effort`
  where the turn has them, `web` true where an entry's `id` is
  `cernanto/search`, `turnTimeoutMs` the turn's minutes,
  `toolTimeoutMs` the turn's `wait-seconds` and sixty seconds more, so
  the long wait ends a session before the coding tool's own patience
  does, and `narrationFile` the narration file.
- IT IS ENDED by `loopEnd` of the same bound coding assistant for the
  turn's folder, and counts as ended from that moment: its secret
  names no session any more, so a request at its addresses finds
  nothing. WHO ASKED A SESSION TO END IS NOT KEPT: what its `loopTurn`
  answers says how it ended, and that alone is read (THE LIVE WORK,
  step 1). A CALL THAT IS OVER IS TOLD BY THE KERNEL'S OWN WORDS, AND
  BY NOTHING LOOSER: a failure of a link whose message begins `this
  call attempt has ended`, or whose whole message is `the call <an
  id> of <an agent>/<a function> was cancelled`. Whoever meets one
  drops its own turn, as `close` does, and goes no further. Every
  other failure keeps its own words, a provider that cannot be reached
  among them, whatever those words hold. A `loopTurn` refused because
  the call is over is such a link:
  the live work that started the session drops its turn, with the
  folder and the narration file made for it, and answers no end of a
  turn, so a call that was stopped as its session started leaves
  nothing in the copy.
- WHAT A SESSION COST is kept when its `loopTurn` settles with an
  answer: its `model`, its `costUsd` and its usage's `inputTokens` and
  `outputTokens`.

## The prompt

Every text of this module's own that a model reads is a file of the
granted folder, used as written, with its `{{slots}}` filled.

THE STANDING INSTRUCTIONS, the same for every call of the version,
joined by blank lines: `frame.md`; the line `# The work`; THE WORK;
where files are granted, `files.md`, its `{{files}}` the files' names,
one a line, each after `- `; `reach.md`; and, where an entry's `id` is
`cernanto/search`, `web.md`.

THE MESSAGE of a turn: `message.md`, its `{{function}}` the function's
name; its `{{words}}` the function's `description`, then `Returns:
<its returns>` where it has one, then `Fails: <a throws>` for each of
its throws, each on a line of its own; its `{{arguments}}` the turn's
arguments as two-space JSON; and its `{{schema}}` the function's
`output` as two-space JSON, or the line `The function answers nothing:
leave "answer" out.` where it has none. Where the turn's history is
not empty, a blank line, `history.md`, a blank line, and the history:
for each call, in order, the line `<its place from one>. <the short
name of its entry's server>.<the tool> <its arguments as JSON on one
line>`, and under it `   answered: <its value as JSON on one line>`,
`   answered nothing` or `   failed: <its message>`, with ` (status
<n>)` and ` (<kind>)` after the message where the failure carries
them, as a live session is told a failure. NO CALL IS CUT INSIDE: a
tool's answer can end with the very thing the work goes on from, the
position of a wait. THE HISTORY HAS A BOUND OF ITS OWN INSTEAD, two
hundred thousand characters: its calls are taken from the newest back,
each whole with its answer, while they fit, and the newest always;
where older calls are left out, the history opens with the line `(<n>
earlier calls are left out: what follows is the newest)`, and every
call keeps the place it had.

## The reply

THE REPLY'S SCHEMA of a function: an object, closed, with `outcome`,
one of `answer` and `failed`, required; `answer`, the function's
`output` without its own `$defs`, or `{type: 'null'}` where the
function has none; `failed`, an object, closed, with `message`, a
text, required, `status`, an integer, `kind`, a text, and `body`, any
value; and `$defs`, the `output`'s own, where it has any, since the
answer names them from the root.

THE REPLY'S CHECK makes a move of a reply, or the turn's end:

1. A reply that is no object, or whose `outcome` is neither word, is
   `{end: {message: 'the loop's answer does not fit <the function>:
   the reply names no outcome'}}`. THE MEMBER `outcome` DOES NOT NAME
   IS NULL OR LEFT OUT: a reply whose `outcome` is `answer` and whose
   `failed` is there and not null, or whose `outcome` is `failed` and
   whose `answer` is there and not null, is the end `the loop's answer
   does not fit <the function>: the reply holds an answer and a
   failure`.
2. `failed`: with a `failed.message` that is a text and not empty the
   move is `{reply: {outcome: 'failed', failed: {message, status?,
   kind?, body?}}}`, `status` kept where it is there and not null,
   `kind` where it is a text that is not empty, and `body` where it is
   there and not null. With no such message, the end `the loop's
   answer does not fit <the function>: a failure needs its message`.
   A FAILURE'S STATUS IS AN ERROR'S: a `status` that is there, not
   null, and no integer from 400 to 599 is the end `the loop's answer
   does not fit <the function>: a failure's status is from 400 to
   599`, since a failure that carried another would reach a caller
   over HTTP as a success.
3. `answer`, for a function with no `output`: the move is `{reply:
   {outcome: 'answer'}}`, whatever `answer` holds.
4. `answer`, otherwise. IT IS HELD TO THE `output` by the router's
   MCP module's check, with dates and bytes held to their form, AND AN
   ANSWER THAT FITS AS IT STANDS IS THE MOVE `{reply: {outcome:
   'answer', answer}}`, UNCHANGED. One that does not fit is BROUGHT
   BACK TO THE CONTRACT'S FORM, since a coding tool's own strict form
   writes a member that was left out as null, and is held to the
   `output` once more: what fits then is the move, and what does not
   is the end `the loop's answer does not fit <the function>: <the
   faults of that second check, joined by "; ">`. So an answer is
   checked twice at the most, whatever its size.

   IT IS BROUGHT BACK BY ONE WALK THAT READS THE SCHEMA ALONE: nothing
   is tried, nothing is checked on the way, and the order in which a
   schema names its alternatives changes nothing.
   - THE SCHEMAS THAT CAN HOLD A VALUE are the schema at its place,
     with every `$ref` followed and every `anyOf` and `oneOf` opened
     into its alternatives, however deep: a set.
   - OF AN OBJECT, a member that is null is judged by the object
     schemas of that set that declare it among their `properties`. It
     is taken off where at least one declares it and none of those
     requires it or admits a null there. A member that is not null is
     walked, the schemas that can hold it being the ones those object
     schemas declare for it. A MEMBER THAT NO SCHEMA OF THE SET
     DECLARES, as an entry of a map is, stays where it is null; where
     it is not, it is walked, the schemas that can hold it being the
     `additionalProperties` of the set's object schemas that are
     schemas.
   - OF A LIST, each item is walked, the schemas that can hold it
     being the `items` of the list schemas of the set.
   - A SCHEMA ADMITS A NULL where it says nothing of what it holds,
     as the schema of `unknown` does (no `type`, `enum`, `const`,
     `$ref`, `anyOf`, `oneOf` or `allOf`); where its `type` is `null`
     or a list that holds `null`; where its `const` is null or its
     `enum` holds null; where a schema that its `$ref`, its `anyOf` or
     its `oneOf` leads to admits one; and where every member of its
     `allOf` does.

## The lines

What a reader of the loop agent's trace needs of a session rides the
answer of `next`, added where the move's live work ran and no part of
the operation's answer, so a replay's `next` answers its move alone:

- `lines`: the lines added to the turn's narration file since the
  last move read it, in order, read when the live work ends. Past
  sixteen thousand characters of lines the rest are left out, and one
  line says so: `(<n> more lines left out)`. Left out where there are
  none.
- `sessions`: for each session of the turn that ended since the last
  move, what it cost (THE SESSION): `{model?, costUsd?, inputTokens,
  outputTokens}`. Left out where there is none.

## Tests

Uses: npm:@modelcontextprotocol/sdk, npm:fs-extra
Mocks: cernanto/assistant

The tests play a loop agent's body, with a mock of the coding
assistant that plays a model. THE MOCK's `loopTurn` reads its part off
the turn's `input`. Where the input contains the word `alpha`, it
connects to the first server it was handed as an MCP client over the
streamable HTTP transport at the server's `url`, with the MCP
library's own client, calls the tool `lookup` with `{key: 'alpha'}`,
and, when the tool has answered, ends `completed` with `structured`
`{outcome: 'answer', answer: {loud: <the text of the tool's
answer>}}`. Where the input contains `misfit`, it ends `completed`
with `structured` `{outcome: 'answer', answer: {wrong: 1}}` and calls
nothing. Where it contains `both`, it ends `completed` with
`structured` `{outcome: 'answer', answer: {loud: 'X'}, failed:
{message: 'no'}}`; where it contains `success`, with `{outcome:
'failed', failed: {message: 'refused', status: 200}}`; and where it
contains `missing`, with `{outcome: 'failed', failed: {message: 'no
such note', status: 404}}`. Where it contains `slow`, it connects and
calls `lookup` as for `alpha`, and three hundred milliseconds later,
whatever the tool has answered by then, ends `failed` with the final
text `the coding assistant did not finish its work in time`. Where it contains `nulls`, it ends `completed` with
`structured` `{outcome: 'answer', answer: {note: null, extra: null}}`
and calls nothing. Where it contains `drop`, it connects and calls `lookup`
the same way, closes its connection to the server one hundred
milliseconds later, and two hundred milliseconds after that ends
`failed` with the same final text of the time; a second `loopTurn`
with such an input ends `completed` with `structured` `{outcome:
'answer', answer: {loud: 'again'}}`. Its usage is zero tokens, its
`given` `{shell: 'none', web: 'none'}`, and its `loopEnd` answers
`ended` false.

THE VERSION the tests lay: a source whose head says `Type: loop` and
whose one sentence is `Answer the note in capital letters.`; the
contract of four functions, each a line: `export declare function
shout(text: string): Promise<{loud: string}>;`, `export declare
function recall(text: string): Promise<{note?: unknown; extra?:
string}>;`, `export declare function first(text: string):
Promise<{note?: string; extra?: string} | {note: null; extra?:
string}>;` and `export declare function second(text: string):
Promise<{note: null; extra?: string} | {note?: string; extra?:
string}>;`; a folder of the tests' own under the working folder, the relative
path `loop-test-<a random UUID of the global crypto>`; no files; and one entry, `{key: 'agent:facts/store', kind: 'agent', id:
'facts/store', contract: 'export declare function lookup(key: string):
Promise<{value: number}>;'}`.

With that version laid: `open('shout', {text: 'alpha'}, {})` answers;
the first `next()` answers a move whose `call` has the entry
`agent:facts/store`, the tool `lookup` and the arguments `{key:
'alpha'}`; `next({value: {value: 7}})` answers a move whose `reply`
has the outcome `answer` and an `answer` whose `loud` is a text that
holds `7`; and `close()` answers. `open('shout', {text: 5}, {})` is
refused with the kind `contract-violation`, in words that name
`shout`. `open('whisper', {}, {})` is refused in words that name
`whisper`. And after `open('shout', {text: 'misfit'}, {})` the first
`next()` answers a move whose `end` has a message that begins `the
loop's answer does not fit shout`. A reply is held to one outcome:
after `open('shout', {text: 'both'}, {})` the first `next()` answers
an `end` whose message says that the reply holds an answer and a
failure; after `{text: 'success'}`, an `end` whose message names the
status; and after `{text: 'missing'}`, a move whose `reply` has the
outcome `failed`, the message `no such note` and the status 404. A
session that ended by itself is not replaced: after `open('shout',
{text: 'slow'}, {})` the first `next()` answers the call of `lookup`,
and, once six hundred milliseconds have passed, `next({value: {value:
7}})` answers an `end` whose message says that the coding assistant
did not finish, and no second call of `lookup`. The order of an
asking and an answer changes nothing: after `open('shout', {text:
'drop'}, {})` the first `next()` answers the call of `lookup`, and,
once six hundred milliseconds have passed, `next({value: {value:
7}})` answers the same `end`, and never a `reply` whose answer is
`again`. A null that the contract admits stays, and one that stands
for a member left out goes, whatever the order of a type's
alternatives: with `{text: 'nulls'}`, `recall`, `first` and `second`
each answer a `reply` whose `answer` is exactly `{note: null}`.

The scripted coding assistant can branch on the input. Its test
workspace has fs-extra for the file checks and narration. Read and
write only the scratch paths handed to that assistant.

- A turn connects to the server, lists its tools and starts two
  calls without waiting for either. The test reads two different
  moves, settles them one at a time and sees the correct answer go
  back to each caller. A request with a different secret is refused.
- Lay a source with a unique marker in the Tests prose and one in a
  granted server's environment. Neither marker occurs in the standing
  instructions or in the turn message. A server's original tool name
  survives. A secret function has its input schema. A function
  returning a stream is absent. A grant of cernanto/search is marked
  as web and the LLM and decision agents have no servers.
- Ask for a tool and give it a list exceeding 32,768 bytes. The
  assistant reads the file in its own folder and checks its last
  item. After close the file is gone.
- On a turn whose sessions both end without a reply the assistant
  writes a distinct narration line per start. There are two starts,
  a single end move and the two lines in order.
- An initial making with a malformed listing fails the waiting open
  in words. A valid version laid after it can open and serve a call.
- A nullable result keeps a genuine null. Invalid date and base64
  answers end their calls. A map returned as JSON text is parsed and
  validated. An answer of nothing has no value.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
