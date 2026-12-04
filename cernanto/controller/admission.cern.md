# cernanto/controller/admission

Type: module

Decide what fits on the plane. Given the entries a ship carries, say
whether they may land on the plane. Given the packages a landing
brings, say whether they may land over the agents already deployed.
Given the plane's agents, say which of its standing conditions hold. Everything
is handed in as arguments and every answer is data: the entries admitted,
or the exact sentence the operator reads when something is refused,
its `<placeholders>` filled in.

An agent's entry is `{agentId, digest, type? (absent means a
service), functions, uses, usesContracts? (ids to sha256 hex pins),
implements? ([{id, contractHash}]), contract?, contractCompatibleWith?
(sha256 hex strings), package?, verified?, form?, testOf?, target?,
owner?, testerDigest?}`, every other field carried along. An entry is runnable
when its type is neither `module` nor `interface`.

HOW THESE SENTENCES NAME AN AGENT. Every id handed in is an agent's
WHOLE ID: an id that begins `cernanto/` is a platform agent's and its
namespace is `cernanto`; any other whole id begins with its namespace,
its first segment. A sentence names an agent by its whole id, written
without the leading `default/` when its namespace is `default`
(`default/desk/router` reads `desk/router`), so a plane whose agents
all stand in `default` reads as its people write. A command names an
agent by THE COMMAND'S WORDS: `-n <namespace> <the whole id without its
first segment and the slash after it>` (`-n staging desk/router`), and
the id alone, with no `-n`, when the namespace is `default`
(`desk/router`) or the id begins `cernanto/` (`cernanto/llm`). Wherever
a command below names an agent, as `<agentId>` or `<id>`, it carries
the command's words in that place: `cernanto deploy -n staging
desk/router`, `cernanto delete desk/router`.

## A ship

Given the protocol (a number) and the op (text) the ship names, its
entries, the deployed entries as they stand and the digests of the packages
the plane holds, answer the entries admitted, each read into its shape, or
the first refusal in this order.

1. THE PROTOCOL. Refuse a protocol other than the number `0`, the wire
   major: `protocol <protocol> is not the wire major 0 this plane
   speaks`.
   Refuse an op other than `agents.ship`: `op "<op>" is not
   agents.ship`.
2. THE SHAPE AND THE PAIR RULES, entry by entry in the ship's order. An entry
   carries `agentId` and `digest` (non-empty text) and `functions`
   and `uses` (lists of text). It may carry `type` (one of `service`,
   `task`, `job`, `worker`, `interface`, `module`), `testerDigest`
   (non-empty text), `contract` (text), `usesContracts` (ids to text),
   `contractCompatibleWith` (a list of text), `implements` (entries
   `{id, contractHash}`, `id` non-empty), `form` (`test`, `tester` or `standalone`), `testOf`, `target` and `owner` (text);
every other field rides untouched.
   Refuse an entry that does not fit: `the entry of <agentId> does not fit:
   <field>: <why>`, the failing fields joined by `; `, or `entry <index>
   of the ship does not fit: <field>: <why>` when the entry names no
   agent. Refuse an entry without `form` that carries `testOf`, `target` or `owner`:
`<agentId> carries testOf, target or owner but no form; only a
verification pair entry (form test or tester) carries them`. An entry
   whose `form` is `standalone` is A STANDALONE ENTRY, a module started
   by itself as a service that links it. Its `target` names the
   module; otherwise refuse `<agentId> is a standalone entry with no
   target; it names the module it links`. Its id is
   `<target>-standalone`; otherwise refuse `<agentId> is a standalone
   entry whose id is not <target>-standalone`. It is a service's entry,
   its `type` absent or `service`; otherwise refuse `<agentId> is a
   standalone entry of type <type>; a module started by itself is a
   service`. It carries no `testOf`, no `owner` and no `package`;
   otherwise refuse `<agentId> is a standalone entry; it carries no
   <the first of testOf, owner and package it carries>`. Its `uses`
   is a list of its target alone, since the module is all it links;
   otherwise refuse `<agentId> is a standalone entry whose uses is not
   its target <target> alone`. Its target is
   an entry of `type: 'module'` that carries no `form` (a pair's test
   form is the compile's own, started by nobody), among the ship's
   entries first and the deployed entries second; otherwise refuse `<agentId> is a
   standalone entry whose target <target> is no module on the plane or
   in this ship`. That module's entry carries a `contract`, by which a
   module is linked; otherwise refuse `<agentId> is a standalone entry
   whose target <target> carries no contract; a module is linked by
   its contract`. A MODULE STARTED BY ITSELF KEEPS ITS ID AND TAKES NO
   OTHER AGENT'S: of two entries under one id, one a standalone entry and
   the other not, the shipped one is refused. An entry that is no
   standalone entry, whose id a deployed standalone entry holds:
   `<agentId> is <that entry's target> started by itself; delete it first
   (cernanto delete <agentId>)`. A standalone entry whose id a
   deployed entry holds that is no standalone entry: `<agentId> is on
   the plane and is not <target> started by itself; remove it first
   (cernanto delete <agentId>)`. Two entries of one ship under one id,
   one of them a standalone entry: `<agentId> is shipped twice, as
   <target> started by itself and as an agent of its own`.
   The pair rules below are not a standalone entry's. An entry
   whose `form` is `test` or `tester` is a VERIFICATION PAIR ENTRY. Its `owner` is a
   handle: an agent's id as it is (letters, digits, underscores,
   hyphens and slashes, at least one of them), a colon, digits or
   nothing, a colon, then at least one character; otherwise refuse
   `<agentId> is a verification <form> entry whose owner is <absent, or
   the owner in double quotes>, not a handle
   <service>:<version>:<key>`. It carries no `package`; otherwise
   refuse `<agentId> is a verification <form> entry, never a permanent
   package installation; it carries no package`. A test form's id is
   `<target>-under-test-<compile>-r<round>` (the compile without a
   slash, the round digits); otherwise refuse `<agentId> is a test
   form whose id is not shaped <target>-under-test-<compile>-r<round>`.
   Its `testOf` is that target; otherwise refuse `<agentId> is a test
   form whose testOf is <absent, or the value in double quotes>; it
   must name its target <target>`. A tester's id is
   `<target>-tester-<compile>-r<round>`; otherwise refuse `<agentId>
   is a tester whose id is not shaped <target>-tester-<compile>-r<round>`.
   Its `testOf` is `<target>-under-test-<compile>-r<round>` with the
   same three parts; otherwise refuse `<agentId> is a tester whose
   testOf is <absent, or the value in double quotes>; it must name the
   test form <that id>`.
3. THE PACKAGES THE PLANE HOLDS. Refuse an entry whose `digest` is not among the digests
   of the packages the plane holds: `<agentId>: the package <the digest's first 19
   characters> is not among the packages the plane holds; redeploy it with:
   cernanto deploy <agentId>`. Refuse a `testerDigest` not among
   them: `<agentId>: the tester's package <its first 19 characters> is not
   among the packages the plane holds; redeploy it with: cernanto deploy
   <agentId>`.
4. THE CLAIMS. For each `implements` entry whose id does not start with
   `openapi:` (a document's stamp passes as claimed): the id names an
   entry of `type: 'interface'` among the ship's entries or the deployed ones;
   otherwise refuse `<agentId> implements <id>, which is no interface
   on the plane or in this ship; deploy the interface first`. The
   `implements` entry's `contractHash` equals the sha256 hex of that interface's
   `contract` text (an absent contract hashing as the empty text);
   otherwise refuse `<agentId> implements <id> at a different contract
   than the deployed interface; recompile it`.
5. THE PINS. For each id in the entry's `uses` whose entry, among the
   ship's entries first and the deployed entries second, is a module's: the
   entry's `usesContracts[<id>]` equals the sha256 hex of that module's
   `contract` text (an absent contract hashing as the empty
   text) or is listed in its `contractCompatibleWith`; otherwise refuse
   `<agentId> pins <id> at <the pin's first 8 characters, or nothing
   when absent>; deployed is <the sha256's first 8>: recompile
   <agentId>, or promote <id> first`. An id with no module's entry anywhere
   passes.

## A landing

Given the packages of a landing's closure, in the closure's order
(each its agent id, whether it lands as installed, its needs, each an
id with the contract hash it wants when it wants one, its contract
hash and its compatible list), and the deployed entries, answer admitted
or the first refusal, package by package.

- A deployed entry of the same id without the package mark (`package`)
  while the package lands as installed: refuse `"<id>" is deployed
  from a local compile; installing over it would replace your own agent
  - remove it first (cernanto delete <id>)`. A deployed entry with the
  mark while the package is the author's own: refuse `"<id>" is
  installed from a package; deploying your own agent over it would
  replace the package - remove it first (cernanto delete <id>)`.
- A need with a hash whose id is in the closure or deployed is met
  when that package's contract hash equals the need's or its
  compatible list holds it, or when the sha256 hex of that entry's
  `contract` equals the need's or its `contractCompatibleWith` holds
  it. Refuse a need met by neither: `<id> needs <need> at <the hash's
  first 8 characters>, which is neither given nor deployed at that
  contract; deploy <need> at that contract first, or recompile <id>
  against the deployed one`. A need without a hash is met by presence,
  and a need whose id is nowhere is the install module's unresolved
  need.

## The standing conditions

Given the deployed entries, answer three conditions, each `{type, status
('True'|'False'), reason, message}`.

- `DependenciesSatisfied`: `True`, reason `AllPresent`, message `every
  dependency is on the plane` when every id in every entry's `uses` names
  an entry; else `False`, `MissingDependencies`, `missing: <the missing
  ids, sorted, joined ", ">`.
- `ContractsCompatible`, over THE STALE LINES, each line once. For each
  agent and each entry of its `usesContracts` whose dependency is a
  module or an interface, a pin that equals neither the sha256 hex
  of the dependency's `contract` nor a member of its
  `contractCompatibleWith` is the line `<agentId> pins <dependency> at
  <the pin's first 8 characters>; deployed is <the sha256's first 8,
  or none when the dependency carries no contract>: recompile
  <agentId>, or promote <dependency> first`. For each agent whose entry carries
  `package`, each entry of the package's `usesContracts` and
  `dependencies` maps whose dependency carries a `contract` is
  checked the same way, with the same line. For each runnable agent
  whose `uses` names a module while its `usesContracts` has no
  entry for it, the line is `<agentId> carries no pin for module
  <module>: recompile <agentId>`. `True`, `Compatible`, `every
  dependency pin matches` without a line; else `False`, `StalePins`,
  `<the count> stale: <the lines joined "; ">`.
- `AgentsVerified`, over the entries whose type is absent, `service` or
  `module` and that carry no `form`: `True`, `Verified`, `every
  service and module is verified` when each carries `verified`; else
  `False`, `Unverified`, `unverified: <the ids in the record's order,
  joined ", ">`.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
