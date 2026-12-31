# cernanto/api

Implements: openapi:./api/openapi.yaml

Uses: cernanto/api/workload, cernanto/compile/grammar, cernanto/trace/view, cernanto/controller, cernanto/compile, cernanto/auth, cernanto/trace, cernanto/config, cernanto/config-defaults, cernanto/packages, cernanto/documents, cernanto/ui/vibe, cernanto/ui/icons, cernanto/remote-file, cernanto/notebooks, cernanto/git, npm:fs-extra, cernanto/controller/waits

The plane's public API: outside callers speak the document's
operations here, and the document says what each takes, answers and
refuses. Called with nothing, `describe` answers the wire protocol
major, `0`, and the role `the plane's API`.

## Who asks

The plane's router holds the plane's port and lets a request in before
it reaches this agent, so this agent opens no listener and judges no
token. THE OPERATOR of a request is the name the router let it in as,
handed to an operation that names it in the header
`x-cernanto-operator`; a request that carries none is the operator
`local`. Tokens, logins and settings are read from their owning agents
at each request.

## The roads

An operation whose name a used agent's function carries is that call:
every parameter the function declares is handed what the request
carries under that parameter's name, a parameter the request leaves
out taking the document's default when it has one and staying absent
otherwise, and the operation answers what the
called agent answers: its answer as it is; the document's 404 for the
operation, in words that name what was asked for, where the called
agent answers nothing (null) and the document gives the operation a
404; and its failure in the
document's status for the failure's kind and in the failure's own
words. A function whose contract says it answers nothing for what is
not there has no failure that is a 404: every failure of it takes the
status of its kind, whatever its words. Nothing else of the request or
of the answer is made here.

