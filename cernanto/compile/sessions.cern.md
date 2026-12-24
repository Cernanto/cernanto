# Compile Sessions

Type: module

Uses:
- cernanto/assistant
- cernanto/compile/contract
- cernanto/compile/npm
- npm:execa
- npm:fs-extra
- file:sessions/doctrine/

Run the compiler's conversations with the coding assistant. Load the
doctrine (the charters, the shapes, the language, the prompts and the
fix turns, one versioned folder that ships with this module), compose
the code session's and the test session's first prompts from the
doctrine's paragraphs and the compile's data, open and resume compile
sessions on the plane's coding assistant through the coding assistants' interface, keep
each session's transcript, and word the fix turns and a turn's usage.
Answer one turn or one prompt at a time; the compiler runs the loops.
Every path and every clock is handed in; the doctrine is the granted
folder.

## The doctrine

The doctrine folder holds thirteen files: `session-code.md` and
`session-tester.md` (the two session charters), `language.md` (the
platform language both sessions receive), `shape-service.md`,
`shape-task.md`, `shape-job.md`, `shape-worker.md`, `shape-module.md`,
`shape-interface.md`, `shape-loop.md` (one agent shape each), and three files of named
sections, `prompt-code.md`, `prompt-tester.md` and `prompt-fix.md`.
Every file is read as utf8 and TRIMMED. `doctrineRoot` answers the
module's own doctrine folder (the granted folder's path, the folder
that holds `language.md`). `loadDoctrine` takes a folder, the module's
own when none is given, and answers the assembled doctrine:

1. `version` is THE DOCTRINE'S OWN IDENTITY, read from its bytes and
   kept by no hand: the first twelve hex characters of the sha256 over
   the thirteen files in file-name order, each as its name, a newline,
   its trimmed text and a newline; no file of the folder states a
   version, and two folders with the same texts have the same version.
2. The code session text of a type is `session-code.md` with its ONE
   occurrence of the slot `<!-- agent-shape -->` replaced by the
   type's `shape-<type>.md`, then `\n\n`, then `language.md`; a charter
   without the slot fails with `session-code.md is missing the
   <!-- agent-shape --> slot`. `codeSessions` holds the seven texts by
   type (`service`, `task`, `job`, `worker`, `module`, `interface`,
   `loop`).
3. `testSession` is `session-tester.md`, `\n\n`, `language.md`.
4. `prompts.code`, `prompts.tester` and `prompts.fix` are the
   SECTIONS of `prompt-code.md`, `prompt-tester.md` and
   `prompt-fix.md`, each checked for its slots (below): a missing
   section fails with `<file> is missing the prompt section "<name>"`.

READING SECTIONS (`readSections`): a line matching `^## ([a-z0-9-]+)\s*$`
opens the section it names; every following line belongs to it until
the next heading; text before the first heading is nobody's. A
section's body is UNWRAPPED: its lines trimmed, blank lines splitting
paragraphs (a run of blank lines is one split, blank lines before the
first paragraph make none), each paragraph its lines joined by single
spaces, then the markdown escapes read back (a backslash before any of
`\ * _ # < > [ ] ( ) \`` becomes the character alone), and the
paragraphs joined by `\n\n`.

THE SLOTS each prompt file must carry, in this order:
- `prompt-code.md`: `interface-opening`, `loop-opening`, `agent-opening`,
  `specification`, `implements-one`, `implements-many`,
  `implements-loop`, `implements-document`,
  `implements-document-loop`,
  `dependency-contracts`, `dependency-contract`, `granted-interfaces`,
  `granted-interface`, `mcp`, `openapi`, `openapi-auth`, `npm`,
  `npm-entries`, `npm-entry`, `npm-entry-truncated`, `npm-entry-root`,
  `npm-entry-subpaths`, `npm-declaration-map`,
  `npm-declaration-map-more`, `npm-typeless-one`, `npm-typeless-many`,
  `assets`, `ambient-surface`, `os-surface`, `preserve-contract`,
  `anchor-contract`, `new-contract`, `amend-opening`, `previous-compile`,
  `specification-diff`, `specification-diff-large`,
  `dependency-changes`, `change-plan`, `gate-failures`,
  `seed-verified`, `seed-unverified`, `seed-worker`;
