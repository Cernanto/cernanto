# Compile Judge

Type: module

Uses:
- cernanto/compile/sessions
- cernanto/compile/grammar
- cernanto/assistant
- file:judge/doctrine/

Use the compiler's model to answer four questions.

When a test fails, `triage` identifies what went wrong. After a source
edit, `contractFits` checks whether the previous contract still meets
the requirements, and `changePlan` identifies the code changes the
edit requires. For a granted API, `onboarding` tells the operator
how to get the right credential.

All four use `judge`. Open a read-only session through the sessions
module in the directory the compiler prepared. The judge can use
tools to inspect the files there and writes nothing. Read the verdict
from a single line of JSON in the turn's final text.
Keep the prompt and schema out of debug messages about opening or
resuming the session. Report the session settings and turn results.

## The doctrine

The granted folder holds six files, each read as utf8 and trimmed:
`judge-triage.md`, `judge-compat.md`, `judge-change.md` and
`judge-onboarding.md` (one whole prompt each), `judge-verdicts.md`
(named sections, read as the sessions module reads sections: a line
matching `^## ([a-z0-9-]+)\s*$` opens the section it names, its body
the lines until the next heading, trimmed and unwrapped, paragraphs
joined by a blank line, with backslashes and punctuation preserved)
and `session-judge.md` (the standing text of
every judge). `judgeDoctrine` answers `{triage, compat, change,
onboarding, verdicts, session}` loaded once per process from the
module's own folder; a file that is missing fails with `the judge
doctrine is missing <file>`; a verdict question asked of
`judge-verdicts.md` that it lacks or leaves empty fails with `the
judge doctrine is missing the question <name>`.

## The verb

`judge` takes the same site record as every judgment. It identifies
the compiler's coding assistant (`assistant`), the session road
(`road`) and the directory where the session starts (`root`).
Next come the question (`prompt`) and the expected verdict (`schema`).

The caller can supply four settings together. Use the compiler's
`model` and `effort` as supplied. By default, `web` is off. Enable
`web` only on request, for example to check a provider's documentation.
Limit the session to 30 tool calls unless the caller sets `maxToolCalls`.

The schema is `{required: [<names>], properties: {<name>:
{type: 'string' | 'boolean' | 'number' | 'array', description}}}`, and
THE SCHEMA WORDS are the prompt's last part: `Answer with exactly one
JSON object on a line of its own and nothing else, matching this JSON
schema:` followed by a newline and the schema as JSON. The verb:

1. Asks the sessions module to open a session on the coding assistant and the
   road, over the root as its workspace, with the initial prompt (the
   prompt, a blank line, the schema words), the doctrine's session
   text as the session's doctrine under the version `judge`, the model
   and effort, read-only, the web when asked, and the cap on tool
   calls.
2. A turn that ended `failed` fails the judgment with the turn's
   output trimmed, `the judge session failed` when it has none. Reads
   THE VERDICT LINE off the turn's `output`: the LAST line that,
   trimmed of surrounding whitespace and backticks, starts with `{`,
   ends with `}` and parses as a JSON object, and FITS the schema:
   every required name present with the declared type (`array`: a
   list; `number`: a finite number).
3. When no line fits: ONE more turn, the session resumed through the
   sessions module with the input `Your answer did not fit. ` followed
   by the schema words, read the same way. Still none: the failure
   `the judge answered no verdict`.
4. Return `{verdict: <the object>, sessionId, usage}` with the ID of
   the turn that supplied the verdict. On a retry, use the second
   turn's session ID. Add the usage from both turns and count the
   judgment once.

A turn that fails (a session that cannot open, a cap or a timeout
that aborted it) is the failure itself, in its words. The reading of
step 2 is the helper `readVerdict(output, schema)`, plain and
synchronous: the verdict object, or nothing when no line fits.

`takeJudgmentUsage` returns the totals since the last call and resets
them. Return `{evaluations,
inputTokens, outputTokens}` (and `costUsd` only if a turn reported a
cost). Count both turns' usage but increase `evaluations` only once
per judgment, even when neither answer fits.
A failed session raises its error before anything is counted.

For all four prompts, skip optional blocks that are empty or contain
only whitespace. Keep the supplied order and text of the others.
Separate blocks by a blank line. Use the exact descriptions below
in the verdict schemas, including capitalization and punctuation.

## Triage

`triage` takes the site (`assistant`, `road`, `root`), then `sourceProse`,
`moduleFiles`, `testFiles` and `failureOutput`, then its optional
settings together (`model`, `effort`, `implementedInterfaces`,
`dependencyContracts`, `npmEntries`, `calledTraces`, `history`): the
judge's road; the source's prose; the coding assistant's files and the
test files by name (the texts are on the root's disk under
`agent/src` and `tester/src`, and the prompt carries the names); the
failure's words; the implemented interface contracts by id when any;
the contracts of the dependencies the failing path called, by id; the
npm declaration entries the coding assistant saw, by package; the called agents' traces
of failed dependency calls, by call; and THE HISTORY as text, the
evidence of this compile's earlier rounds for the agent (the traces
each failed round left, under the compile agent's headings), which the
compile agent keeps and hands in. The prompt is the doctrine's triage text,
then the context as labeled blocks separated by blank lines, each a
label line and its text fenced (` ``` ... ``` `): `The
specification:`; `The module's files, under agent/src:` with the
names joined by `, `; `The test files, under tester/src:` the same;
`The failure:`; then, each only when given and not empty, `The
contract of <id>:` per implemented interface, `The contract of the
dependency <id>:` per dependency contract, `The declaration entry of
<package>:` per npm entry, `The trace of <call>:` per called agent's trace,
and `The earlier rounds of this compile, their evidence:`. The schema requires
`analysis` (string, "The reasoning, in at most 250 words."),
`failureInModule` (boolean, the verdicts' `triage-module-at-fault`
question as its description), `testsAtFault` (boolean,
`triage-tests-at-fault`: the tests are at fault as well, or alone),
`platformAtFault` (boolean, `triage-platform-at-fault`), and, only
when the agent implements interfaces, `interfaceAtFault` (boolean,
`triage-interface-at-fault`). The verdict is `{failureInModule,
testsAtFault, platformAtFault, analysis}`, with `interfaceAtFault`
only when it was asked; the usage rides beside it.