An agent the API does not use at
compile time (an operator's call) is called by its id and waited for
as long as the call runs. `compile` and `deploy` start the compiler's
compile, `deploy` the one that ships. The compile id is an argument
for progress, independent of the call id the runtime gives the call.
Answer once the plane has stored the call.
The compile's request is the body with every query parameter of the
operation set on it under the parameter's own name, the document's
default where the request names none, over whatever the body carries
under that name, so what the query says, or its default, is what the
compile is asked. A
`configSet` that answered, the operation's or an operator's call of the
configuration agent's function of that name, is followed by one
controller pass, asked by an awaited
call that does not wait for the answer (`wait: false`): the request
answers once the pass is on its way, and the pass outlives it.

## Agent identity, contracts and maps

Keep the protocol answer of `describe` with no arguments. For an ID,
return only the identity fields in DescribeResult. The separate
`agentContract` returns exactly AgentContract. Read one agent through
`controller.agents` with its decoded path ID and namespace. An absent
agent answers 404. Preserve the entire contract verbatim for hashing.
Use service as the default type and show a task that uses
`cernanto/loop` as loop. Keep the other operations, including the
controller listing and both call gates, unchanged.

For `agentMap` follow the document's selection and graph rules. Take
one listing from `controller.agents` for the requested namespace,
and use the platform listing for platform IDs when needed. Never
include unrelated platform agents or another namespace's entries.
Match each prefix exactly or at a slash boundary. Reject an empty or
invalid selector or both forms together, and never broaden a failed
selection. Validate the requested namespace even for a platform ID.
Omit entries of form test or tester. Build direct relationships from
the deployed uses, links and implements stamps. A used ID whose target
is a module belongs in links only. Classify module hosts from the
composition keys of each host's highest version. Keep direct users
separate. Return stable unique relationships and sort reverse lists.

Read the external grants, implemented OpenAPI documents and explicit
test labels of selected packages with `packageEntry` for
`agent.cern.md` and the grammar's `parseSourceText`. Preserve each
external grant's prefix, name or address, and version when present.
Use the agent ID without a version for an agent reference. A module
running standalone has no source of its own. A missing source cannot
erase a deployed relationship. Do not request source for neighbors
of a single focus, unrelated packages, or outside references. The
answer carries no code, declarations, source body, configuration or
file contents. A single agent map follows runtime relationships only.
For prefix and full maps, include test edges from the selected owners
where they grant another agent, separately from runtime uses.

## Workspace files and calls

Hand workspace files to `cernanto/notebooks` with the parameters the document declares.
A Markdown save carries text alone. Answer the public URL download
operation with the bytes of `cernanto/remote-file`'s `remoteFile`.
Hand `importFile` the body's url and target and return the result as
it is. Neither the download nor the import starts a deployment or
saves a notebook. A compiled package can be installed by digest
through `land` after review.

Call arguments already carry the values that the files provided.

## Behind the operations

- Keep the existing call gate and stream inputs unchanged. For the
  initial `callAgent` check keep `readOne(id, ns)` passing
  `controller.agents(id, ns)`. The one value `ns` already includes
  the document's default where the query supplied none. Pass it
  even for a platform id. The controller validates it and resolves
  the id. For a listing omit the agent argument. Only modules and
  interfaces need the wider reading to find composing agents or
  implementors. Keep the full reading for that decision and its
  retries, the existing refusals and handling of an unavailable
  controller. A terminal refusal of that initial read is final.
  Return it with status 400 and its message, even when the id names
  the platform or the call has no prepared contract. Never dispatch
  the call after that refusal. Only a transiently unavailable
  controller permits the existing fallback. Validate the values
  together in that initial read.
- `callAgent` refuses an id nothing is deployed as in the document's
  words. A CALL IS REFUSED WHERE THE CONTRACT IT WAS PREPARED AGAINST
  IS NOT THE ONE DEPLOYED: a body's `contractHash` is the sha256 hex of
  the contract text its arguments were read against, and the entry the
  request names fits it when the sha256 hex of the entry's `contract`
  text (an absent one hashing as the empty text) equals it, by that
  equality alone: a call's arguments ride under their parameters'
  names, so a contract of any other text is another contract to a
  call, whatever the entry says it is compatible with; a body whose
  `contractHash` the entry does not fit is answered the document's 409,
  in its words, before anything else of the entry is judged. It is
  judged against the entry the request names, whatever its kind.

  Hold the same check at dispatch for `callAgent` and
  `callAgentStream`. Pass one optional `prepared` value from the plan
  to the os call's options. For a prepared direct call it carries
  `contractHash` from the body and `digest` from that entry. For a
  prepared interface call, after checking the stamp, use the same
  body's interface contract hash, the named interface's id as
  `interface` and the chosen implementor's `digest` from that reading.
  The receiving copy checks the actual interface stamp. Two copies
  with identical own contracts may implement different interfaces.
  A module already names its digest in the function it calls. Omit
  `prepared` for a module and for any call without a hash.
  Never include the called function's result in the dispatch debug
  log. It can contain a secret.

  For a pinned dispatch refused by the runtime with the kind
  `contract-violation` and status 409, give the same 409, words and
  remedy as for the initial contract mismatch, naming the original
  agent. Share the error construction. Do not retry that refusal.

  A MODULE IS CALLED WHERE IT RUNS: a module's function is
  called inside an agent that links the module, the one the body's
  `in` names, else the module's standalone agent, as one call of that
  agent's function named `<the module's id>.<function>@<the mark>`,
  with the body's arguments, answered as it answers.
  THE MARK is the first twelve characters of the hex of the module's
  entry's `digest`, the ones after its `sha256:`. An agent answers a
  module's function under the mark of the package it links the module
  from, so a copy that links another package of the module than the
  one deployed has no function of that name, and refuses the call at
  its dispatch, before anything of it runs. A
  module's composing agents are the plane's agents whose newest
  version composes it (an agent that left the plane is none, while
  its version drains), a verification pair's agents aside: an agent
  whose entry carries the form `test` or `tester` is the compile's own,
  told by that form alone and never by its name, and is no place to
  call a module. Its standalone agent is the plane's agent
  `<the module's id>-standalone` whose `form` is `standalone` and whose
  `target` is the module, from the moment it is on the plane, whatever
  versions it has yet: it is one of the composing agents, and a
  call made before its copy serves waits for it, as a call of any
  agent being deployed does. A MODULE AND THE AGENTS IT RUNS INSIDE
  ARE EACH READ WHERE THE PLANE LISTS THEM: the module's entry and its
  standalone agent from the listing that holds the module (a module
  whose id begins `cernanto/` is the platform's, listed among the
  platform's own agents, which every request may call), and the agents
  it runs inside (the one `in` names and those a refusal names) from
  the platform's listing and the one the request reads together, so a
  module of the platform is called inside a platform agent that links
  it and inside an agent of the request's own that links it. THE GATE
  SPEAKS AS THE REQUEST: a command its words print is made as the
  document says for the request, whichever listing held the id it
  names, so a request that reads `staging` and calls a platform module
  inside an agent linking an earlier one is told `cernanto deploy -n
  staging <in>`. THE MODULE'S GATE refuses in the document's words,
  each sentence whole to its last word (the one for an `in` held to
  another package of the module ends `again to call it there (cernanto
  deploy <in>)`, three words more than the one for an implementor),
  the first of these that holds: a function the module's entry does not
  list, as any agent's (the 404, with the module's id); with `in`, an
  agent that is not among
  the composing agents, then one whose type is `worker`, then one whose
  own entry's `composition`, the pinned one an entry carries beside what the
  document names, maps the module to another digest than the
  module's entry carries (the plane pins every agent that fits the
  module to it as deployed, in the write that deploys it, so such an
  agent is held to an earlier contract of the module, and arguments
  read against the module as it stands would be taken wrong there; an
  agent whose entry is pinned to the module as deployed is a place to
  call it whatever its versions compose yet). An `in` on an agent that is
  neither a module nor an interface is refused in the document's
  words. A MODULE CALLED WITH NO `in` RUNS BY ITSELF, AND IS STARTED
  WHEN IT IS NOT: where the body names no `in` and the module has no
  standalone agent on the plane, the module is started by itself
  first, which answers its standalone agent's id and whether this ask
  put it on the plane (another request may have started it a moment
  before, and that is an answer, never a refusal); a start that is
  refused, a failure of the kind `terminal`, is answered the
  document's 400 in the refusal's own words, and a start that fails
  in any other way is answered the document's 503 as for a target
  that is unavailable, in the failure's words; either way nothing is
  called. The call is then that standalone agent's,
  made as for a module that was started, and waits for its copy. A
  request whose own ask put the standalone agent on the plane says so
  beside what it answers: `started`, the standalone agent's id, in the
  answer of `callAgent` and in the `accepted` event of `callAgentStream`,
  absent from every other answer. A COPY THAT HAS NOT THE FUNCTION: when the call of a module's
  function, made with `in` or without, fails with the kind
  `contract-violation` and words of exactly the form `agent "<an id>"
  has no function "<the name called>"`, the name being the one this
  request called and the id whatever text the copy names its own agent
  by, the copy that took it
  refused it at its dispatch and nothing of it ran. Every other
  failure is the function's own, whatever its kind and whatever its
  words (a function that ran and called a function another
  agent has not fails in words of the same form, under that other
  function's name), and is answered as
  it is. After such a refusal read the plane's agents again and pass the gate
  again, since the module may have been deployed again meanwhile and
  the name is made from its entry as it stands; where the gate then
  chooses another call than the one refused (another name, another
  agent, or the named agent's own function, the module having become
  another kind), that call is made in its place, at once. Otherwise
  THE AGENT CALLED IS ROLLING once a read of the plane's agents made for this
  request, the one before its first call among them, listed a
  version of it that composes the module under another digest
  than the module's entry carries, or listed no version of it: the
  copy that refused was of a version listed before the call, which
  may have left the plane by the read after it. While it is rolling
  ask again before acceptance every 300 milliseconds for up to sixty seconds from the
  request's start, as for a target that is unavailable, and answer the
  document's 503 as for one when they end: a copy that links the
  package deployed takes the call once it serves. And when it is not
  rolling, every version the plane listed for the agent called at
  every such read composing the module
  under the digest the module's entry carries, no copy of it will have
  the function, as a copy started by an earlier release of the plane
  has none of its modules' (an upgrade leaves such copies running):
  answer the document's 400 for it at once, in its words, the
  standalone agent's own where the agent called is the module's
  standalone agent. WHICH AGENT IS THE MODULE'S STANDALONE AGENT IS
  SAID BY ITS ENTRY, NEVER BY ITS ID: the entry whose `form` is
  `standalone` and whose `target` is the module, as above. An agent of
  the reader's own may be named `<the module's id>-standalone` and
  link the module like any agent: named with `in`, it is called and
  judged like any agent that links the module, and where its copy has
  not the function the words are an agent's (a new version of it
  answers), never the standalone agent's, which tell the reader to
  delete it.
  An interface is called through its default implementor, the one the
  plane binds to it, asked of cernanto/config as the runtime asks it
  for a consumer that names none: the call is that implementor's,
  judged by the same gate, the body's `in` with it, and answered as it
  answers, and an interface
  with no default is refused in the document's words, which name its
  implementors and end there. AN IMPLEMENTOR TAKES A PREPARED CALL AT
  THE INTERFACE'S CONTRACT IT IMPLEMENTS: its entry's `implements`
  carries a stamp whose `id` is the interface and whose `contractHash`
  is the sha256 hex of the interface's contract it was compiled
  against; where the body names `contractHash` and that stamp's
  `contractHash` is not the body's, or the entry carries no stamp for
  the interface, answer the document's 400 for it, in its words, and
  call nothing: the interface was deployed again and its implementor
  still reads the arguments of the contract before. The stamp is read
  off the implementor's entry in the very reading of the plane's agents its own
  gate is passed on, the one whose entry names the package the call is
  made under: an entry read before it may be of a package the implementor
  runs no more. The gate is skipped when the plane's agents
  cannot be read: the call is the named agent's own function then. A
  body that names `in` or `contractHash` is answered the document's 503
  then, in its words for it: a module's function is named from the
  module's entry, and neither can be judged without the plane's agents. Its
  The runtime assigns one `callId`. Pass it unchanged for a stream,
  answer, trace or cancellation. No caller sets it. Apply the same
  entry gate to streams. Refusals before a stream opens keep their
  HTTP status.
- `land` asks the controller once with every target the body names,
  however many there are, so they land together as one landing.
- `ls` answers the controller's listing with the calls each agent's
  copies hold now added to its lines, asked of the copies themselves
  (THE ACTIVE CALLS below).
- `packagePut`: when the packages agent (cernanto/packages) refuses the
  commit because a slice is missing (a removal of the digest moved the
  number its next commit takes while the slices were put), the slices
  are put again and the commit is asked once more.
- `packageFile` answers the bytes of the one entry the query names in
  the package, asked of the packages agent as one entry, run after run
  until the entry is whole, and never as the package whole: the packages
  agent's refusal of a name is the document's 400 in its words, and a
  package or an entry it does not hold is the document's not-found answer.
- `healthz` probes the plane's records by asking config for a setting
  of this agent's own, `probe`; an answer, a value or none, is a
  healthy plane.
- `cancel` asks the language's own cancel for the call named. A
  linked call's id (one with `~`) names the request it ran inside, the
  id before its first `~`: a module's function runs inside another
  agent's call, which is the call a process holds and the one that
  ends. Return `{ok}` with the boolean returned by cancellation.
  Never confirm a cancellation the runtime could not confirm. A cancellation
  of a call whose service is `cernanto/compile` is followed by one controller pass, asked by
  an awaited call that does not wait for the answer (`wait: false`),
  so the pass is on its way before the request answers and outlives
  it, and the compile's verification pair leaves with it.
- `compileProgress` ASKED WITH NO CALL (the query names none) IS THE
  COMPILER'S ANSWER AS IT IS, in every status: the trace agent is asked
  nothing, and a compile that stopped without writing an end reads
  `running` there for as long as its document stands, the compiler's
  own word. Everything that follows is for a read that names the call
  its start answered (the query's `call`), and for no other. Such a
  read hands that call to the compiler with the compile's id; while the
  compiler answers `waiting`, the trace agent is asked whether that
  call is over, and while it answers `running` with no step in its
  answer yet, or with a newest step more than ten seconds old, the
  trace agent is asked the same of THE CALL THE DOCUMENT IS OF, the
  `callId` the compiler's answer names: a document another call claimed
  under the same compile id is that call's, and the end of the call the
  query named says nothing of it. A take carries the query's original
  `attemptId` and `call` as the compiler's `attemptId` and `callId`.
  Never substitute an id from a later answer. Return the attempt id
  on every progress answer that has it. Send `take` only on the final
  ask. ONCE THE CALL ASKED ABOUT IS OVER, THE COMPILER IS ASKED ONCE
  MORE, with the original ids and the query's `take`. That second
  answer is the one judged: a compile writes its end before its call
  ends, so an end it wrote between the two asks stands, and a `done` or
  a `failed` it answers then is answered as it is. A second answer
  still `waiting` is a compile that ended before it wrote anything: the
  read is refused with the compiler's words for an unknown compile, `no
  compile "<compileId>"`. A second answer still `running`, and of the
  same call, is THE COMPILE THAT ENDED WITH ITS CALL, before it wrote an
  end (it was cancelled, or its process stopped); one that names another
  call by then is that call's compile, answered as it is. For the
  compile that ended with its call the answer is that second one, its
  steps as they
  stand, with `status` `failed` and `error` `{kind: 'terminal', message:
  'the compile ended with its call, before it wrote an end'}`, so
  whoever follows the compile stops following. An ordinary read leaves
  the document untouched. Even in this case an explicit take reaches
  the compiler exactly once, on the second ask, before forming the
  failed answer. The compiler alone checks the claim and removes it.
- `authLogin` answers the ask with the request's operator as the one
  who answered it.
- `installDefaults` calls the granted `cernanto/config-defaults`
  function of that name once with the query value the document
  declares (its default when absent) and the body's
  `defaultImplementors` map. Return its counts unchanged. Leave
  validation and conditional writes to that agent. Never log the
  supplied map. Use `fail(error, { fallback: 400 })` for invalid
  choices and preserve the store's retryable failures.
- `assistantCheck` checks a selected coding assistant before it
  becomes the default. Use the same internal streamCall as
  `assistantAsk`, with the request signal and no view options. It
  targets only `cernanto/assistant/<assistant>` in `cernanto/compile`,
  at the platform, calling `oneShot` with the fixed prompt
  `Reply with only the word OK.` and settings `web: false` plus
  `model` only when supplied. Pass the accepted call id and final
  answer or failure through the stream. Never take a prompt, target
  function or workspace from the caller. Do not change any setting.
- `decisionCheck` checks a selected implementor of the decisions before
  it becomes the default. Use the same internal runCall as
  `callAgent`: one call of `decideIf` of
  `cernanto/decision/<decision>`, at the platform, with the context
  `{text: 'The light is on.'}` and the prompt `The light is on.`, its
  result the `answer`. Do not change any setting.
- `assistantView` and `assistantSet` read and write the plane's coding assistant in
  the shape `{assistant, mode}`, without `mode` where there is none: a set writes, one after another and each awaited, the coding assistant's
  own setting `cernanto/assistant/<assistant>/mode` when the body gives a mode,
  through the operator's road of config (`configSet`), and the default of
  the interface `cernanto/assistant`, `cernanto/assistant/default`, to
  `cernanto/assistant/<assistant>` last, so
  a set that fails before the default leaves the previous coding assistant bound
  and a reader never sees a coding assistant bound without its mode; a view reads the default and that coding assistant's mode on the same road
(`configGet`), the coding assistant being the default's last segment, with no `mode` when the coding assistant has none set,
  answering no coding assistant when no default
  stands.
- `configGet`, `configSet` and `configList` are asked as the operator.
  The three operations are secrets' (the document says so), as the
  configuration's asks are, so no record of this agent keeps a key, a
  value or the listing.
- `oauthCallback` redeems the query's `state` through auth for the
  account that pinned it and announces the callback with the code and
  the provider's error, its description when it gives one.

## Streams

A stream tells a request's records as they are made, from the copy
that runs the request, and what is already stored, from the trace
agent. Every stream ends the moment the client goes, which the
operation hears by the request's signal it takes.

A COPY'S STREAM: the copy's record, the plane's record
`copies/<port>/<n>` (a version's copies numbered from 0) read
through cernanto/documents, bound with no name, so the plane binds its
implementor. A request's summary names the copy that runs it as
`copy: {version, copy}`, the version by its port and the copy by
its number, so its record is `copies/<version>/<copy>`, read under
that key as it is. The record names its `address`
`{host, port}` and its `epoch`; the stream is an HTTP POST with the
fetch the language offers to `http://<host>:<port>/stream` (an IPv6
host in brackets), the headers `content-type: application/json`,
`x-cernanto-key` holding the document's key the record was read under
(`copies/<port>/<n>`, which the record itself does not carry) and
`x-cernanto-epoch` its epoch, and the body `{callId}`, a request's id, or `{}` for everything
the copy runs. While the copy serves, it answers newline-delimited
JSON: a first line `{open: true}`, which carries as `traces` what the
traces of the copy's agent stand at (`on`, `debug` or `off`) where the
copy says it, then a line per record the copy made
that is not stored yet, then a line per record as the copy makes it,
and the line `{fact: 'over', callId, status, error?}` when a request is
over; a linked call (an id with `~`) keeps no such line of its own,
and its stream tells the line `{fact: 'ended', callId, status,
error?}` when the latest of the call's runs ends (an earlier run's end
is not told while a later run goes on) and the `over` line of the
request it ran inside (the id before its first `~`). The stream ends when the
copy lets it go. A copy that answers a status other than 2xx, or that
is not reached, offers no stream.

