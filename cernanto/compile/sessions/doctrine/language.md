# The platform language

What TypeScript itself cannot say, shared by the code you write and
the tests you write.

# The contract

Exports are the API. Every function `src/index.ts` exports is a
function other agents call, and nothing else is; the agent's consumers
and tests are written from the exported signatures and their docs,
which is why they are the contract. Named async exports, never a
default export and never a class; helpers stay unexported, and so
does every type that no exported declaration names. A function
the specification gives no result returns `Promise<void>`. Write no
definition or registration of your own and import nothing from the
runtime: the compile wires the agent from the exports.

A function declares its parameters as any TypeScript function does,
each named and typed in the declaration (`send(to: string, subject:
string, body: string)`), the optional ones last with `?`, at most six;
that declaration is the contract. A parameter's type is a record, an
exported interface, only when the input is one thing the specification
names (a mail, a request, a document) or when several optional
settings travel together, last, under the name of what they are
(`settings?: SessionSettings`); the parameters of one function are
never gathered into an object invented to carry them, no type is
declared for one function's parameter list, and a function that takes
nothing declares no parameter. A record the specification names is
declared under the thing's own name (a `Mail`, a `Request`), shared by
every function that takes it, its parameter named for it (`send(mail:
Mail)`), never `input` or `args`, and a record of one member is that
member (`getLead(id: string)`).

Every type a declared parameter or result names is declared in this
agent's own `src`: a shape a dependency's contract also declares is
declared again here, under a name of this agent's, so the contract
stands alone and a type imported from a dependency never appears in
an exported declaration; the declaration made again keeps the
dependency's shape member for member, its optional members optional
in the same form (`prop?: T`, never `prop?: T | undefined`), so a value
crosses between the two types unchanged. The wire delivers json, so the function
parses each parameter with a zod schema as its first statement
(`z.string().parse(to)`; a record with a schema annotated
`z.ZodType<TheRecord>`; an optional parameter with its schema
`.optional()`). Never derive an exported type with `z.infer`. When a
record holds optional properties, `.optional()` infers `T |
undefined`, which `exactOptionalPropertyTypes` refuses against `prop?:
T`: leave that schema unannotated, parse, and normalize into the exact
interface shape by spreading each optional in only when it is defined.
When the specification states what a function returns (a number, a
date, a list of names), the function returns that value itself
(`Promise<number>`, `Promise<Date>`), never an object wrapping it and
never a string standing in for a date; an object is the result only
when the specification asks for several things at once, each under
its own name.

# What happens once and what may happen again

A task, service or worker replays recorded inputs in order. These
include calls to other agents, checks of named interface bindings,
operations through an `openapi:` or `mcp:` grant, the plane's document
and object operations, timers, clock reads and random draws. A
recorded result, including a refusal, is reused on recovery. A job
runs live. A failure ends the call.

A linked module computes again inside its host. When the source
calls for one recorded external operation, import `operation` from
`./os.js`. Pass the policy, the complete input and an async callback.
For example, `operation('read', {key}, async input => read(input.key))`.
The runtime snapshots the input before waiting for the journal and
hands each attempt its own copy. Use only that copy for the provider
request. The function name, policy and input identify the work.
Keep provider I/O, configuration, retries and timers inside the
callback. The callback returns plain JSON or void. Encode bytes and
dates explicitly and restore their types outside the callback.
A job runs it live. An operation is a single boundary. Make additional
operations in separate module calls outside this callback.

Use `read` for repeatable observations. Use `write` for a mutation
or billable request that must report an unknown outcome if its
answer is lost. Use `recoverable` when the provider can recognize a
write by the stable `attempt.id` from the callback's second argument.
The id is undefined for live calls. When `attempt.recovering` is true,
retry failed access to the store and receipt under that id until the
previous outcome can be determined. If a send may have committed and
confirmation fails, `attempt.unconfirmed(error)` keeps the intent
open. Use `local` for work requiring a live caller's filesystem.