- `prompt-tester.md`: `write-opening`, `update-opening`,
  `changed-tests-section`, `before`, `now`, `no-section-before`,
  `no-section-now`, `changed-specification`, `changed-contract`,
  `current-contract-follows`,
  `reused-failure`, `granted-modules`, `no-judgment`,
  `granted-contract`, `specification`, `tests`, `derived-tests`,
  `contract`, `npm-typeless-one`, `npm-typeless-many`,
  `mocks-opening`, `mock`, `implementors`, `live-edges`;
- `prompt-fix.md`: `gate-failed`, `code-gates`, `tests-gates`, `heal`,
  `heal-what-code`, `heal-what-tests`, `reused-tests-checks`,
  `type-check-triage-code`, `contract-corrected`, `live-code`,
  `live-tests`, `evidence-tester`, `evidence-agent`, `timeout-run`,
  `timeout-ask`;

FILLING (`fill`): a section's text with every `{{name}}` (letters
only) replaced by the value of that name; strict on both sides: a
section the doctrine lacks fails with `the doctrine has no prompt
section "<name>"`, a slot the values do not fill with `the prompt
section "<name>" needs a value for "<slot>"`, a value no slot takes
with `the prompt section "<name>" has no slot "<value name>"`.

## The code session's first prompt

`codeSessionPrompt` composes sections from the doctrine's code
prompts (`say(<name>, <values>)` below fills them) and joins the
sections by `\n\n`, in this order:

1. For an interface `say('interface-opening', {agentId})`, for a loop
   `say('loop-opening', {agentId})`, else when
   an `amend` is given `say('amend-opening', {agentId, type,
   previousDir})`, else `say('agent-opening', {agentId, type})`; then
   `say('specification')`; then the source's prose. A LOOP'S PROMPT
   CARRIES NOTHING OF WHAT THE SOURCE USES: its session writes
   declarations alone, so steps 3 to 9 below compose nothing for a
   loop, whatever is given, and its prompt is this step, step 2 and
   steps 10 to 12.
2. When the agent implements interfaces (the contracts given by id, in
   the order given): `say('implements-one')` for exactly one, else
   `say('implements-many')`; then per interface `<id>:` newline and
   the contract fenced as ` ```ts ... ``` `. An id starting with
   `openapi:` is an implemented document: for it
   `say('implements-document', {target: <the id's rest>, name: <the
   document's module name, given with the contracts as
   `documentName`>})` stands in place of the one or many section (the
   other interfaces, when any, keep theirs), and its contract follows
   fenced the same way. IN AN AMEND, A LONG DOCUMENT'S CONTRACT STAYS
   IN THE WORKSPACE: when an `amend` is given and the document's
   contract is longer than 32768 characters, its fence is left out and
   a newline and `say('document-contract-in-workspace', {name})` follow
   the section's words in its place, since the previous compile's code
   carries every operation and the workspace holds the types. FOR A
   LOOP, whose workspace holds no module to import from, the one or
   many section is followed, as part of the same section, by a space
   and `say('implements-loop')`; an implemented document's section is
   `say('implements-document-loop', {target})` in place of
   `implements-document`; and a document's contract is fenced whatever
   its length.