FOLLOWING A REQUEST tells each of its records once, in their order,
with a cursor that only moves forward (a place for each run, as the
trace agent reads one) and the keys of the records already told (the
view module's). Every read of the trace agent asks for the request's
records past the cursor, a page cut by weight read on by its `next`
beside the same cursor; after it, the cursor names for each run the
26th highest place among the records told of that run (counted by
place, whatever order they were told in), and a run with 25 or fewer
told stays as the cursor had it: a batch of the
store on AWS carries 25 records and can show a later record of a run
before an earlier one, so the last 25 of each run are read again and
passed over by their keys. A linked call is followed as a request
is. (1) Read, and tell what is new, until a read brings nothing new.
(2) When the trace agent says the request is over (for a follow that
knows the call's answer, `callAgentStream`'s, only once that answer
came), go to (5): a copy keeps the word that a story is over for a
while and not for good. Otherwise open the stream of the
copy that runs the request, for `callAgentStream` the copy `call` names
at the call's acceptance, opened at once, and for any other follow the
copy its summary names, and hold what it sends, ask the trace agent
once more from the cursor, order the two together with the view module
and tell each whose key was not told, so a request that ran again is
told every end in the order of its runs and every other record as its
first run made it, then tell each held and arriving record whose key
was not told, until the copy's line that says the request is over (its
`over` line; for a linked call, the `over` line of the request it ran
inside or its own `ended` line), or until the copy lets the stream go. (3) When more than 4 MiB of records are held
untold, let the stream go and go back to (1). (4) When no copy answers,
or that copy is not reached, the request is over if
the trace agent says it is over (for a follow that knows the call's
answer, `callAgentStream`'s, only once that answer came), and otherwise
go back to (1) after a pause that doubles from a quarter second to
five seconds. A summary's status is never the word that a request is
over: a request between two attempts reads `ok` or `error` before it
is over, its copy reached or not, and its later attempts are followed
as its first. (5) When the request is over, ask the trace agent from
the cursor one last time once the copy let its stream go or is gone,
tell what is new, and end.

For Git acts and `callAgentStream` with `earlyId=true`, forward the
language call's `assigned` callback immediately as `{assigned: {callId}}`.
Open that stream on assignment without waiting for acceptance.
This is one call. Never resubmit it after announcing its id. Send
a failure after assignment as a stream error. Other streams open at
acceptance. Only once a copy takes the call, tell `{accepted: {callId}}`,
then follow the copy's records, each an
event `{record}` (with `lines` under a view). A copy whose stream's
first line says `traces: 'off'` keeps no record of the request: the
event `{traces: 'off'}` is told, once, the follow ends at that line,
nothing more is read for it, and the stream ends with the answer the
moment `call` answers. The call's answer ends
the follow, whatever its records say and never a summary's status (a
secret's call keeps no records and is never over in them; a call
between two attempts reads `error` and is not over): once `call` answered, the follow goes on
until the request is over (its copy's `over` line, or, while no copy
answers, the trace agent saying it is over), for ten seconds
at most, and for two seconds at most when it has told no record of the
request by the answer (a secret's call keeps none); then it lets the
copy's stream go, reads the trace agent once more and tells what is
new, and the stream ends with the answer, `{result}` with what the
function answered, or `{error: {kind, message}}` with the failure's
kind and words, the document's ErrorEnvelope as it is. Nothing of the
follow outlasts that bound: a pause, a wait or a read of the trace
agent still pending at that moment, the last read among them, is let
go where it stands and its answer, when one comes, is not told, so a
trace agent that is slow or away never withholds the call's answer.

The call stream (`callStream`) asks the trace agent
once for the exact summary. Forward a lookup error, return the usual
404 for an absent call, otherwise tell the summary first. Under
`tree` each child is entered after the
record that made it and followed in its turn, a request met again
entered once; under a view the view module renders the records, and
the conversation's closing lines ride after them.

The agent stream (`callsStream`) merges the streams of the agent's
copies, the copies of its versions WHATEVER A VERSION'S STATUS (a copy
serves, and its start is told, before its version is activated), each
copy's stream for everything it runs, as their lines arrive, each
copy's in its own order. IT LEARNS OF THE AGENT'S COPIES BY BEING TOLD, AS THE DOCUMENT'S
STREAM OF EVERY AGENT'S CALLS LEARNS OF ITS OWN, AND NEVER BY A LOOK
ON A CLOCK: a mark is taken before the
copies that serve are found, and they are found once; for as long as
the client stays one wait is held where the agent stands, after the
mark at first and then after the highest stamp a wait answered, each
wait given five minutes and asked again when it timed out. A copy a
wait answers is the agent's when its port is the port of one of the
agent's versions: the ports are those of the versions the finding at
the opening was answered, and a port met for the first time has the
agent's versions asked for once more, that one time, so that a version
born since is known and a port of another agent that stands beside it
is asked about once and never again. A copy of the agent's is followed by
its record `copies/<port>/<copy>` when its `state` is `live`, it names
an address and it is not followed already. A mark that fails refuses
the request before the stream opens, as that other stream is
refused, and a wait that fails ends the stream,
so that whoever reads it takes it up again. With `since`, it first
tells the agent's records stored at or after that moment (the trace
agent's records of the agent since it, oldest first), each record told
once by its key (the view module's). Each time it begins to follow
copies, at its opening and after a wait's answer alike, once each of
them has answered its first line or ended, as a request's follow waits
for its copy's, it holds what the copies send, reads the stored records
once more for what landed in the meantime and tells those first, then
each held and arriving record whose key was not told, so a record a
copy made before its stream opened is told before the ones after it.
When a copy's stream ends, the stored records are read once more for
what that copy left. Between those moments nothing stored is read and
no copy is looked for: while no copy of the agent serves, the stream
waits to be told of the next one, until the client goes. With
`backlog` and no `since`, it first tells the newest `backlog` of the
agent's stored records (the trace agent's latest records of the agent,
that many, none for zero), oldest first, each told once by its key,
and goes on as a stream with `since` the moment it opened. Under a
view, each record is rendered by the
view module as one record of the agent's live stream, a reply quoting
the request it answers for the life of the stream.