## The onboarding

`onboarding` takes the site (`assistant`, `road`, `root`), then
`sourceProse`, `url`, `provider` and `authentication`, then its optional
settings together (`model`, `effort`, `refusal`, `declaredScopes`):
the judge's road; the source's prose; the granted api's url
and its provider word (the host); how the api authenticates, in the
lane's words (`a bearer token in the authorization header`, `OAuth
2.0` with its flow named, `an api key in the "<name>" header`); the
server's refusal words when the document itself is served only to a
signed-in client; and the scopes the document declares, when it
declares any. It answers what the operator is asked with when the
agent's account for the api is missing: the words a terminal prints
with nothing else in front of the operator. The judge runs with the
web on (`web: true`), so the provider's documentation is read as it
stands today. The prompt is the doctrine's onboarding text, then `The
specification:` fenced, `The api:` fenced (the url, the provider word
and the authentication, one per line), `The server's refusal:` fenced
when given, and `The scopes the document declares:` fenced when
given, one per line. Require all five fields in this order. The
descriptions for `road` and `credential` retain the backticks shown.

`helpUrl` (string) describes the link.
"The signed-in page of the provider's console where the operator gets the credential."

`instructions` (string) guides the operator.
"Numbered steps an operator who has never used that console follows blind, naming the kind of credential that fits the specification when the provider offers several, the permissions or scopes this agent's work needs, and ending with what to paste."

`scopes` (array) lists the permissions.
"Those scopes as the provider names them, empty when the provider has none."