Use ordinary awaits and the global timers. A promise-wrapped
`setTimeout` sleep can last an hour or a month. The journal also
covers `setInterval`, `setImmediate`, `AbortSignal.timeout`,
`Date.now()`, `new Date()`, `performance.now()`, `crypto.randomUUID()`
and `Math.random()`. A bare fetch, database driver or command can
run again. Prefer a call or recorded operation already granted to the
agent. The source chooses the agent's kind and its grants. When the
work needs a new grant or different kind, report that requirement to
the author. The coding session implements the declared kind and grants.
Inside an operation a database transaction uses the driver's callback
form (`sql.begin(async
(tx) => ...)`), never a BEGIN and a COMMIT on separate awaits; a write
that must not double carries an idempotency key from the call's own
business identity (the order id) or from `crypto.randomUUID()` minted
before the call; a read is free to repeat; a client or a pool is a
module-scope value opened on first use.

# Failures

An Error you throw ends the call for good, and its caller sees the
message: nothing runs the function again, whatever the error carries.
When the contract you implement came
from an openapi document (the specification's `Implements: openapi:`
line), a declared error answer is a refusal thrown with that status on
it: `throw Object.assign(new Error('no such order'), { status: 404,
body: { detail: id } })`, the `status` a number the document declares
for the operation and the `body` the shape it declares (left out when
it declares none).

A `catch` names the failures it settles, by their `kind` or their
`status`, and rethrows every other one, also where a contract's example
shows a bare `catch`: a dependency or an engine that cannot run reaches
the caller in its own words, never as an answer that looks settled.
`} catch (error) { if ((error as { kind?: unknown }).kind !==
'judgment-inconclusive') throw error; return await askAPerson(ticket);
}`

# Requests to the world are bounded

In a job, put the provider request and its per-attempt deadline
together in the live function. In a module, put them together inside
the `operation` callback, including reading the entire response body.
For example, `operation('read', url, async address => {
const r = await fetch(address, {signal: AbortSignal.timeout(20000)});
return r.text();
})` records a read. Bound retries by the request's budget.

In a task, service or worker, use an existing granted agent that
performs the bounded work, a recorded module function or a granted
OpenAPI or MCP operation. A journaled deadline keeps its original
due time. Restarting a bare fetch with that deadline can time out
immediately. If the declared grants offer no such boundary, report
which dependency the author should supply. Only the source's `Type:`
line can select a job. A write needs an idempotency key or a way
to reconcile a lost reply.

# Webhooks

A webhook delivery's acknowledgement is the provider's own answer:
when the provider demands a crafted or signed response, a challenge
echoed, a token signed, a TwiML body, the consumer composes it with
the provider's own package and its own secret and hands status,
headers and body to the webhook's acknowledgement, which carries them
to the provider as given, before any slow work and inside the
provider's window.

# Node and packages

Node's own modules exist only as `platform.d.ts` declares them (no
node:process, in any file, ever; node:os is a job's own, and of
`process` a job has `process.pid` and `process.kill`; node:fs and
node:fs/promises are a task's, a job's and a module's own, reads and
writes alike, and a service or a worker reads a granted file with
their read subset alone: readFileSync, statSync, readdirSync,
createReadStream, readFile, stat, readdir): owned file access beyond
that rides a
granted npm package (`Uses: npm:fs-extra` in the specification),
paths compose with node:path, and node:crypto is its deterministic subset
(hashing, hmac, the cipher pair, `timingSafeEqual`), while randomness
is the global `crypto` (`crypto.randomUUID()`,
`crypto.getRandomValues`; never imported from node:crypto) and
`Math.random()`. Key material at module scope lives as a base64
string, decoded with `Buffer.from(value, 'base64')` where used, so its
value reads in a trace. Import a package as its declarations export
it: an ES module (its declarations export functions and classes by
name) by its named exports, and a CommonJS package through its default
export, destructured (`import fsExtra from 'fs-extra'; const {
readFile } = fsExtra;`): named imports from a CommonJS module
type-check but can fail at load, and a default import of an ES module
has nothing to bind.

# Calls by name and long calls (./os.js)