## Selecting agents for ls

Keep the existing listing for no prefix, including an exact agent's
functions, the agents that implement an interface or host a module,
and the unfiltered allNamespaces request. Support the document's new
repeated `prefix` query on `ls`. Use the same prefix validation and
whole path match as `agentMap`. Reject an empty list or invalid prefix
with 400. Alongside prefixes reject a nonempty agent with 400 and
`Choose an agent or one or more prefixes.`, or allNamespaces with 400.
A prefix with no match fails the entire request with 404 and
`no agents under "<prefix>"`. Keep the requested namespace check even
for platform prefixes. Never fall back to the full listing.

With prefixes, ask the controller for the namespace's normal listing
without an agent, once. Include the platform listing once as well
only if a prefix is cernanto or begins cernanto/ and the requested
namespace is not cernanto. Never read all namespaces for a prefix.
Do not call the controller separately for each prefix or each agent.
Keep the single activeCalls reading below. Work out all active counts,
including the sums for interfaces, before selecting the matching
lines. Apply the selection even if the copies could not be listed.
Return the union in listing order, each line once. Keep all its
fields, include no extra function or related-agent lines and no
agent-specific notices for excluded lines. Keep general notices.
Report the earliest totalsSince among selected lines as usageSince,
or sampledAt if none carry totals. Keep the sample metadata and
combine any two listings conservatively for completeness. Change
no other operation.

