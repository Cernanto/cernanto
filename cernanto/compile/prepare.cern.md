# Compile Prepare

Type: module

Uses:
- cernanto/compile/plan
- cernanto/compile/grammar
- cernanto/compile/contract
- cernanto/compile/lanes
- cernanto/compile/workspace
- cernanto/compile/package
- cernanto/compile/change
- cernanto/compile/judge
- npm:fs-extra

Resolve the inputs and the choice of the code's origin for one target of a
compile: check the contracts the compile agent resolved for the
implemented interfaces, locate the granted files, pin the api lanes,
read the previous compile, record what changed, plan the amendment and
decide which contract the code must keep. The code and test sessions
and the deploys are other modules'. Every path handed in is absolute,
and every judgment's usage is answered explicitly beside the result.

THE PROGRESS PORT the compile agent hands in names the agent that serves
it, its checkpoint function, its record function and a context carried
verbatim into every call of either; a checkpoint is a call of the
checkpoint function with the context, a record a call of the record
function with the context and one event (`{phase, kind, text, ok?,
durationMs?, usage?, waitingFor?}`, the phase `prepare`, `change`,
`write code` or `triage`, the kind `begin`, `end` or `note`), each made
with the language's own function for calling an agent named at run
time. A checkpoint is taken before and after every judgment and every
wait on the operator; each phase event is recorded the moment it
happens; a retryable or target-unavailable failure propagates with its
classification.

## The resolved inputs