3. The dependency contracts whose id is NOT among the interface
   dependencies, in the order given, when any: `say('dependency-
   contracts')`, then per contract ONE section: `say('dependency-
   contract', {agentId, file: <the agent's stub file name>})`, a
   newline, the contract's exports index line (the contract module's:
   it ends with a newline of its own, or is empty), then IMMEDIATELY
   the contract fenced (` ```ts\n<contract>\n``` `; nothing stands
   between the index line and the fence, so with an empty index line
   the fence follows the label's newline directly).
4. The dependency contracts whose id IS among the interface
   dependencies, when any: `say('granted-interfaces')`, then per
   interface `say('granted-interface', {agentId, accessor: <the
   interface accessor name>, file: <the stub file name>})`, newline,
   the contract fenced.
5. When mcp modules are given and not empty: `say('mcp', {modules:
   <each "<module> (from <url>)", joined by ", ">})`.
6. When openapi modules are given and not empty: `say('openapi',
   {modules: ...the same})` followed, for each module with an `auth`,
   by a space and `say('openapi-auth', {module, auth})`, all as one
   section.
7. The npm packages the source grants (`npm:` grants, in order), when
   any: the entry declaration of each (the npm module's, per package
   under the workspace; a package without one is skipped);
   `say('npm', {packages})` when no entry was found, else
   `say('npm-entries', {packages})` (the packages joined by `, `);
   then per entry `\n\n` and `say('npm-entry', {name, path, notes})`
   where `notes` = `say('npm-entry-truncated')` when the entry is
   truncated (else nothing) followed by `say('npm-entry-root')` when
   it has no subpaths, else `say('npm-entry-subpaths', {subpaths:
   <joined by ", ">})`; then newline and the entry's text fenced; then
   the DECLARATION MAP: nothing when the entry reaches no other file,
   else newline, `say('npm-declaration-map', {name})`, newline, one
   line per file `- <path> (<its bytes as whole KB, at least 1> KB):
   <the first sixteen exports as the npm module lists them, each
   `<name>@<line>`, joined by ", ", then ", +<n> more" when there are
   more; "no exports" when none>`, joined by newlines,
   then newline and `say('npm-declaration-map-more')` when the entry
   has more files than listed; then, when typeless packages are given
   and not empty, a space and `say('npm-typeless-one'|'npm-typeless-
   many', {packages: <joined by ", ">})`; all of step 7 as ONE section
   (its parts concatenated without separators).
8. When assets are given and not empty: `say('assets', {dir: <the
   contract module's assets directory name>, grants: <the asset
   grants described>, reader: 'the code'})`.
9. The ambient surface: when `<workspace>/.cern/platform.d.ts` exists
   and its trimmed text is not empty, `say('ambient-surface')`, newline,
   the TRIMMED text fenced as ts (` ```ts\n<text>\n``` `). Then the
   os surface the same way from `<workspace>/src/os.d.ts` with
   `say('os-surface')`.
10. When a contract to preserve is given: `say('preserve-contract')`,
    then its anchor rendering (the contract module's) fenced; when an
    anchor contract is given: `say('anchor-contract')` and its anchor
    rendering fenced; when a new contract is asked (the input's
    `newContract` true, neither a preserved nor an anchor contract
    given): `say('new-contract')`, so the ask stands before the amend
    sections that follow. A CONTRACT IS HANDED ONCE: when step 2
    handed the contract of an implemented document and an `amend` is
    given, the contract to preserve, or the anchor, is as a rule that
    document's contract beside what the previous compile exports of
    its own, which the workspace already carries, so its rendering is
    not repeated in the prompt. ITS EXACT TEXT STAYS IN THE SESSION'S
    REACH, since it may be a text the operator handed in, which no
    other file of the workspace carries: the anchor rendering is
    written to the file `.cern/contract-to-keep.d.ts` under the
    workspace, its folder made when missing and a file that stands
    there replaced, and a newline and `say('contract-above', {target:
    <the document id's rest>, file: '.cern/contract-to-keep.d.ts'})`
    follow the section's words in place of the fence. With several
    implemented documents the first one's target is named.
11. THE AMEND SECTIONS, when an `amend` is given (`{previousDir,
    files, summary, diff, entries, plan?, gateFailures?, seed,
    failure?}`: the previous compile's folder under the session root,
    the seeded coding assistant's files by name, the change record's summary line,
    the source's unified diff (empty when the prose did not
    move), the record's other entries rendered as lines by the
    caller, the plan when a reading was made, the failed gates' words
    when the machine-checked seed failed, whether the seed passed its
    live tests (`verified`), did not (`unverified`) or is a worker's
    (`worker`), and the last live failure's words when unverified),
    in this order: `say('previous-compile', {previousDir, files: <the
    names joined ", ">})`; when the diff is not empty, `say(
    'specification-diff')` followed by a newline and the diff fenced
    as ` ```diff ... ``` ` when the diff is at most 32768 characters,
    else `say('specification-diff-large', {previousDir})` alone; when
    the entries are not empty, `say('dependency-changes', {summary})`
    followed by a newline and the entries; when a plan is given,
    `say('change-plan')` followed by a newline, the plan's analysis, a
    newline, and one line per change `- <what> (<where>)`; when gate
    failures are given, `say('gate-failures')` followed by a newline
    and the words; then `say('seed-verified')` for a verified seed,
    `say('seed-worker')` for a worker's, else `say('seed-unverified')`
    followed by a newline and the failure's words when any; for a
    loop no seed section is said, its declarations having no tests.
12. THE CLOSING, always the last section: `say('closing', {agentId})`,
    so the task stands at the end of the prompt, after every contract
    and declaration it rides with.

ASSET GRANTS DESCRIBED (`describeAssetGrants`), one entry per grant
joined by `; `: a file grant with a first file reads `<assets dir>/<the
file's path> (<the file described by the contract module>; granted as
file:<grant>) as \`<name>\``; a folder grant reads `<assets dir>/<the
grant's asset path>/ (<n> file<s unless one>, <the total size in human
words>; granted as file:<grant>) as \`<name>\`, a map keyed by each
file's path inside the folder`; a file grant with no files reads the
folder form too.

## The test session's first prompt

`testSessionPrompt`, the sections joined by `\n\n`. The agent id given
is THE AGENT UNDER TEST, the one whose functions the tests import and
call; the tester's own id (`<that id>-tester`) names the tester's
workspace alone and appears nowhere in the prompt. The opening names
that agent, the target module being
`./agents/<the agent's stub file name>.js` and the platform modules
the same form for each id given (repeats dropped):

1. `say('write-opening', {agentId, module})` when no update is asked,
   else `say('update-opening', ...)`.
2. When an update is asked: when it names a tests section change,
   three sections: `say('changed-tests-section')`; then `say('before')`,
   a newline, and the previous section's text, with
   `say('no-section-before')` standing in for the text when there is
   none (the `before` label ALWAYS appears); then `say('now')`, a
   newline, and the current section's text, with `say('no-section-
   now')` standing in the same way (the `now` label always appears);
   when it names a change (`change: {summary, diff, plan?}`, the
   source's), two sections: `say('changed-specification')`,
   then the diff fenced as ` ```diff ... ``` ` (the words `(the
   specification's prose did not move)` when it is empty) followed by
   a blank line, the summary line, a blank line, and the plan as its
   analysis, a newline and one line per change `- <what> (<where>)`
   (the words `(no plan: the change was machine-checked)` when none
   was given); when it names a previous contract, three sections:
   `say('changed-contract')`, the contract fenced, `say('current-
   contract-follows')`; when it names a failure, two sections:
   `say('reused-failure')` and the failure text.
3. `say('granted-modules', {modules: <the granted agents' ids joined
   by " and ">})` when any, else `say('no-judgment')`.
4. Per granted agent id (repeats dropped) whose contract text was
   given, two sections: `say('granted-contract', {file: <the stub
   file name>})`; then the exports index line IMMEDIATELY followed by
   the contract fenced (as in the code prompt's step 3: the index line
   ends with its own newline, nothing between it and the fence).
5. Six sections: `say('specification')`; the source's prose; then
   `say('tests')` and the Tests section's prose when the section has
   prose, and `say('derived-tests')` alone when it has none (no
   section, or labels alone);
   `say('contract', {module})`; the exports index line immediately
   followed by the contract fenced (the same form as step 4).
5b. When mocks are given and not empty (`mocks`: per agent the
   target's Tests section lists under `Mocks:`, in order, its id, the
   file the mock goes in (`src/mocks/<its stub file name>.ts`), the
   stub file name its types import from, its contract's text and
   whether it reaches the ai or search): `say('mocks-opening')`; then
   per mock `say('mock', {id, file, types, reach})` with `reach` the
   words `it reaches the platform ai or search: its real answers are
   judgments` when it does and `it makes no judgment of its own`
   otherwise, followed by the exports index line immediately followed
   by its contract fenced (the same form as step 4); then, when live
   ids are given (`live`: every other agent the target reaches, with
   the same reach fact each), `say('live-edges', {ids})` with the ids
   joined by `, `, each followed by ` (judges)` when it reaches the ai
   or search.
5c. When implementors are given and not empty (`implementors`: per
   interface the target grants, `{interfaceId, agents: [{id, type}]}`,
   in order): per interface, `say('implementors', {interface: <the
   interface id>, agents: <each agent as "<id> (a <type>)", joined by
   ", ">})`.
6. When typeless packages are given and not empty:
   `say('npm-typeless-one'|'npm-typeless-many', {packages})`.
7. When assets are given and not empty: the code prompts' `assets`
   section filled with `reader: 'the tests'`.
8. THE CLOSING, always the last section: `say('closing', {agentId})`
   from the tester prompts, so the task stands at the end of the
   prompt, after the source and every contract it rides with.

## The fix words

`failedChecksWords(gates, fix)`: the failed gates (ok false), each as
`fill(fix, 'gate-failed', {gate: <its name>})`, newline, its output,
joined by `\n\n`; with no failed gate the text `no contract
declarations were emitted`. `failureReport(gates, fix)`: the same
per-gate texts followed by `fill(fix, 'code-gates')`, all joined by
`\n\n`.

## The sessions

A compile session runs on the plane's coding assistant through the
coding assistants' interface, cernanto/assistant, bound by name to the coding assistant's
agent id the compile resolved (`assistantAgentId` of the coding assistant's name the
compile hands in), which opens and resumes a session of the coding assistant; the
coding assistants keep their own logins, so the session carries no credential. The road (`dataDir`,
`turnTimeoutMs`) names where the transcripts persist and how long one
turn may take (sixty minutes when the road names nothing).

`openSession` asks the bound coding assistant to open a session with the
workspace path, the initial prompt, the doctrine text, the
turn timeout, the model and effort when given, and `readOnly`, `web`
and `maxToolCalls` when given (a judge's session: the coding assistant writes
nothing, consults the web only when asked, and caps the turn's tool
calls; all three handed through as they are); then it REMEMBERS, by
the answered session id, the workspace path, the doctrine text, the
model and effort asked and the three judge options (a resume carries
them all again); it records the session in the registry (below) and
appends two transcript turns, `input` with the initial prompt and
`output` with the turn's final text; and it answers the TURN (below).

`resumeSession` looks the session id up among the sessions this
process opened: an unknown one fails with `no plane compile session
"<id>" is open in this run`; then it asks the bound coding assistant to resume the
session with the session id, the workspace path remembered, the input, the doctrine remembered (when any), the turn
timeout, the model and effort remembered, and the judge options
remembered (a resume of a judge's session stays read-only and capped);
it remembers the answered session id the same way (the workspace, the
doctrine, the model and effort, the judge options), appends the
transcript turns `input` and `output`, and answers the turn.

THE TURN answered: the coding assistant's `sessionId` and `status`, `output`
(the turn's final text, the empty string when the coding assistant gave none: a
judge reads a verdict off it), `costUsd` when the coding assistant gave one,
`inputTokens` and `outputTokens` from the coding assistant's usage, and
`assistant`, the coding assistant's record: `name` = `cernanto/assistant/` followed by
the coding assistant's name (`assistantAgentId`), `cli` = the version of the coding assistant
that served the turn when the coding assistant reports it, `model` = the model
the coding assistant reports when it does, `effort` = the effort the turn
answers it ran at, else the effort asked when the session opened.

THE REGISTRY, under the road's `dataDir`: ONE FILE FOR EACH SESSION,
`sessions/<session id>.json`, holding `{ "version": 1, sessionId,
workspacePath, assistant }` (JSON, two-space indented); `assistant`
is the coding assistant's own name exactly as the call named it (any
coding assistant's name, a name of one segment), never the coding
assistant's agent id. A record writes its own file and reads none:
the compiles of a plane share the `dataDir` and record their sessions
at the same moment, so nothing of one record is another's. The file
is written whole under a name of this one write, the session's file
name followed by `.`, a random UUID and `.tmp`, and renamed over the
session's file, both with mode `0o600`, the folder made when missing;
a record of a session id that has a file replaces it.
The transcripts: `transcripts/<session id>.jsonl` beside it, one JSON
line per turn `{ seq, role, text, at }` (`seq` = the count of turns
already in the file, `role` `input` or `output`, `at` the iso time),
appended with mode `0o600`, the folder made when missing; reading a
transcript drops lines that do not parse (a torn tail).

## The words

- `usageOf(turn)`: `inputTokens`, `outputTokens`, `costUsd`, each only
  when the turn has it, in that order.
- `firstLine(text)`: the first line that is not blank, trimmed; empty
  when none.
- `formatTokens(count)`: at a million or more `<n>m tokens` (one
  decimal), at a thousand or more `<n>k tokens` (one decimal), else
  `<count> tokens`.
- `formatDuration(ms)`: the seconds rounded: under 60 `<s>s`, else
  `<m>m<ss>s` (the seconds padded to two).
- `assistantAgentId`: `cernanto/assistant/<assistant>`.

## Tests

Uses: npm:fs-extra

The tests make one folder and read what the module wrote, with
fs-extra: the workspace folder of a code prompt and the file the
module writes under it, and the files of the registry. Everything
else they hand the module as paths and read what it answers. A session test opens on the rehearsal coding assistant,
`cernanto/assistant/fake`, bound by that name, whose script the plane
does not carry, so every turn echoes its input: the
road's `dataDir` is a fresh path under `/tmp` (the tests read no
environment and no machine facts), which the module creates; the
workspace path may be any path. The tests assert the turn's `sessionId` is
non-empty and its `status` is `completed`, that a resume with that
id completes again, and that a resume of an unknown id fails with the
module's words. TWELVE SESSIONS OPENED AT THE SAME MOMENT over one
fresh `dataDir`, each on a workspace path of its own, all complete,
and the folder `sessions` under that `dataDir` then holds twelve
files and no other, one for each session, named by its session id
with `.json`, each reading back its session id and its workspace
path. A session ends with the call that owns it, and a
module's tester owns no call to cancel: the plane's own tier
proves that on a real compile. The
doctrine tests load the module's own folder (no argument) and assert
the assembled shape; a folder that does not exist fails. The code
prompt is composed from an input the test makes up, over a workspace
folder the test makes, a fresh path under `/tmp` that holds no file:
for an agent that implements a document, with
a contract to preserve and an amend, the document's contract stands in
the prompt once, fenced, and the section of the contract to keep ends
with the words that name the document and the file
`.cern/contract-to-keep.d.ts`, carries no fence, and the file under the
workspace then holds the contract to keep as its anchor rendering
spells it; two such prompts made for two contracts to keep that differ
in one exported function read the same, and each one's file holds its
own function, so a contract handed in is in the session's reach; the same
input with no amend carries the contract to keep fenced and writes no
file; and an agent
that implements no document carries it fenced with an amend too. A
document's contract longer than 32768 characters stands fenced in a
prompt with no amend, and in an amend's prompt its fence is gone and
the words that say where it lies stand in its place, while a shorter
one stays fenced in an amend's.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