## The active calls

THE ACTIVE CALLS are the calls every running copy of the plane holds
now, which each copy answers for itself. `ls` asks the copies first
and the controller after, so the calls the listing itself makes
further down the plane are in no count.

Ask `activeCalls()` of cernanto/api/workload once for the
copies' counts. The module reads the plane's live slots and owns
the parallel, bounded workload requests. This agent uses its
answers for the sums below. The streaming connections remain this
agent's own.

Every line of the controller's listing gains four numbers,
`copiesAsked`, `copiesAnswered`, `incomingActive` and
`outgoingActive`, by its `type`:

- A line that is neither a `module` nor an `interface`: its copies are
  the copies whose record's key names one of the line's `ports` as its
  port. `copiesAsked`
  counts the copies asked among them, `copiesAnswered` those of them that answered, and
  the two sums add their answers' `calls` (zero with none). The
  request that asks is itself a call this agent holds: one is taken
  off the `incomingActive` of this agent's own line
  (`cernanto/api`) when the listing carries it, never below zero.
  The listing's own call into `cernanto/api/workload` is also
  in flight when this agent measures itself. When an answering copy
  of this agent reports a positive incoming count for that module,
  subtract one from this agent's line's outgoingActive, once across
  the whole line, floored at zero.
- A `module`: its copies are the copies whose record's key names one
  of the line's `ports` as its port, the copies that link it.
  `copiesAsked` counts the copies asked among them, `copiesAnswered`
  those of them that answered, and the two sums add, over every copy
  that answered, what its answer's `modules` holds under the line's
  `agentId`. On the `cernanto/api/workload` line subtract one
  from the incomingActive sum for the listing's own module call,
  once across the line, floored at zero. Other modules and other
  calls keep their counts.