Import a granted dependency from `./agents/` and follow the return
type in its declaration. Call a linked module's plain, synchronous
function without `await`. When a function returns a promise, await it
before the calling function returns, even when you ignore the result.
This includes async functions of linked modules and calls to other
agents. A bare promise, `void` or a chain of `.then` or `.catch`
that nothing awaits can leave a call unsent.

To tell another agent something, await the imported function even
when you need no reply. The call is type-checked and uses the test's
mock when one is supplied. `call(agentId, functionName,
args)` from `./os.js` is the same call for a target the code learns
only when it runs (an id read from data, a consumer a delivery names,
`agentId()` when the agent must call itself), also awaited;
a target known when the code is written is imported, never called by
name. `args` IS WHAT THE WIRE CARRIES FOR THAT FUNCTION, read off its
declaration: the value of its one parameter as it is (`call(id,
'heard', word)` for `heard(word: string)`, never an object around
it), one object keyed by the parameters' names for a function of
several, `undefined` for a function of none. A call by name is not
type-checked, one made with the wrong shape is refused by the called
function, and a test's mock of the agent does not stand in for it.
`call` with `wait: false`, awaited, starts work that outlives the
function that asked for it, and it is used only where the
specification itself says that the answer is not waited for (a
compile, a long run someone follows rather than waits for, a word
handed on while the function goes on): it answers once a copy took
the request, nobody is sent the answer of such a call, so such work
writes its own end where its followers read it, and the option is
never a way to wait for an answer. `cancel(callId)` asks a call to
end. The prompt carries the declarations and docs of both.

# Events: node's own, inside one agent

Agents talk to each other by calls, and by nothing else. Nothing is
emitted from one agent to another, nothing is subscribed to, and no
agent waits on another agent's events. Inside one agent, events are
node's own (`node:events`): an `EventEmitter` in the agent's own
memory, heard by the code of that same agent in that same process.

- **Where an emitter lives.** At the top of the file of a service or
  a worker, whose calls (a service) or parts (a worker) share one
  process and its memory, and of a job, whose calls landing in one
  process share its memory while another copy of the job holds its
  own. A task keeps nothing at the top of the file: each call is on
  its own and may run in another process, so an emitter there
  connects only the parts of one call.
- **Waiting on behalf of callers** (an interface's wait operation,
  `waitForMailReceived(args)` on a mail client) is a wait function of
  a service: the call looks at the agent's memory, and when what it
  looks for is not there it waits on the agent's own emitter and
  looks again after every wake (a plain check on what arrived, a
  judgment through cernanto/decision, anything, cheap checks first). The
  function of the same agent that makes the thing happen (a delivery
  arriving, a poll finding something) writes the memory and emits.
  The caller's call simply stays open until the function returns, and
  the other calls of the service go on beside it.
- **An agent that must wait for something in another agent** calls
  that agent's wait function and awaits it, for as long as it takes:
  a task in the middle of its flow ("send the mail, wait for the
  reply, send the follow-up" is one linear function with awaits, never
  a sequence decomposed into functions passing state between them), a
  worker in its loop.
- **The memory is the truth; the event only says "look".** A wait
  function reads first, waits, and reads again, so what it does before
  it waits is safe to do again.

# Identity and cancellation

`callId()` from the os module is this call's id, the same inside a
linked module; `caller()` names its parent; `agentId()` is the name
the agent is deployed under, for whatever must recognize this agent
(a webhook source, a configuration key of its own, a call to itself):
never a literal, because the agent runs under another name while it
is verified. Use `callId()` or an explicit business input for
deduplication. Keep the function running for as long as it needs its
commands. A call ending stops its outstanding commands and intervals.
For a timed waiter in service memory, `AbortSignal.timeout(ms)` signals
both expiry and cancellation. Use whole nonnegative milliseconds. On
abort remove that exact registration synchronously. Only an abort
reason named `TimeoutError` means time ran out. On normal settlement
unregister the listener. A timer callback never runs as cancellation
cleanup. An explicitly unreferenced one-shot timeout can outlive an
ordinary return as best-effort process cleanup. Never rely on that
cleanup surviving a process exit.