`resolveInputs` takes the agent (its id, the agents root, its source
file's path, its type and its parsed source), the pins handed in (the
compile's pins with the target's previous pins and grant pins folded
in), the compile agent's resolved contracts by id (each with its agent
type and its contract text when it has one), the compile's folders
(the compile root and the inputs folder) and the progress port, and
optionally the judge settings (how the judges' sessions run: the
coding assistant, the road, the agent's compile model and effort) with whether
the source is unchanged since the previous compile. It answers
ok with the pins updated by the lane resolutions, the pin slice, the
located files and their hashes, the mcp tools and instructions by
server, the openapi documents and types by url, the dependency
contracts, the implemented contracts and the implements stamps; an
ordinary input refusal answers ok false with its words as the detail
and the partial pins beside it.

1. THE GRANTED FILES: the plan module's located files over the source's
   uses and, separately, over the Tests section's grants; their hashes
   join the provenance and the change record as two maps, the agent's
   files as `assetHashes` and the Tests section's as
   `testsAssetHashes`, each read against the previous compile's map of
   its kind (the package's `assets`; its tests block's `assets`).
2. THE IMPLEMENTED INTERFACES: the source's `Implements` entries that
   are interface ids, sorted (an entry starting with `openapi:` is THE
   OPENAPI TARGET below). The first problem answers ok false before
   any session, with its words as the detail: an absent or empty
   contract, `the implemented interface "<id>" has no contract this
   compile can read: compile it in this workspace, or install it
   first`; an id whose type is not `interface`, `Implements names
   "<id>", which is a <type>, not an interface`; then the first
   declaration clash among the implemented contracts (the contract
   module's); then, for an interface agent, the name problem of its
   own id (the contract module's); then the name problem of every
   implemented interface id and of every granted agent whose resolved
   type is `interface`. Each implemented interface's stamp is `{id,
   contractHash: <the sha256 hex of its contract>}`.

   THE OPENAPI TARGET: its rest is the text after `openapi:`. A rest
   that is an https url is fetched with the lanes module and the raw
   text written to `<inputs>/openapi-implements/<the agent id with
   every slash a dash>/document.<json when the text's first non-blank
   character is "{", else yaml>`, located as a file grant of that
   file (relative to that folder, the located grant then naming the
   rest as its grant); any other rest is the path the plan module's
   grant rule resolves for a file grant (from the root when it starts
   with `/`, else relative to the source's folder), read whole (a read
   failure answers ok false: `the implemented document "<target>"
   cannot be read: <why>`) and located as a file grant of the rest. A
   fetch or a locate that fails answers ok false with its message. THE
   DOCUMENT HASH is the sha256 hex of the raw text; the pins'
   `openapi[<the target as written>]` is `{documentHash: <the document
   hash>}`. THE CONTRACT is the lanes module's rendered openapi
   interface for the target as written and the raw text, and THE
   SERVER its rendered openapi server for the same (either failing
   answers ok false with its message); the contract joins the
   implemented contracts under the target as written (an interface
   with no source, no type and no Tests section: the anchor, the
   coverage gate, the change record and the store read it as one),
   and the server's name, types, server and stubs texts are the code
   workspace's `implementsDocument` (`{target, name, types, server,
   stubs}`), its name riding to the sessions as `documentName`. THE
   STAMP is `{id: 'openapi:sha256:<the document hash>', contractHash:
   <the sha256 hex of the contract>}`, last among the stamps. THE
   DOCUMENT FILE joins the located files of the uses (its grants, its
   files whose paths are new, its problems), so the workspace copies
   it under `assets/`, the assets module exports its path (the code
   reads its own document there) and the package ships it; its hash
   joins `assetHashes`; its asset path is the located grant's
   (`document.<extension>` for a url). The target is answered whole
   as `openapiTarget` (`{target, rest, documentHash, documentPath,
   assetPath, contract, implementsDocument, documentName, stamp}`)
   beside `implementsDocument` and `documentName`. Note (`prepare`)
   `implementing the document <target> (<the document hash's first 10
   characters>)`.
3. THE LANE PINS, in an attempt whose ordinary failure answers ok
   false with the failure's message:
   - per distinct mcp server granted by the uses and then by the Tests
     section, in order (a url, or a local server's command, as the
     grammar parsed it): for a remote server (the grammar's remote
     url), note (`prepare`) `connecting to <url> for tool schemas` and
     take the lanes module's tool listing for the url with the account
     named (the agent under compile BY ITS TWO VALUES, its id as the
     workspace writes it and the namespace handed with the agent,
     `default` when absent, the listing's last parameter;
     and the url's host as the
     account's name; the url's host, here and in every sentence
     below, is the host with its port when the url names one, the
     name the lanes module keeps the account under); a server that
     demands a sign-in holds the listing in the auth agent's waits on the agent's
     behalf while the operator logs the account in, so a listing that
     has not answered after two seconds records once the note
     `<the url's host> requires a sign-in; log it in:
     cernanto auth login <the agent's id> <the url's host>` (the
     agent's id as the workspace writes it, with `-n <the agent's
     namespace>` right after `login` when that namespace is neither
     absent nor `default` and the id does not begin `cernanto/`) with
     `waitingFor` `[<the agent's id>, <the url's host>]`, takes a
     checkpoint, waits for the answer as long as it
     takes and takes a checkpoint again; for a local server, note
     `starting <the command's label> for tool schemas` (the label is
     the lanes module's: the command's program and arguments, without
     its environment words) and take the lanes module's tool listing
     for the command, which names no account and waits for no
     sign-in; the tools and the instructions are kept by server, the
     pins' `mcp[<server>]` is `{listingHash}`; note `<the url, or the
     command's label>: <n> tool schema` (`schemas` above one).
   - per distinct openapi url granted by the uses, in order: note
     `fetching the document at <url>`. THE ONBOARDING WORDS carried
     into the first fetch are the handed pins' pinned onboarding for
     the url when the source is unchanged, and none otherwise.
     The lanes module's document fetch for the url with those words
     and the account named (the agent under compile by its two values,
     as above, the namespace the fetch's last parameter, and the url's
     host as the account's name) is waited for as a listing is: a
     fetch that has not answered after two seconds records once the
     same sign-in note with the same `waitingFor`, with a checkpoint
     on each side of the wait. A fetch that fails with a message
     carrying `demands a sign-in` (the server refused the anonymous
     fetch) is THE REFUSAL: the onboarding is judged, when none is
     carried yet, with the refusal as both the authentication words
     and the refusal and no declared scopes, and the fetch is made
     again with the onboarding words; any other failure is the
     failure. Then the lanes module's auth summary of the fetched
     document: a scheme has the onboarding judged, when none is
     carried yet, with the scheme as the authentication words, no
     refusal and THE DECLARED SCOPES (the keys of every `scopes`
     object under `flows` of every scheme under
     `components.securitySchemes`). THE JUDGMENT of an onboarding
     (`onboarding judged` is its note) needs the judge settings (none
     handed in fails: `the onboarding of the granted api at <url> must
     be judged, and no judge settings were handed in`): a judge root
     made by the workspace module at `<compile root>/judge-onboarding`
     with no links and no files, a checkpoint, the judge module's
     onboarding with the coding assistant, the road and that root, the
     source's prose, the url, its host, the authentication
     words, and the agent's model and effort, the refusal and the
     declared scopes each when there is one, a checkpoint, its usage
     added to the call's, the triage note `onboarding finished` with
     its duration and usage, the prepare note `<url>: onboarding
     judged`, and the verdict's `{helpUrl, instructions, scopes, road,
     credential}` as the words. The pins' `openapi[<url>]` is
     `{documentHash: <the fetch's>, onboarding?}`, the onboarding present
     when the document authenticates or the server refused (the
     emitted module asks the operator with those words, and the
     package's entry names `cernanto/auth` among its uses as it does for
     a remote mcp grant; a `cernanto/auth` grant on the Uses line is
     not needed for it). Note `<url>: pinned <the first 10 characters
     of the hash>, elaborating types`; the lanes module's type
     elaboration of the raw text in the scratch `<compile
     root>/openapi-types/<the first 16 characters of the hash>` gives
     the types text; the module name is the lanes module's for the
     url and the document; the document as two-space JSON is written
     to `<inputs>/openapi/<the agent id with every slash a
     dash>/<module>.json` and the types text to `<module>.types.ts`
     beside it; the lane is kept by url as `{module, documentHash,
     documentPath, typesTextPath, typesText, onboarding?}`; note
     `<url>: types elaborated`.
   The judgments' usage is answered as `usage` when any was asked.
4. THE PIN SLICE: the plan module's slice of the pins for the uses and
   the Tests section's grants together, each granted openapi url's
   entry taken whole from the pins when it carries onboarding words,
   and the openapi target's pin added under the target as written.

THE DEPENDENCY CONTRACTS are the resolved contracts of the distinct
agent grants of the uses, those with a non-empty text, by id.

A LOOP'S INPUTS. For an agent of the type `loop`:

- ITS TESTS SECTION GIVES IT NOTHING: the section is kept and not run,
  so its grants are not located (`testsAssetHashes` is empty), its
  servers are not listed and its grants take no part in the pin slice.
- THE MODULE THAT RUNS A LOOP, `cernanto/loop`, counts among the agent
  grants of the uses, last, wherever the dependency contracts and the
  change record's contract sides are made, though no Uses line names
  it: a loop's package pins it, and a pin that went stale has to move
  the record.
- A DOCUMENT IT IMPLEMENTS is held to what a loop can answer before
  its contract is rendered: the lanes module's faults of the document
  for a loop, and with any the answer is ok false, with the detail `a
  loop agent cannot implement the document <the target as written>:
  <the faults joined by "; ">; put the document behind a compiled
  agent and let the loop use that agent`.

## The previous compile and the change decision

`chooseCodeOrigin` takes the agent and its source (the id, the
type, the source's whole text and its parsed form), what `resolveInputs`
answered, the environment (the inputs folder, the compile folder, the
doctrine version and the compiler family digest), the request (the
recompile flag, whether the request gave the agent's code, whether
it asks a new contract for the agent, the
contract it hands for the agent when one, the published resume seed
location, the deployed entry of the agent (`{digest?, package?, type?,
verified?}`), the held package and the unverified tester's failure
evidence, each when there is one), the judge settings and the progress
port. It answers the disposition (`generate`, `current` or
`refreshed`) with its detail, the code's origin, the previous compile and
its root, the change record and its entries rendered as prompt lines,
the plan, the contract verdict, the amend provenance (`amendedFrom`,
`amendDepth`), the seed, the write-code note, the previous
digest and contract, the previous coding assistant, and the judgments' usage; the compile agent materializes a current package or
writes and ships a refreshed package from what is answered. Every path
of the previous compile's files answered stays valid for the caller's
attempt.

THE PREVIOUS ROOT is `<inputs>/previous/<the agent id with every slash
a dash>`, or the held package's directory when one is given.

THE CODE'S ORIGIN is the change module's code-origin ladder over the
recompile flag, whether the agent has given code (the request gave it
and no resume seed answers), whether the package module's resume seed
at the published location answers one (read unless the compile is a
recompile or no location is given), the source's type, the entry (for a
held package, `{package: <its digest>, type: <its type>}`; else the
deployed entry's digest, package and type, each when present) and
`previous`, read only when every earlier rung passed. THE MECHANICS:
the ladder is asked first WITHOUT `previous`; when it answers `fresh`
with exactly the note `the previous compile could not be read (not
read): writing from the source`, the previous compile is wanted,
so it is read and the ladder asked once more WITH `previous`
(`{readable, reason?, hasSource, assistantFiles}`); any other first answer
stands.

THE READ. With a held package (a format 6 package held from the tree,
read by the package module's package reader, carrying the previous
compile it stands for, the directory it was read into, its digest, its
identity, its content digest, its type and its verified stamp when it
has one): progress `change` begin `reading the package in the tree
(<the content digest's first 10 characters after "sha256:">)`, the
previous compile is the package's own, with the `assets` of its
manifest's tests block as `testsAssets` when the block names any (the
manifest is the file `cernanto.json` in the directory the package was
read into, read as JSON), as the read of an entry's digest below
composes it, and `previous` is `{readable:
true, hasSource: true, assistantFiles: <the count of its files>}`. Else,
when the entry carries a digest: progress `change` begin `reading the
previous compile (<the digest's first 10 characters after
"sha256:">)`; the package module's fetch of the entry's digest into
`<inputs>/previous/<the id dashed>.package` (a store that holds none
reads as `{readable: false, reason: "the store holds no package
<digest>", hasSource: false, assistantFiles: 0}`); the package module's
package reader over the fetched file into the previous root gives the
previous compile (the package's own, with its tests block's `assets`
as `testsAssets` and its `license` and `copyright` when the package
carries them), and a file that is no package reads as `{readable:
false, reason: "the package carries no manifest and contract",
hasSource: false, assistantFiles: 0}`; a read that answers is
`{readable: true, hasSource: <it carries its source>, assistantFiles:
<the count of its files>}`, and one that fails `{readable: false,
reason: <the failure's message>, hasSource: false, assistantFiles: 0}`.

AN ORIGIN THAT IS NOT `amend` (or an amend with no previous compile
read): when a read began, progress `change` end with the origin's
note, ok false and the read's duration; progress `write code` note the
origin's note; the answer is `generate` with the note as its detail,
the origin, empty entries, the usage, and, for the origin `resume`,
the seed `{directory: <the resume seed's>, assistant?}`.

THE AMEND, over the previous compile `prior` and THE DIGEST (the held
package's, else the entry's digest):

- THE PREVIOUS SOURCE: the text of the previous compile's package's source
  (empty when it has none), parsed by the grammar, its kind the
  previous source's own `Type:` line's and, for a previous source that states none
  while the previous compile's manifest states a kind other than a
  task (a previous source written before the kind was the source's to state),
  the manifest's; THE PREVIOUS PROSE is the parsed previous source's prose, or the
  whole text when it does not parse (a previous source that does not parse
  counts as no grants and no implements).
- THE TESTS SECTION STANDS when the previous source parses, the plan
  module's tests section of the current source (its type, its uses,
  its prose and its Tests
  section) equals the plan module's tests section of the parsed
  previous source (the section's grants, its mocks and its prose with every
  run of whitespace collapsed, so a reflow moves nothing; two sources
  without a Tests section agree), and the files the section grants
  are the previous compile's by hash (its `testsAssets`, or none,
  against `testsAssetHashes`, compared as sorted entries: a granted
  file that moved, came or went means the section moved). The Tests
  section is no part of the prose the change record compares, so a
  source whose Tests section alone moved leaves the record
  empty: the code is the previous compile's, and the tests were
  written for other words.
- THE PREVIOUS CONTRACT is the text of the previous compile's
  contract file (empty when it cannot be read).
- THE CHANGE RECORD is the change module's record over the two sides:
  the sources as the prose alone (the previous prose above against the
  current source's prose: a `Uses:` or `Implements:` line that moved is
  the grants' or implements' entry to report); the grants as a Uses
  line writes them (`<path>`, `<path>@<pin>`, `mcp:<server>`,
  `openapi:<url>`, `npm:<package>`, `npm:<package>@<pin>`,
  `file:<path>`), the previous source's against the source's; the implements,
  the previous source's against the source's; THE CONTRACT SIDES, one per
  distinct agent grant of the uses that is not also implemented (the
  previous side the text of the previous compile's `contracts[<the id
  dashed>]`, the current side the dependency contract for the id) and
  one per implemented id in order (the previous side the previous
  compile's `implementsContracts[<the id dashed>]`, the current side
  the implemented contract for the id); THE OPENAPI SIDES, one per
  distinct openapi url of the uses (`{url, module, previous?,
  current?}`: the module the lane's, the previous side the previous
  compile's `openapiTypes[<module>]` text, the current side the lane's
  types text); THE MCP SIDES, one per distinct mcp server of the
  uses (`{server, previous?, current?}`: the previous side the previous
  compile's `listings[<the lanes module's module name for the
  server>]`, else its `listings[<server>]`; the current side this
  compile's listing as the package keeps it, `{server, tools,
  instructions?}` as two-space JSON); THE NPM SIDES, one per distinct
  npm grant (the previous compile's pin against the pin slice's); the
  assets (the previous compile's map, or none, against `assetHashes`),
  the tests assets (its `testsAssets`, or none, against
  `testsAssetHashes`); THE SURFACE, present when the previous source parses
  and either source implements anything: on each side the distinct
  sorted exported function names (the contract module's) of the
  implemented contracts, the current side read off this compile's
  implemented contracts, the previous side off the previous compile's
  texts for the previous source's implemented ids (the sides resolved as the
  contract sides are, the openapi target's stamp matched by its id or
  by the `openapi:` prefix); a previous side that cannot be read
  leaves the surface absent; and the versions (the previous compile's
  doctrine version and compiler, or empty texts, against the doctrine
  version and the family digest). A SIDE RECORDED BY HASH ALONE: a
  previous compile read out of a package records the hash of every
  dependency's contract and of every document and no text, so a
  previous side with no text whose previous compile names a hash for
  it compares by hash: the previous side is the current side itself
  when the sha256 hex of the current text equals that hash (an equal
  hash is the same text), and stays missing otherwise. The hashes: a
  dependency's `usesContracts[<id>]`; an implemented interface's or
  document's `implements` stamp's `contractHash` (the stamp found by
  the id, or for an `openapi:` id by the id or the prefix); an
  implemented document with no such stamp, by its pin, the previous
  compile's `lock.openapi[<the target as written>].documentHash` against
  the pin slice's documentHash for the target (the same document renders
  the same contract); an openapi
  grant's `lock.openapi[<url>].documentHash` against the pin slice's
  documentHash for the url (the same document elaborates the same types);
  an mcp grant's `lock.mcp[<server>].listingHash` against the pins'
  schema hash for the server.
- THE FILES: the record as two-space JSON to `change.json` under the
  previous root, its source diff (or nothing) to `change.diff`, the
  previous source's text to `source.md` beside them (the previous
  source whole, the file the code session's doctrine names) and, when
  tester failure evidence is given, that evidence to `verify.txt` (the
  previous tester's conversation, the file the doctrine names for the
  failure words). Progress `change` end with the record's summary
  line, ok, and the duration since the read began.
- THE ENTRIES of the record, rendered as lines for a prompt: `+
  <grant>` per grant added, `- <grant>` per grant removed, `implements
  + <id>` and `implements - <id>`, then per drift of the contracts,
  the implements, the openapi entries and the mcp entries, in that
  order, `<id> (<kind>):` followed by its lines each indented by two
  spaces, `npm <name> <from> to <to>` per npm move, `asset ~ <path>`,
  `asset + <path>`, `asset - <path>`, `tests asset ~ <path>` (`+` and
  `-` the same) per tests file, and `function - <name>: it left the
  document or an interface this agent implements; remove its export
  and its code` per name of `surface.removed`; the lines joined by
  newlines, empty when the record has none of them.
- VERIFIED: the entry is verified when its `verified` stamp is present
  (neither null nor false); a worker counts as verified, its run being
  its proof, and for the decision below so does an interface, a
  contract alone, which runs nothing and carries no tests (the seed
  proof of the reading keeps its own three words, and an interface's
  is `unverified`). A CONTRACT IS ASKED when the request asks a new contract
  for the agent or hands a contract whose text differs from the
  previous contract: such a target answers neither `current` nor
  `refreshed`, whatever moved or stood, since a new contract is a
  change of the surface itself and a handed text is the surface the
  operator asks for; it takes THE AMEND SEED below and goes on to the
  code phase, where the session writes the contract from the
  source under a new-contract ask and keeps the handed one
  otherwise.
- THE AMEND SEED, the answer `generate` for an amend: the previous
  compile's files under `<the previous root>/src` as the seed's
  directory with the previous coding assistant record, the detail and
  `writeCodeNote` the note below, `amendedFrom` the digest and
  `amendDepth` the previous compile's depth (0 when it records none)
  plus one, the previous digest and contract, the record and
  its entries, the plan when one was made, and the usage.
- A HELD PACKAGE WITH AN EMPTY RECORD whose stamp is missing (an
  interface's aside, which carries none by its kind) or whose
  Tests section moved takes the amend seed with `amendedFrom` absent
  and `amendDepth` the previous compile's own, the note `a new
  contract is asked: the session writes it from the source`
  under a new-contract ask, `the source and its dependencies
  are unchanged; re-gating the previous compile under this compiler`
  when the Tests section stands, `the Tests section changed; re-gating
  the previous compile` otherwise (the versions' movement alone, the
  doctrine, the compiler or both, counts as nothing moved for a held
  package).
- NOTHING MOVED: when no contract is asked, the record is `empty`, the
  Tests section stands and the entry is verified (for a held package,
  its own stamp is present): THE NOTICE LAGS when the source states a
  License label other than the previous compile's `license`, or
  Copyright holders other than its `copyright` (compared sorted).
  When the source's text is the previous source's byte for byte and the notice
  does not lag, the answer is `current` with the detail `current from
  the tree (<the entry's package digest's first 10 characters after
  "sha256:">)` when the entry carries a `package` (the compile agent
  projected the workspace's own package as the entry), else `current on
  the plane (<the digest's first 10 characters>)`, the previous
  digest (the entry's digest, else its package, else the digest) and
  the previous contract, without a session. Otherwise, an entry
with a verified stamp answers `refreshed`
with the detail `refreshed: the package's notice lags the
source's labels` when the text is the previous source's, else
`refreshed: the source changed in whitespace, case or its
notice labels alone`, the previous digest, the previous contract,
the previous coding assistant and the previous compile's own amend depth, so
the package beside the source and its manifest's
`license` and `copyright` follow the source. An unverified entry takes
the re-gate of the code phase with its live cycle, whether its record
is empty or its source moved in words, whitespace, case or its notice
labels alone (the re-gated package carries the current text), and so
does an entry whose Tests section moved: the test phase updates the tests for the section's new words,
  and the live cycle proves them.
- THE READING, when the record `needsReading`: `<inputs>/current/<the
  id dashed>` is emptied and filled with `contracts/<the id
  dashed>.d.ts` for every dependency contract and every implemented
  contract, `openapi/<module>.types.ts` for every lane and
  `mcp/<module>.listing.json` for every mcp server as this compile
  keeps them; THE JUDGE ROOT is the workspace module's judge root at
  `<compile folder>/judge-plan` with the links `previous` onto the
  previous root and `current` onto that folder and the file `source.md`
  holding the source's text; progress `change` note `planning the
  change`; the seed proof is `verified` for a verified entry, `worker`
  for a worker, else `unverified`; a checkpoint, then the judgment
  `change plan` = the judge module's change plan with the coding assistant, the
  road and the root, the previous and current prose, the summary, the
  source diff, the entries, the previous contract, the implemented
  contracts when any, the seed proof, the tester failure evidence when
  unverified and given, and the previous compile's file names, with
  the agent's model and effort; a checkpoint; its usage added; the
  triage note `change plan finished` with its duration and usage; the
  plan written as two-space JSON to `plan.json` under the previous
  root; progress `change` end `<the analysis' first sentence>; <n>
  change(s), contract <kept|moved>, tests <kept|updated>` (`change`
  for one, ok, the judgment's usage), then one `change` note per
  change `<what> (<where>)`. A plan that is not `absorbable` notes
  (`change`) `the change is not absorbable by the previous code: <the
  first sentence>; writing from the source`, keeps its
  `contractChange` as THE CONTRACT VERDICT and makes the origin
  `fresh`; a judgment that fails (a checkpoint taken) notes `the
  change could not be planned (<message>); writing from the
  source` and makes the origin `fresh`.
- AN ORIGIN MADE FRESH notes (`write code`) the fresh note and answers
  `generate` with the fresh origin, the note as its detail, the
  previous compile and its root, the record and its entries, the plan
  and the contract verdict when there are any, and the usage.
- THE SOURCE REFRESH: when no contract is asked, a plan was made
  whose `changes` are empty and whose `testsChange` is false, the
  record's entries are empty (the prose alone moved), the Tests
  section stands, and the entry is verified or the package is held: the
  words moved and the meaning did not, so nothing is gated, no session
  opens and no live cycle runs. Progress `write code` note `no change
  in meaning: <the analysis' first sentence>; refreshing the
  package's source`; the answer `refreshed` with that text as its
  detail, the plan, the previous digest, contract and coding assistant and the
  previous compile's own amend depth, for the compile agent's emission
  of the package's source and final ship.
- Otherwise THE AMEND SEED, with the note: `a new contract is asked:
  the session writes it from the source` when the request asks
  a new contract, the plan's `contractChange` is true, the record's
  `implements.added` is not empty, or one of its `implements.moved`
  drifts has a kind other than `docs` (the code phase opens the
  session whatever the change record says); else, for an empty record,
  `the source and its dependencies are unchanged; re-gating the
  previous compile under this compiler` when the Tests section stands
  and `the Tests section changed; re-gating the previous compile`
  otherwise; else `machine-checked change: <the summary line>;
  re-gating the previous compile` for a record that needs no reading;
  else `the change forces no code change: <the analysis' first
  sentence>`. The code phase re-gates the seed under that note where
  it opens no amendment session.

## A loop

A loop agent's package holds the declarations its compile wrote and no
code (the package module's answer `loop`), and a source of the type
`loop` asks for such a package. THE PREVIOUS COMPILE IS A LOOP'S when
the package it was read from answers `loop`, a held package or an
entry's alike, and the ladder's `previous` and the answer carry it as
`loop`. What the rules above mean where a loop stands on either side:

- A LOOP COUNTS AS VERIFIED, as an interface does: its tests are not
  run, and its package carries no stamp by its kind, so the rule of a
  held package whose stamp is missing leaves a loop's aside as it
  leaves an interface's. THE TESTS SECTION STANDS for a source of the
  type `loop` whatever the section says, and its files are not
  compared. The seed proof of a reading is `unverified` for a loop, as
  an interface's is, with no failure evidence.
- TO A LOOP: the source's type is `loop` and the previous compile is
  no loop's, the agent having been compiled code. It is an amend with
  one difference and one shortcut refused. THE DIFFERENCE: the
  previous compile's files, for the seed and in the previous compile
  answered, are one file alone, `index.ts`, holding THE PREVIOUS
  CONTRACT's text and written to `<the previous root>/declared/index.ts`,
  and the seed's directory is that folder: a loop's declarations are
  its contract's own text, so the contract stands and its callers keep
  what they compiled against. THE SHORTCUT REFUSED: such a target
  answers neither `current` nor `refreshed`, whatever stood, and takes
  no SOURCE REFRESH; where no reading is made it takes THE AMEND SEED
  with the note `the agent becomes a loop: its contract stands as its
  declarations, and nothing is compiled`, so the code phase re-gates
  the declarations and no session opens. A record that needs a reading
  goes through THE READING as any amend does, the judge reading the
  declarations as the code.
- FROM A LOOP: the source's type is not `loop` and the previous
  compile is a loop's. There is no code to amend: once THE CHANGE
  RECORD is made and THE FILES are written, the origin is made `fresh`
  (AN ORIGIN MADE FRESH above) with the note `the agent was a loop and
  has no code: writing it from the source`, the record and its entries
  answered with it, and no reading is asked.
- A LOOP UNDER A LOOP is an amend as any, its code the declarations.
- THE MODULE THAT RUNS A LOOP ASKS NO READING: a drift of
  `cernanto/loop`'s contract, of any kind, an unknown one included,
  is left out where a loop's record is asked whether it needs a
  reading, since a loop's declarations rest on nothing of that module.
  The record still carries the drift, so a pin that went stale is no
  empty record and the package is written again with the pin of today.

## The contract decision

`decideContract` takes the source (its type, its whole text, its prose
and the implemented contracts by id), the change state (whether the
code's origin is `amend`, the change record, its entries, the plan and
the contract verdict kept from a plan that made the origin fresh),
the compile folder, the judge settings and the progress port, and
optionally the previous contract (`{text, sourceHash?, given?}`: the
source hash it was compiled from, and whether the request gave it). It
answers the decision (`preserve` the previous contract, make it the
`anchor`, or `none`), the previous contract's text for a preserve or
an anchor, and the judgment's usage (zero when none was asked); its
notes are recorded under `prepare`. A worker, and an agent with no
previous contract, is `none`. Then the ladder:

- a GIVEN previous contract is preserved (note `previous contract
  given; preserving it as is`);
- under an origin that is not `amend`, a change record that is `empty`
  preserves (note `the source's words did not change; preserving the
  contract`): the agent was a loop and is compiled code now, by its
  Type line alone, and its callers keep the contract they compiled
  against;
- the interfaces the agent implements come next, whatever the source's
  text and the plan say, because the contract covers them: a record
  whose `implements.added` is not empty makes the previous contract
  the ANCHOR (note `an interface is now implemented; the contract
  gains its operations`), and a drift in its `implements.moved` whose
  kind is not `docs` (the interface, or the openapi document, changed
  shape) makes it the ANCHOR too (note `an implemented contract moved;
  the contract follows it`);
- a previous contract whose source hash equals the sha256 hex of this
  source's text is preserved (note `source unchanged since the deployed
  compile; preserving its contract`);
- THE VERDICT, the plan's `contractChange` for an amend, else the
  contract verdict kept: false preserves (note `the change keeps the
  contract; preserving it`); true makes it the ANCHOR (note `the
  change moves the contract: <which>; a new one may cascade`, `which`
  the plan's changes, each as `<what> (<where>)` joined by `, `, whose
  `where` names an exported function of the previous contract (a part
  of the `where` split on commas carrying the name among its words,
  split on whitespace, dots and parentheses), or `see the plan` when
  none does);
- an amend with no verdict (a machine-localizable change) preserves
  (note `the change keeps the contract; preserving it`), no judgment
  asked;
- else note `checking the previous contract against the source`, a
  judge root made by the workspace module at `<compile
  folder>/judge-compat` with no links and no files, a checkpoint, the
  judgment `contract check` = the judge module's contract check with
  the coding assistant, the road and that root, the source's prose, the previous
  contract's text, the agent's model and effort, the change (the
  record's source diff followed by its entries, the empty ones left
  out, joined by a newline; none without a record) and the implemented
  contracts when any; a checkpoint; its usage added; the triage note
  `contract check finished` with its duration and usage; compatible
  preserves (note `previous contract still fits; preserving it`), else
  the ANCHOR (note `previous contract no longer fits; a new one may
  cascade`).

## Tests

Exercise the contract decision where it needs neither a judgment nor
the compile agent's progress port: a worker has no decision, and so has a
target without a previous contract. An unknown implemented interface
fails input preparation before a lane is fetched or a session starts.
Full previous-compile and API preparation, and the decisions that record
their words through the compile agent's progress port, are exercised
through real compiles of the compile agent.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