- An `interface`: each of the four is the sum of that number over the
  lines of its implementors in the listing, computed after theirs; with
  none of them in the listing the line stays as the controller gave
  it. An interface's implementors are the agents its line names under
  `implementors`, each by the fields the controller's contract declares
  for one, and an implementor's line is the line that holds the same
  value under every one of those fields.

For each line that is neither a `module` nor an `interface` with a
copy that did not answer, in the lines' order, the listing's `notices`
gain `<agentId>: <k> of <n> copies did not answer for their active
calls`. When the records cannot be listed, every line stays as the
controller gave it and `notices` gain `the copies could not be
listed: <why>`.

## Tests

Two successful calls to the platform health check with identical
arguments must return distinct, complete call ids. Each id can be
passed directly to cancellation. A finished call answers `{ok:false}`. The call reader looks up that same
id when the agent records traces. The release API has traces off by
default, so a health check may have no stored trace. In that case the
reader must return 404 naming the exact id, without shortening it.
When the controller rejects the value of `ns` in the initial
read, verify that no call is dispatched, including for a platform id.

The API acts on the live plane, so the tests
exercise what changes nothing on it: `describe`, the reads, and the
refusals of the operations, each in the document's status and words.
What the operator keeps on the plane is theirs and secret: no test
asks for a setting or an account or lists them, and no test's words
of a failure carry one.
A call of a function a module has, made with no `in`, starts that
module by itself on the plane the tests run on, so no test makes
one, and no test expects a module started: a module's gate is
exercised by its refusals alone, a function the module has not (the
404, which comes before every other refusal of the gate), and an `in`
that is refused, asked with a function the module's entry lists, read
from `agentContract` when the test runs. The plane's own tier proves the
rest of the surface.

