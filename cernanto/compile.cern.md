# Compile

Type: job

Uses:
- cernanto/compile/progress
- cernanto/compile/membership
- cernanto/compile/target
- cernanto/compile/test-phase
- cernanto/compile/plan
- cernanto/compile/sessions
- cernanto/compile/verify
- cernanto/compile/package
- cernanto/compile/contract
- cernanto/compile/gates
- cernanto/compile/lanes
- cernanto/assistant
- cernanto/config
- cernanto/machine
- cernanto/naming
- npm:fs-extra

Turn an uploaded workspace of sources into verified, durable agents: the
plane's compiler. A compile is one call of `compile`: the workspace
files land on disk, the plan is settled, and each agent in plan order
goes through its code session and gates, its test session and gates,
its live verification on the plane, its package stored and its
entry answered, every step narrated into the compile's document. The
work on one target is the target module's, over the four phase
modules and the repairs module it links; the workspace's membership
(the entries, the tree's packages, the ladder of granted ids) is the membership module's; the compile's document is the
progress module's; this agent owns the request, the settings, the
coding assistant, the plan, the loop with its cascade, the words of the compile
and the ship after it. `compileProgress` answers a compile's narration and its outcome, and
the language's own cancellation of the call ends a running compile and its
commands. Every request is checked against its contract before
anything is read, written or reached: a request that does not fit is
refused with `the <compile|compile-progress> request does not
fit its contract: <path>: <message>`, one entry per field that does
not fit joined by `; `, and a field the contract does not name is left
alone.

The request carries the workspace and the switches the client
resolved; every setting, tool and contract is read by the call that
needs it, and every path handed to a module is absolute.

## The settings

THE OPERATOR'S SETTINGS come from cernanto/config, read by every call
that needs them, each set with `cernanto config cernanto/compile
<name>=<value>`: `data-folder` (the folder every
compile works under, made absolute against the working folder; when
unset, the folder `compiles` under the plane's root, THE MARK'S
`machine.root`), `doctrine` (a doctrine folder overriding the sessions
module's own), `session-turn-timeout-ms` (a positive number, otherwise
the sessions module's default). The model and the effort a compile's
sessions run on are its coding assistant's own settings, never the
compile's. These are the compile's whole configuration: a workspace
carries no configuration file, the request carries no configuration,
and an agent's retention, recording and effect limits are the
runtime's own rules by kind and namespace.

THE MARK is `cernanto-agent`'s file in this copy's working folder,
`materialized.json`, read with the file system's own read once at the
first call that needs it and kept for the life of the process. It names
the plane's root, the `root` entry of its `machine` object
(`machine.root`; the working folder when the mark cannot be read or
names none), and THE RELEASE'S VERSION, the cernanto version the
release runs as, the `version` of that object's `release` entry
(`machine.release.version`; `0.0.0` when the mark cannot be read or
names none).

THE TOOLS a package's provenance records, read at the start of every
compile: `node` is this process's own version (`process.version`
without its `v`; no command runs for it), `npm` what npm prints for
`--version` (trimmed), run by the command cernanto/machine answers for
that argument, given twenty seconds;
`typescript` is the version the gates module answers for its own
checker; `openapiTypeEngine` the version the lanes module answers for
its own type engine; a command that cannot run or prints nothing, and a
module that cannot answer, each read `unknown`. The workspace tools
a compile runs (npm, tsc) inherit this process's own environment.

THE FAMILY DIGEST, the identity of the compiler's own bytes: the hex
sha256 over this process's own package digest and the digests of its
composition (the os module's own facts: the process's package digest
and the linked modules' digests), sorted and joined by newlines: what
this process runs, whoever compiled it.

THE DEPLOYED ENTRIES, THE DEPLOYED TEXTS and THE TREE PACKAGES are the
membership module's, read for every compile with the request, the settings and
the work folders handed to it; what it holds for the compile (THE
MEMBERSHIP) rides through the whole compile and into the target
module with every agent.

## compileProgress

`compileProgress` answers a compile's narration and its outcome as
the progress module reads it: `{compileId, callId, attemptId?, status, steps,
answer, error}`, the document as it stands, `waiting` for a compile id
no document holds when the request names the call its start answered
(`callId`), the refusal `no compile "<compileId>"` for one asked with
no call. Pass the reader's `callId` and `attemptId` unchanged
to the progress module with `take`. Only the exact ended attempt
the reader saw may be removed. THE DOCUMENT IS THE WHOLE ANSWER, and this
agent keeps no memory of the compiles it runs. A PORT CALL IS
RECOGNIZED BEFORE THE REQUEST IS HELD TO A READER'S SHAPE: a call
whose `context` the progress module recognizes as THE PROGRESS PORT
(the mark `cernanto/compile progress port` with the compile, the
call, the attempt and the subject) carries the compile in its context
and no `compileId` of its own (`compileId` is a reader's field,
required of a reader's request alone); it is served first, as the
progress module serves a port call (a checkpoint, or an event appended
under the claim), and then answers the compile's progress as a
reader's request would.

## The compile

The whole compile is one job run: a failure ends it, and so does a
process that dies mid-compile, as the runtime answers its call,
failed; nothing runs it again, and a compile asked again is a new
call.
Reject a request carrying the retired field `planOnly` before doing
any work. An old client's preview must never run a compile or deploy.
THE REQUEST carries the workspace (`files`, `targets`, `packages`,
`seeds`), the `namespace` the compile is for (`default` when absent)
and the switches `verify` (the live tester runs after the
compile; it means something under `deploy`, since a verified package
needs a live run and a compile alone verifies nothing), `deploy` (the
compiled agents' entries ship inside the plane after the compile, and the answer
waits for their convergence), `newContract` (a target's previous
contract is neither handed to its session as an anchor nor judged: the
session writes the contract from the source; the previous
contract is still read for the change class, so the cascade recompiles
the consumers whose pinned contract breaks in the same run),
`contracts` (a given previous contract per agent id, as a declaration
file's text), `recompile`, `maxLiveCycles`, `cascade`,
`assistant` and `runtimeAssistant`. THE ANSWER is the report `{protocol: 0,
namespace, status, issues, agents, entries}`, its `namespace` the
compile's, and, under `deploy`, `shipped`.

THE COMPILE'S NAMESPACE. A compile is for one namespace of the plane:
every agent it ships lands there, and what it reads of the plane is
that namespace's agents and the platform's. EVERY ID IN A COMPILE IS
THE WORKSPACE'S, an agent's id as its source and its package carry it:
its targets, its plan, its reports, its entries and its notes name no
namespace, and a package is the same bytes in every namespace. The
namespace is handed to the membership at its making and rides in the
request the target module is handed; and the reaches this agent makes
itself through the verify module, the ship after the compile, the wait
for the shipped agents, the held ship and the removal of its pair, are
each handed it. A request whose namespace is no namespace's name does
not fit its contract.

1. THE ATTEMPT. The call id identifies the compile; the attempt is a
   random token this body mints at its start, its identity in the
   document and in every folder it names. THE DOCUMENT COMES FIRST:
   the attempt claims the progress document through the progress
   module before it reads the settings, the tools, the agents' entries or
   anything else that can fail, so a compile that cannot begin (a
   missing setting, a machine that does not answer) ends its document
   `failed` in that failure's own words, and whoever follows the
   compile reads them there. The progress module keeps the document
   (`doc:compile/progress/<compileId>`: the call and attempt ids, the
   status, the seeds, the steps, the rounds, the answer or the error)
   and its claim. Claim the document once. A new call starts fresh,
   even if it uses an earlier compile id. Every later write goes
   under this attempt's claim, and a
   write under a lost claim is refused with `this attempt no longer
   owns the compile progress`. The claim is read at every checkpoint
   and before every narrated step. The final status write checks
   ownership alone, and where the attempt could not write it (its
   calls refused once cancelled, its process gone) the document stays
   as the attempt left it, `running`, for whoever started the compile
   to read beside the call's fate. A failure ends the call, rethrown
   with its classification.
2. THE NARRATION: every event of the compile (this agent's own and the
   phase modules' through the port) is appended by the progress module
   under the claim, one sequence for the whole compile, each with the
   real `attemptId`, its `seq` and its ISO `at`, the event's optional
   fields riding verbatim (`subject`, `step`, `state`, `detail`, `ok`,
   nonnegative `durationMs`, code/test `attempt`, `failures`, `result`,
   `verification`, `waitingFor`, `tests`, `package` and `usage`).
3. THE WORK FOLDER is `<dataFolder>/work/<the call id sanitized>/<the
   attempt token sanitized>` (sanitized: every character outside
   letters, digits, `.`, `_` and `-` replaced by `-`); each attempt
   removes its own scratch, and its own alone, in its finally block.
   The uploaded files land under `<work>/agents` (a path that starts
   with `/`, contains a `..` segment or a backslash is refused with
   `not a workspace-relative path: <path>`, a contract violation; the
   contents base64 decoded); module inputs under `<work>/inputs`; the
   compile root, where each target's folder lives, is
   `<work>/compiles`. Resume seeds are immutable once published: write
   them below `<dataFolder>/seeds/<the call id sanitized>/<the attempt
   token sanitized>/<a random id>` and publish the completed root by
   compare-and-set through the progress module. These roots are
   private to this call.
4. THE CODING ASSISTANT: the compile's coding assistant is resolved once, in this order:
   the request's `assistant` (a coding assistant's name, a name of one
   segment, the implementor `cernanto/assistant/<assistant>`), else the
   coding assistants' interface's default as the configuration agent
   answers it, `cernanto/assistant/default` (what `cernanto dev` writes on
   a laptop after its login discovery and the operator on a server), read
   fresh for every compile. A CODING ASSISTANT IS TOLD BY ITS TYPE, never
   by a list of names: the agent so named is the compile's coding
   assistant when it is among the plane's deployed implementors of
   `cernanto/assistant`, as the membership module reads them from the
   entries' `implements` stamps (THE DEPLOYED ENTRIES below); the rehearsal
   coding assistant a test plane compiles on, `cernanto/assistant/fake`,
   is one of them like any other. WHEN NO ENTRIES COULD BE READ (every
   read of a plane holds the platform's own agents, so a read with none
   is the plane's view missing, a controller mid-change), the type cannot
   be told and the binding stands by the name it gives, its agent the
   compile's coding assistant, so a plane mid-change still compiles on
   the coding assistant it binds; a request's name stands the same way. The id so resolved is
   the one bound, by name, through the coding assistants' interface for every
   session the compile opens and resumes, so a binding changed
   mid-compile moves no session. With none, THE COMPILE HAS NO
   CODING ASSISTANT AND GOES ON: a plane with no coding assistant connected still answers
   what opens no session (a current target, a refreshed one). A compile
   with no coding assistant opens no session and asks no judgment: a target that
   would need a session fails with zero attempts, like any failed
   target, as `<id>: no coding assistant: on a laptop, cernanto dev signs in
   with this machine's login of a coding assistant; on a server, cernanto
   config cernanto/assistant default=<the coding assistant's agent id> and
   its key with cernanto config`, and the missing coding assistant is a
   failure of that target alone, and the compile as a whole goes on. A
   name the request gives that is no deployed implementor of
   `cernanto/assistant` is noted once, at the plan, as `<the name> is no
   coding assistant on this plane: cernanto config cernanto/assistant
   default=<the agent id of an implementor of cernanto/assistant>`, and
   the compile then has no coding assistant. THE COMPILE NAMES NO MODEL AND NO EFFORT:
   every session this compile opens, the code session, the tester's, the
   fix sessions, and every judgment it asks (the change plan, the
   contract fit, triage, an api's onboarding) runs on its coding
   assistant's own model and effort for a session, which the coding
   assistant reads from its own settings and its own coding default, so
   a switch of coding assistant never carries another's model. The
   coding assistant and the sessions road are handed by this agent to the
   membership and target modules as THE JUDGE SETTINGS (the coding
   assistant, the sessions road `{dataDir: <dataFolder>/sessions,
   turnTimeoutMs?}`, and no model or effort) and by them to the phases
   and the judge module with each ask; no judgment picks a model of its
   own. With no coding assistant the phases are handed the `fake`
   one with the sessions road and no model or effort, and nothing
   is chosen or narrated.
5. THE DEPLOYED ENTRIES: the membership module's, read with the request,
   the settings, the work folders and the judge settings handed to it,
   read before the coding assistant is resolved: a read that fails for a
   passing reason reads as no entries, as that module says, and a
   refusal in the plane's own words (a failure of the kind `terminal`,
   a namespace the plane does not have among them) is the compile's
   failure itself, thrown in those words before anything is planned; the deployed agents are their ids
   with their `uses`. The prelude timings (the coding assistant's read, the entries'
   read, in milliseconds) ride into the plan line's account. THE TREE
   PACKAGES the request names are the membership module's too, held
   by id as digests and read for the ids in the compile's scope once
   the scope is known (below); an id whose package failed (a rename)
   is a failure the membership module remembers and the loop reports
   when the agent's turn comes.
6. THE PREVIOUS CONTRACT of an agent, its saved tester and its previous
   pins are the membership module's ladders, read on demand by the
   target module for every agent.
7. THE LOOP (the next section) runs with THE COMPILE the target module
   is handed with every agent: the request, the settings, the judge
   settings, the coding assistant (or none), the tools, the family digest, the
   doctrine, the pins, the work folders (the agents root, the inputs,
   the compile root, the private per-attempt seed root), the progress
   claim (the compile id, the call and the attempt) with THE PROGRESS
   PORT, the record the phase modules call BY NAME: `agentId` this
   agent's id, `checkpoint` and `record` both the NAME of this agent's
   `compileProgress` function (the text `compileProgress`), and
   `context` the mark `cernanto/compile progress port` with the
   compile, the call, the attempt and the target as its subject, made
   for each target; and the two functions of this agent's own the
   target module takes in process (the checkpoint, the claim's, and
   the record), THE MEMBERSHIP, the plan's order, the
   targets, the cascade (`request.cascade`, true when absent), the
   recompile flag, handed to the change module's code-origin ladder
   for the agents the request names as targets alone (each of them
   written from its source, its previous compile and resume
   seed set aside) and off for an agent in the scope as a dependency
   alone, which takes the ladder as any compile's dependency does,
   taken as it is when its package is current, so a recompile of one agent
   leaves its dependencies as they are; the
   coding assistant the plane runs (`request.runtimeAssistant` when
   supplied, otherwise the configured `cernanto/assistant/default`,
   independently of any assistant selected for compilation). A search
   grant needs a runtime binding. Pass `unconfigured` to the source
   gates when none is bound, or the unrecognized runtime name for a
   known non-implementor. A bound implementor passes as before. Reuse
   the default lookup when it was already made. When the compile
   assistant is explicit, look up the default only for a workspace
   granting search that has no explicit runtime assistant. Preserve
   the existing fallback when the entries cannot be read. Then the doctrine's version and the release's, the live verify
   (`verify` under `deploy`, `maxLiveCycles` as the cycle cap), the
   compile's checkpoint, THE AUTH CONTRACT (the `cernanto/auth`
   contract, read before each target through the membership module's
   precedence: this compile's compiled contract of it, else the
   package held for it in the workspace, else the deployed entry's text;
   none when there is no such agent) and THE
   DOCTRINE FOLDER (`doctrine` when set, else the sessions
   module's own), so the target's sessions read the doctrine the
   provenance records.
8. THE RESPONSE: for every agent report of the loop with status `compiled` or
   `current`, including
   completed agents preceding a later target's failure, the entry the
   target module composed for it (THE ENTRY OF A REPORT: the package
   module's entry for THE PACKAGE THE PLANE RUNS FOR IT, with its stamp
   and its tester digest; a refreshed agent's the one its own package
   answered) and its `package`, the package handed back for the client
   to write beside the source (the stamped package of a report verified
   live, the respun package of a refreshed agent, the package written
   from its inputs otherwise, each stored at the agent's end as the
   target module writes it). The report's `liveCycles` is the number
   of live repair cycles this compile ran for the agent: the rounds
   the progress module recorded for it under this compile's claim,
   less one, since the first round is no repair; set when above zero
   and absent otherwise. A package that could not be handed back
   leaves `package` absent and the agent's entry out, the agent's status
   as it was. The done record: progress `done` end with `compile
   complete` (ok) when the status is ok and no agent is waiting;
   `compile incomplete: verification is waiting for you` (not
   ok) when an agent's verification is waiting; `compile failed: the
   sources did not pass the gates` for a source-gate failure; `compile
   failed` otherwise (not ok). THE HELD SHIP goes after it: a final
   ship of this compile's own agent (the id this process serves) would
   roll the process the compile runs in, so the target module holds it
   (`holdFinalShip` to the live cycle; the refreshed and the
   current-from-the-tree roads hold theirs the same way), the entry
   composed and not shipped, THE ROUND'S PAIR LEFT STANDING (its entries
   name the package until the held entry does, and the packages agent lets a
   package go the moment nothing names it), and once the done record
   is written the held entry's package is fetched from the packages agent into
   `<work>/inputs/held/<the digest sanitized>.cern` (a packages agent that holds
   none fails the ship with `the package <digest> is not in the plane
   store`) and stored again through the package module (the packages agent's
   put is idempotent), the held entry is shipped through the verify
   module's ship, the pair removed right after it and its round marked
   shipped in the document, a failure a `ship` note on the target (not
   ok), `the final ship failed: <message>`, the done record standing
   as written. Return the issues, agent reports and entries through the
   compile contract. The report
   (`{status, issues, agents}`) is written as `report.json`, two-space
   JSON and a newline, under the compile root before the done record.
9. A failure that escapes the loop is recorded first, as a `retry`
   note (not ok), `the compile failed: <reason>`; then it is rethrown
   as it is. It ends the document `failed` with the failure's kind
   (`terminal` when it has none) and words as the document's error,
   ownership checked first; a recording or ending the claim refuses is
   left at that. The attempt removes its own work folder in finally,
   and an aborted or superseded attempt changes nothing of the
   application progress. A compile that ends with a report ends its
   document `done` with the report as its answer when the status is
   `ok`, and `failed` with the report as its answer and the error
   `{kind: <the status>, message: <'compile failed: the sources did not
   pass the gates' for a source-gate failure, else 'compile failed'>}`
   otherwise.

## The loop: the workspace and the plan

THE CHECKPOINT: between steps (before a session, a deploy, a run, and
where this source says so) the loop checks its application
progress claim; a cancelled compile's attempt is ended by the runtime,
and one that learns of its cancellation fails with the words `the
compile was cancelled by the operator`, and an agent failing with
exactly those words is reported with them and nothing more.

1. THE WORKSPACE is the membership module's, and THE MEMBERSHIP it
   keeps is handed to the target module as the membership module
   answered it, nothing added: THE FOREIGN SOURCES joined
   first, every candidate parsed and the workspace resolved through
   the plan module into `<compile root>/inputs/plan/workspace.json`,
   the workspace the loop reads, the parse failures kept for the
   gates, THE REGISTRY NEEDS of the compile's scope landed through the
   controller, and each note it has to say (`<id>: using the package in
   the tree`, the tree packages' notes, the landings' notes) recorded
   as the membership module answers it.
2. THE DOCTRINE is the sessions module's doctrine over
   `doctrine` when set, else its own folder; THE PINS are the
   plan module's empty pins with the doctrine version: a compile
   starts with no pin of the world and takes each agent's from its
   previous compile (the target module folds them in before prepare).
3. THE MEMBERSHIP LADDER is the membership module's, run after the
   workspace: each granted id the workspace does not
   hold resolved from its deployed entry (an interface's family Tests
   remembered) or the
   running contract, each resolution noted (`plan`) in the module's
   words, and the ids it resolved answered as the remote agents for
   the gates.
4. THE DEPLOYED TEXTS and THE DEPLOYED IMPLEMENTORS (every interface id
   any deployed entry's `implements` stamps name, each to those entries'
   ids sorted; nothing when no entries were read) are the membership
   module's, read off the ladder's entries once.
5. THE SOURCE GATES: the plan module's source gates over the workspace,
   with the coding assistant the plane runs, the ids the ladder resolved as the remote
   agents, each deployed entry's id to its uses as the remote uses (when
   entries were read), and the ids of the held foreign packages as the
   installed agents; THE SCOPE is the plan module's compile scope over
   the workspace, the targets, the cascade and the deployed agents;
   the issues kept are those with no agent id or an agent id in the
   scope. A target the workspace does not hold adds the issue `CE106`
   (an error, agentId the target): `no source for "<target>" under the
   agents root (looked for <target>.cern.md, or agent.cern.md inside
   <target>/)` with the hint `did you mean "<closest>"?` when the plan
   module's closest id finds one. Any error among the issues ends the
   compile: the report `{status: 'source-gate-failure', issues, agents:
   []}` is written and answered, the done record `compile failed: the
   sources did not pass the gates` (not ok). Then THE TREE PACKAGES of
   the scope are read by the membership module (the targets first, the
   modules linked into them transitively).
6. THE PLAN: with the cascade on, check for changed inherited Tests.
   Keep this one small local block immediately before planCompile.
   Start the plan ids with a Set of the original targets. Visit once
   the deployed implementors of the explicitly targeted interfaces in
   scope. Skip already named ids, workers and sources no longer
   implementing that target. Protect drafts: the implementor and
   each of its other untargeted workspace interfaces must match
   their deployed source hashes. Compare the SHA256 of the uploaded
   `<id>.cern.md` bytes in the request with the entry's sourceHash.
   Ask the membership's existing savedTester for each such member.
   It reads the held tester or the deployed one when no package was
   uploaded. The savedTesters cache alone can be empty at this point.
   Missing evidence never adds an id. For its previousTests compare the
   testsSectionHash (or hash its testsSection) with the SHA256 of
   describeTester's testsSection, absence equal on both sides.
   Supply the family in source order, workspace Tests authoritative
   even when absent, otherwise the installed family Tests. Only a
   difference adds the id. Use the existing maps and grants directly,
   using the same tester lookup as the target. Keep the request targets
   and contract cascade unchanged. The plan over these ids is handed
   THE DEPLOYED IMPLEMENTORS and, as its defaults, the membership's
   `defaults`, the plane's default implementor of each interface the
   workspace implements, which the membership module read with the
   workspace; a cycle answers the report `{status:
   'source-gate-failure', issues: [{code: 'CE140', severity: 'error',
   agentId: <the cycle's first id, or ''>, message: 'the Uses graph
   has a cycle: <the ids joined by " -> ">'}], agents: []}`, written
   and answered with the same done record. The seconds before the plan
   are accounted: the prelude timings plus the milliseconds the
   workspace took; when they add up to 1500 or more, the note (`plan`)
   `prepared in <total, one decimal>s: <name> <seconds, one decimal>s,
   ...` over the phases of 100 ms or more (`assistant`, `entries`,
   `workspace`; its own note, apart from the plan line's text); then
   the plan line, progress `plan` end: `<n> agent` (`agents` above
   one) `: <the plan's order joined by ", ">` (ok).
7. SERVED ENTRIES (skipped when no entries were read; a recompile skips
   nothing here, its flag reaching the named targets alone): the
   membership module's served entries over the plan's order, the targets
   excluded, before the loop starts, so an unchanged agent whose
   dependencies' contracts held is current with zero usage.
8. THE CASCADE of a contract change of an id: for each consumer (the
   plan module's consumers over the shape) not already queued or
   compiled that is a target or a deployed agent, a sub-plan (the
   compile plan with that consumer as the target, handed THE
   DEPLOYED IMPLEMENTORS and the membership's `defaults` as THE PLAN
   was; a cycle answers the failure
   `the cascade to "<consumer>" hits a Uses cycle: <the rest of the
   cycle joined by " -> ">`), whose order's steps not queued or
   compiled are appended to the queue, the SERVED ENTRIES rule above read
   over them first, in the sub-plan's order and with the entries served
   so far, the consumer itself excluded from it, so a step it serves
   is current as any served entry is, with zero usage, and only the rest
   are recompiled: an agent whose source is unchanged and whose
   dependencies' contracts held is served for a consumer below it,
   and the consumer itself is always recompiled, the changed id being
   a target; the ids recompiled are noted (`cascade` note, the changed
   id its subject): `the contract broke; recompiling consumers:
   <ids>` for a change of any type but an interface, `the interface
   changed; recompiling its implementors and consumers: <ids>` for an
   interface; a cascade that adds nothing notes nothing. A change
   RIPPLES when it is breaking (any type) or compatible for an
   INTERFACE.

## The loop: the agents

The queue starts in plan order. Each agent of the queue, in turn,
after a checkpoint, is run by the target module with THE COMPILE, its
id, its position (from one) and the queue's length: the target module
begins and ends the agent's progress, reports an id a tree package
failed, skips an id without a parsed source, caches a served entry, and
takes every other agent through its phases to its report, its entry and
its package; this agent keeps the report among the compile's, the entry
among the compile's entries, the issues it added among the compile's
issues, and a held ship's entry for the end of the compile. A failed
report ends the loop (the queue left where it stood); a compiled
report whose contract change ripples, when the cascade is on, runs
THE CASCADE, a cascade's failure failing that agent with its words
(progress `agent` end, not ok, result `failed`). The contract maps
follow the compile through the membership module, so a target still
to compile resolves against the contracts this compile wrote.

## The end of the compile

The job has a single attempt. Neither a failure nor process death
starts another. Ignore seed roots returned when claiming progress
and pass an empty `resumeSeedRoots` to the target module. Only the
request's explicit input seeds supply given code. Keep publishing the
completed roots for the current call. In finally remove this call's
own seed and work directories on both success and failure. A process
that dies before cleanup can leave scratch behind. A new compile
does not depend on it.

THE SHIP AFTER THE COMPILE: under `deploy`, once every agent ended and
the compile's status is `ok`, the report's entries that carry a digest
ship through the verify module's ship into the agents record (this compile's
own agent's entry left to THE HELD SHIP), an entry without a verified stamp
whose digest equals the plane's deployed entry of the same agent
keeping that entry's stamp (the bytes the plane verified before). The
plane rolls the shipped versions on its own passes, and a call for
one waits in the stream until it serves; the ship then waits for them
through the verify module's wait for active agents, two minutes at
most, over the shipped agents that run (a service, a task, a job or a
worker), each with the digest its entry shipped, so the deploy's done
means the new version takes the next call: the older version stops
taking calls the moment the newer one is active. The report's
`shipped` is `{agents, converged, notes}`: `converged` true when every
one was active in time, else false with a note per agent still
pending, `<id> is still rolling: <its words from the wait>`. A live
cycle that already shipped an agent's real bytes on green ships them
again all the same: the ship is an idempotent merge. Without
`deploy`, nothing ships and `shipped` is absent. The report `{status:
'ok', issues, agents}` is written (as `report.json`, two-space JSON
and a newline, under the compile root) and answered. A compile ended
by an agent's failure writes and answers `{status: 'compile-failure',
issues, agents}` with every report so far, the queue left where it
stood.

## Tests

A compile is proven by compiling for real, on the plane the tests run
on. THE CASCADE UNDER A NEW CONTRACT is proven with two sources, a
module `proof/pair-base` (one function answering a fixed word) and a
task `proof/pair-caller` that uses it (its one function answers the
base's word): a first compile of both; then a second compile of the base
alone under `newContract` with a source that renames the function, the
first compile's entries handed as the deployed entries: the report's agents
name the caller as recompiled in the same run (`the contract broke;
recompiling consumers`), and its package pins the base's new
contract. AN IMPLEMENTED INTERFACE KEEPS ITS CONTRACT is proven with
an interface `proof/face` (one function) and a task `proof/face-keeper`
whose source implements it: a first compile of both; then a compile of
the interface alone with a sentence of its source reworded and its
function unchanged, the first compile's entries handed as the deployed
entries: the interface's package carries the first compile's contract
byte for byte and its provenance says the contract was `kept`; the
same compile
under `newContract` with a source that renames the function writes the
new contract. AN INTERFACE THAT STANDS IS CURRENT, proven with the
same interface: a compile of `proof/face` alone, its source as first
compiled, naming its first compile's package for it (the request's
`packages`), answers it `current` with the detail `current from the
tree (<the first 10 characters of that package's digest after
"sha256:">)` and that same `package`. The other proofs: `compile` with a workspace of ONE source (`proof/hello.cern.md`, a
service by its `Type: service` line, whose one function answers a
fixed greeting), the request's
files base64, a fresh `compileId`, neither `verify` nor `deploy` and `cascade` off, on
the plane's own coding assistant; the test asserts the response's `status` is
`ok`, one agent report with status `compiled` and a `digest`,
one entry whose `agentId` is the target and whose `contract` names the
function, and no issues. A second compile of the same workspace with a
new compile id compiles the agent again (the compiler keeps no cache of
its own: an agent answers `current on the plane` only once a compile
shipped it). Every compiled report
names a `package` digest the packages agent answers, a `.cern` the package
module's reader accepts, naming the agent; a third compile naming that
package for the target on a plane that never saw the agent, with the
source unchanged, re-gates the package's files with no session, its
tests reused as they were written, and answers the agent `compiled`
with an entry carrying that package's digest. A PACKAGE WITH NOTHING TO
WRITE FOR COMES BACK AS IT WAS, proven by that third compile: its
report's `package` is the first compile's `package`, the digest the
request named, digest for digest.
A compile of a workspace of two sources,
`proof/hello.cern.md` and `proof/caller.cern.md` (a task that
answers the greeting proof/hello gives it, `proof/hello` on its
`Uses:` line and no `Type:` line), targeting `proof/caller`, is
successful with status `ok`, and `compileProgress` of that compile
holds `plan` notes whose subject is `proof/caller` and whose details
are `reads a task` and `reads Uses: proof/hello`, `plan` notes whose subject is
`proof/hello` and whose details are `reads a service, from the Type:
label`, and the `plan` step's end names `proof/hello` before
`proof/caller`.
`compileProgress` of the first compile answers `done`, steps
whose first is the `plan` step and whose last is the `done` step
reading `compile complete`, and the compile's own answer; asked with `take`
and the call and attempt ids of that answer
it answers once more, and a further ask is refused with `no compile
"<compileId>"`. A cancel uses the platform's ordinary cancellation
operation and stops the compile's commands: the test starts a compile
with the os module's `call`, asked not to wait (`wait: false`), reads
the compile's progress until it says `running`, cancels the compile by the
`callId` that start answered, asserts the cancellation answered that
it reached the compile (`true`), and reads its progress once more: it
still says `running` with the steps it reached, since the compiler
keeps no memory and writes no end it did not reach, and the call's own
end is the plane's word to whoever started it. Asked with `take` and
that answer's call and attempt ids once the call is over, the
document is answered once more and a further ask is refused with `no
compile "<compileId>"`. While that compile still runs, before its
cancellation, `compileProgress` of a fresh compile id no document
holds, asked with the running compile's `callId`, answers `waiting`
with no steps; asked with no call, it is refused with `no compile
"<compileId>"`.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