`road` (string) identifies the sign-in flow.
"`token` when the operator pastes a credential the provider issues for direct use of the api, `client` when the operator registers an OAuth client and the lane runs the browser flow."

`credential` (string) names the field.
"The provider's name for what the operator pastes on the token road, the words the field is labelled with, such as `Service key` or `API key`; `OAuth client` on the client road."

Return `{helpUrl, instructions, scopes, road, credential}` with the
usage beside it. Keep only strings in the list of scopes.

## The compat check

`contractFits` takes the site (`assistant`, `road`, `root`), then
`sourceProse` and `contract`, then its optional settings together
(`model`, `effort`, `change`, `implementedInterfaces`) and asks
whether the contract still satisfies the source: the prompt is
the doctrine's compat text, then `The specification:` fenced, `The
contract:` fenced, `The change since the previous compile:` fenced
when given, and `The contract of <id>:` per implemented interface
when given. The schema requires `analysis` (string, `The reasoning.`) and `compatible`
(boolean, the verdicts' `compat-compatible` question); the verdict
`{compatible, analysis}`. The root may be an empty directory: this
judge opens nothing.

## The change plan

`changePlan` takes the site (`assistant`, `road`, `root`), then the
change under judgment as one record (`previousSource`, `currentSource`,
`summary`, `diff`, `entries`, `previousContract`, `seed`, `files`, and
optionally `implementedInterfaces` and `failure`), then its optional
settings together (`model`, `effort`). The record includes the two
sources' prose, the change summary, the unified diff, the other
entries as lines, the previous contract and any implemented interface
contracts. The `seed` says whether the previous code passed its live
tests (`verified`, `unverified` or `worker`). Include the failure text
when available. The coding assistant's files are under `previous/src`
in the workspace. Current contracts, API types and tool listings are
under `current/`.

Start the prompt with the doctrine's change text. After a blank line,
put `The contract rules:` on a line of its own and the doctrine's
compat text on the next line, without a fence.

Follow with three labeled blocks in order. Use `The previous
specification:`, `The current specification:`, `The change, summed
up:`. Put the summary, diff and entries inside one fence for the
change. Skip blank parts and separate the rest by a blank line.
Keep this block even when all
three parts are blank. Then include `The previous contract:`, each
`The contract of <id>:` for an implemented interface and
`The coding assistant's files, under previous/src:` with the names
joined by `, `.

End with `The previous code:`, one space and the result on the same
line. For verified and unverified code respectively, use `passed
its live tests`, `did not pass its live tests; the failure:`.
For unverified code, put the failure text in a fence on the next line.
If the text is missing, keep the fence with an empty line inside it.

For a worker, use `is a worker's: its run is its
proof`. The schema requires `analysis` (string), `changes` (array
of `{what, where}`), `contractChange` (boolean,
`change-contract-moves`), `testsChange` (boolean,
`change-tests-change`) and `absorbable` (boolean, `change-absorbable`);
the verdict is `{analysis, changes, contractChange, testsChange,
absorbable}` with `changes` kept to the entries that carry a string
`what` and a string `where`. Return only `what` and `where` for each
such entry.

Use `The reasoning.` for the analysis description. Describe the array
as `The changes the code needs, each an object {what, where}: what is one sentence, where the files and functions touched, comma separated.`

## Tests

A judge test opens on the rehearsal coding assistant, `cernanto/assistant/fake`,
bound by that name, whose script the plane does not carry, so every
turn echoes its input: the road's
`dataDir` is a fresh path under `/tmp` and the root a fresh empty
directory the test makes. Because the echo carries the prompt back
whole, a verdict line the test plants in the prompt (a fenced JSON
object naming every required field) is read back as the verdict, so
the tests prove the reading: the last fitting line wins, a line
missing a required field is not a verdict, the refusal turn asks once
and `the judge answered no verdict` follows, `analysis` is the planted
text, and the usage meter counts one evaluation per call and starts
over on take. The doctrine test loads the module's own folder and
asserts its six parts; the onboarding verb reads its three fields the
same way the others read theirs.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