Test the new operations through their exported functions. Read this
API agent's own contract from `agentContract` in the existing call
gate tests. Verify the three distinct response shapes, exact contract
text and no leaked contract in the map or identity. Exercise the
platform namespace, unknown IDs, one agent, overlapping and disjoint
prefixes, an empty match, both selectors together, outside edges,
and a full map without writes. Keep tests independent of operator
data and avoid calling any selected dependency.

Test `ls` with platform agents through the exported function. Cover
one prefix including its exact ID and descendants, overlapping,
repeated and disjoint prefixes, the slash boundary, a missing prefix
among valid ones, both selector forms together and a prefix beside
allNamespaces. Check that an exact focus still gives functions and
that a prefix never adds unrelated lines. Use stable IDs and avoid
assumptions about the operator's agents or live measurements.

For the setup operations exercise these refusals through
the exported functions. Call `assistantCheck` with a well-formed
name of an absent assistant, and `decisionCheck` with one of an absent
implementor, and expect 404 before any model runs.
Call `installDefaults` with a missing interface and expect 400
without writing any choice. A name containing a slash belongs in an
HTTP validation test only. The HTTP reader alone checks the
document's path and query patterns. Keep the existing call gate
tests unchanged. An unavailable first reading does not by itself
refuse an ordinary call without a hash or `in`.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
