# Writing Cernanto agents

Write each agent in a Markdown file named `<id>.cern.md`. Its path from
the workspace root gives its ID, so `payments/recovery.cern.md` defines
`payments/recovery`. Use the `# Title` heading for readers. Start the
prose with one sentence describing what the agent does. That sentence
also appears beside its ID in the UI, search results and registry.

The default agent is a task. A deploy compiles its English into TypeScript
and normally runs tests before shipping it. [Other types](#how-the-agent-lives)
have different execution and testing rules. Use `Type:` for an agent other than a task.
List its dependencies under `Uses:` and what it implements under
`Implements:`. Under `## Tests`, describe the cases to check and
which dependencies the tests should use or mock. You can do all of
this without writing code.

```md
# Payment Recovery

Type: service

Uses: mcp:https://mcp.stripe.com, notifications/telegram-send

When a failed payment is reported, check whether the customer has any
successful payments in the past. If they do, wait 5 minutes, charge
the payment once more and answer whether it recovered. Otherwise
notify the risk team on Telegram. Keep the payments already charged
between calls, so the same failed payment is never charged twice,
even when it is reported again.

## Tests

Uses: npm:@faker-js/faker

Generate the customers and payment histories; never hand-write
fixture records.
```

The compile prints what the source declares before it writes anything:

```
payments/recovery  plan  reads a service, from the Type: label
payments/recovery  plan  reads Uses: mcp:https://mcp.stripe.com, notifications/telegram-send
payments/recovery  plan  reads the tests; Uses: npm:@faker-js/faker
```

## What to write, and how much

One to three short sentences, most of the time. Say what the agent
does, in positive sentences: what it is given, what it does with it,
what it answers, and what it refuses. Write the instructions the
person responsible for the work would give a colleague, and a rule
only when it changes an outcome someone cares about; a sentence that
has to be read twice is split or rewritten. Every branch you care
about is a sentence (the happy path, the refusal, the duplicate);
every branch you leave out, the code leaves out too. Give a case that
matters a sentence of its own: inside a long paragraph, the session
that writes the tests can miss it. A source grows with
the branches it cares about and can run long; what it never
carries is two jobs, which is two agents, one using the other.

Grant what the agent works with, and never say how to work with it. The
[coding assistant](RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services) that compiles your source reads
the dependency's contract, the
tools of an MCP server, the operations of an OpenAPI document and the
API of an npm package, and looks up a library's official docs on the
web. It also knows the platform: how to wait a month at no cost, how
to retry, how to keep a write from doubling, how to read a file you
named. Write only what it cannot know: which account, which policy
and its thresholds, the order of the steps, what each branch answers
or refuses, the business identity a write must not double under, a
language, a time zone, a cadence.

Keep a sentence if a test can check it from outside the agent. If the only
way to check it is to read the code, delete it. Each sentence is a promise.
The tests check it, the compiler updates the code when it changes, and a
failure is judged against it.

Specify an implementation only when the choice makes a visible difference.
For example, a caller can tell whether it gets one reminder or two. The grants
often settle how the agent works. Without a webhook grant, it polls. If you
grant the provider’s npm package but omit its MCP server, it uses the SDK.

The same agent twice. The first tells the coding assistant how to use
a library it already reads; the second says what the agent does:

```md
# Slack Send

Uses: npm:@slack/web-api, cernanto/auth

Create a WebClient from the @slack/web-api npm package with the bot
token read through cernanto/auth under the account "slack", call
chat.postMessage with the channel id and the text, and return the ts
field of the response as the message id. On a rate_limited error,
wait the Retry-After seconds and try again.
```

```md
# Slack Send

Uses: npm:@slack/web-api, cernanto/auth

Send a text to a Slack channel on the connected Slack account, and
answer whether it was delivered and the message's id.
```

Grant an agent and stop there. Say `text/fact-check` answers whether a
claim about the world is true, with the sources it read. This agent
grants it once, on its `Uses:` line, and says only the work: the coding
assistant reads the checker's contract and calls it where the work needs it, so
the prose neither names it nor says how it is asked, and repeating
what the checker does would be a second copy of its contract to keep
in step:

```md
# Facts

Uses: cernanto/llm, text/fact-check

Given a text, pick out its claims about the world, rewrite each as a
complete, self-contained statement, check the claims at the same
time, and answer the ones that are true.
```

A sentence names a granted agent only when the name is itself a fact
the code needs: an implementor to pin or to fall back on, an id that
arrives as data. Which of several agents takes a step is said by the
work itself ("a refund goes to the refund desk, a question the
handbook might answer to the helpdesk").

The order of several asks is the one word about how that is worth
writing: judgments and calls that do not depend on each other run at
the same time, and a judgment takes seconds on a language model and
well under one on a decision engine. Say "one after another" where
the order matters, and "at the same time" where a reader might
otherwise take the sentences for an order.

## Your project

A workspace is a folder, usually a git repository: the sources, the
files they name beside them, and the compiled agents. An agent's id
is its path from the workspace root. A `cernanto.json` file marks
the root (`{"version": 1}`), so a command works from any folder
below it; without one, the folder you run `cernanto` from is the
root. A command reads all of the workspace, so keep your agents in a
folder that holds them alone: your home folder is refused as a
workspace. A repository that holds other things beside its agents lists
their folders in the marker (`{"version": 1, "folders": ["agents"]}`),
and a folder with a marker of its own is a workspace of its own.
Nothing else is generated, and nothing is ignored.

```
acme-payments/
  cernanto.json                     the workspace's root
  .gitattributes                    *.cern binary, * -text
  notifications/
    telegram-send.cern.md
    .cern/telegram-send.cern        the compiled module
  payments/
    reconcile.cern.md
    .cern/reconcile.cern
    recovery.cern.md                payments/recovery, an agent with files of its own
    .cern/recovery.cern
    recovery/                       its folder, named for it
      notify.cern.md                payments/recovery/notify, a part of its own
      prompts/judge.md              a file its source names: recovery/prompts/judge.md
      .cern/notify.cern
```

**The compiled agent is source.** When a deploy compiles an agent, it writes
one `.cern` file in a `.cern/` folder beside the `.cern.md` file. Commit both
files together. A recompile costs minutes and money and never answers the same
code twice, so the package is the record of what was verified.

The package holds the code the model wrote, the tests that passed, the
contract and the exact dependencies used at compile time. These include each
npm version and its dependency lock, the hash of each agent contract and the
documents behind the APIs the agent names. The package also holds a copy of
the source as `agent.cern.md`. If the verified package is current, Cernanto
can deploy it without compiling. When you [edit the source](#changing-a-deployed-agent),
the compiler compares it with that copy.

Never edit a package or ignore its folder. Mark packages as binary in Git
with `*.cern binary` in `.gitattributes`. The compiler compares the exact
bytes of the source and the files it names. If Git changes line endings on
checkout, as Git for Windows can do, every affected agent looks changed and
compiles again. To prevent that, add `* -text` to the same file, or use
`agents/** -text` to cover just one folder in a larger repository.

- **An agent's own files live in the folder named for it,** beside its
  source: the prompts and data it names, the OpenAPI document it
  implements, and a part of its own (`payments/recovery/notify`),
  whose id is its path. The source stays beside the folder, named for the
  agent, never `agent.cern.md` inside it. Files several agents share
  live in a folder above them. An agent's id is its path, so a source
  moved to another folder is another agent: it compiles anew under its
  new id, its package left behind, and `cernanto delete` retires the
  old one.
- **Promotion is a deploy of the same commit onto another plane,** or
  into another [namespace](#namespaces-several-copies-on-one-plane) of
  the same one: the bytes the first verified land as they are, in
  dependency order. A namespace can do it by itself:
  [connected to the repository](run/GIT.md), it deploys the commits of a
  branch as they come, with nothing compiled.
- **Git then works on two trees, with two commands.** `git pull` in
  your folder changes files, and `cernanto git pull` changes what runs
  in a namespace. Write in the folder and deploy from it as before;
  `cernanto git` is for the namespaces that nobody writes in from a
  folder: production that follows a branch, or a colleague's who works
  in the web UI.
- **Agents that are not yours land the same way:** a package from the
  registry, or a package file, is kept in your workspace root's
  `.cern/` folder and committed like your own, and so is every package
  the plane pulls from the registry for an agent of yours: a `Uses:`
  line that grants a published agent is enough, the deploy installs it. An id
  with a source in your workspace has one road, its source.
- **A published agent taken as source is yours:**
  `cernanto registry get <name>` lays its source beside its package in
  your workspace, with the files it names, and
  `cernanto registry get <folder>/` does it for every agent under a
  folder. A deploy lands it with nothing to compile, and from then on
  you change its sentences like your own; a later version of the
  registry no longer lands over it.
- **The source of any package is one command away:**
  `cernanto source <id>` prints the source an agent was compiled from,
  deployed, in your tree or in the registry, and
  `cernanto source <id> --to <folder>` writes it under that
  folder with every file it names, each at its place, for a review, a
  copy to keep, or a start of your own. An agent written in the
  plane's [web UI](UI.md) is taken to a folder the same way.

## Namespaces: several copies on one plane

A plane holds its agents in namespaces, so the same workspace stands
on one plane as staging and as production, or once for each engineer
or team, under the same ids. No source says a namespace: a source
names the agents it uses by their ids, and an id reaches an agent of
the same namespace or one of the agents under `cernanto/`, which every
namespace shares. Every command acts in the namespace `default` unless
`-n <namespace>`, after its verb, names another, so you need none of
it to begin. [Run staging beside production with
namespaces](NAMESPACES.md) has the commands, what each namespace keeps
and its limits.

## How the agent lives

Most agents are the ordinary kind, a task: each call is its own
world, nothing carries to the next, and the plane runs as many copies
as the calls need. You write nothing about that. Six kinds beside it
change how an agent runs, and an agent that is one of them says so on a
`Type:` line, one line in its head, the kind's one home; an agent
without one is a task, and the prose still says what the kind means
for the work ("keep one count for everyone who calls this agent"):

| Type:     | When                                                                        |
| --------- | --------------------------------------------------------------------------- |
| task      | the default, with no line: each call its own world, scaling out and to zero |
| service   | it keeps its own state between calls, or a call waits for another           |
| worker    | nobody calls it; it runs on its own time                                    |
| job       | one live run, nothing in it recorded, never resumed                         |
| module    | it runs inside the agents that use it                                       |
| interface | a contract alone that other agents implement                                |
| loop      | no code: a coding assistant does the work at each call                      |

The compile prints the kind for every agent, so look at the line when
it matters, and `cernanto ls` lists it:

```
examples/basics/counter  plan  reads a service, from the Type: label
examples/basics/clock    plan  reads a worker, from the Type: label
examples/basics/usher    plan  reads a task
```

A kind written anywhere else, a sentence ("A service.") or a word in
the file name (`digest.worker.cern.md`), states nothing: the sentence
is prose and the name is an id with a dot, which the compile refuses.
Changing how an agent lives is changing the line.

What each kind means on the plane, for when you want the detail:

- **task**: every call is its own world; nothing carries to the next
  call, so calls run in parallel and the plane scales the agent across
  cores and servers, down to zero when idle. A crash replays the
  call: its recorded calls are answered from the journal and
  everything else (a fetch, a query, a command) runs again. A failure
  the code throws ends the call for good. It fits
  lookups, judgments, notifications, the reach of systems that
  remember for themselves, and deterministic tools (files in, files
  out). A task waits by calling a service's wait function, or holds a
  wait on the world (a provider's push, a poll, a moment) inside its
  own call; that wait says nothing about its kind.
- **service**: the one kind that keeps state. What it remembers
  survives between calls and across crashes and restarts of the same
  version. A new version starts with fresh memory, so what must
  outlive a redeploy lives in an agent that owns storage. The wait one call holds and
  another call wakes belongs here (a human approval, a message into an
  open conversation). It serves its calls side by side: a call that
  waits holds nobody up. A wait is a sentence ("waits until the
  approval arrives, or the time given passes"); how the code waits is
  the coding assistant's.
- **job**: a callable operation that runs live, a command-line tool
  whose changing answers steer the work. A failure ends the call, and
  so does a process that dies mid-call: nothing runs the body twice,
  and a caller that tries again makes a new call, so say what must not
  happen twice (a payment, a message) and the code keys it. A job is
  one process, always up: the plane never adds a second copy and
  never parks the one. It keeps memory for the life of that process,
  gone with the process (a fact that must outlive it lives in an agent
  that owns storage), and may use modules and implement interfaces.
- **worker**: a program the plane runs; it starts when deployed, keeps
  its own time in its own words ("every weekday at 18:00"), and no
  other agent may use it. If others need it, it is a service.
- **module**: a capability that runs inside whichever agent uses it,
  like a library function ("render an invoice PDF", "price a quote"),
  with no state of its own and no write of its own that must happen
  once (a send, a charge: a task's). Prefer it when two agents
  would otherwise describe the same how-to, or to keep one
  integration's details out of a busy service.
- **interface**: a contract with no body that several agents
  implement, one per provider, so their callers need not know which
  providers exist. A source that grants `email/client` reaches email
  clients; one that names it on its `Implements:` line is one of
  them.
- **loop**. The compiler produces a contract without generating code. On
  each call, a coding assistant takes the source as its instructions and
  the grants on the `Uses:` line as its tools. It chooses the steps as it
  works. Use a loop for open-ended work where you can’t specify the steps
  in advance. The plane runs it as a task. Each call is independent, and
  the loop can scale out or down to zero. See [A loop agent](#a-loop-agent).

The compiler enforces these rules for each agent type.

- A task can’t keep memory between calls. If it does, the compiler names
  the task in the error.
- Other agents can’t use a worker as a dependency.
- An interface can’t have a body.
- A loop can’t grant a package or an API document.
- Services and workers can’t run commands. If they need to run one, they
  call a task or job that can.

Give each agent one responsibility. If several agents share a procedure,
put it in a module. Use a task for a step that needs to scale independently
or that you want to call and test on its own. Use a service for memory and
waits. If several providers offer the same capability, define an interface.

Each part has its own tests. When you change one part’s instructions, only
that part needs to recompile. Deploy the top agent to compile or deploy all
its dependencies.

## What an agent works with

Everything an agent works with is granted on its `Uses:` line: a
compile refuses code that imports an agent, a package, a document or a
server the line does not name. Node's own modules are the exception,
and [the security model](inside/SECURITY-MODEL.md) says which of them
each kind of agent may use. The entries follow the colon, separated by
commas, or stand one per bullet under a bare `Uses:`. The line is what
the compile reads, so the prose says what
the agent does and never writes an entry's url or package name again;
the coding assistant reaches each grant where the work needs it:

- **Another agent**, by its id: `payments/ledger-lookup`, in your
  workspace or already running on the plane. One installed from the
  registry may carry a version (`acme/fact-check@^2.0.0`, the newest 2.x). A
  worker is never granted, and an agent never grants itself.
- **An MCP server**, by its url: `mcp:https://mcp.stripe.com`; its
  tools become typed functions.
- **A local MCP server** starts with the command named on the grant, for
  example `mcp:LOG_LEVEL=info my-mcp-server`. Replace `my-mcp-server`
  with a program installed on each machine that can run the agent.
  The command takes the rest of the line. Put it last or on a separate
  bullet. The server runs as a child process and exposes typed tools.
  **Keep secrets out of the command.** Every `NAME=value` here is plain
  text in the source and package, including any published copy.
- **An OpenAPI document**, by its url:
  `openapi:https://developer.godaddy.com/swagger.json`; its operations
  become typed functions, and a document that authenticates asks the
  operator for the account itself on the first call.
- **An npm package**: `npm:grammy@^1`, `npm:pg`, `npm:dayjs`. Say the
  major: the code is written against one major's API. The version a
  compile installs rides the package with the lock of its closure, and
  every later compile of the agent keeps it; `--recompile` writes the
  code again and installs the newest the grant allows. There is no
  lockfile in the workspace. A package that compiles or
  downloads at install runs its install scripts on the plane as npm
  does on your machine (one compiled from source needs the plane's
  toolchain); an operator turns them off with npm's own
  `ignore-scripts` setting.
- **An account**, through `cernanto/auth`, granted like any agent: the
  agent asks the operator for an account of its own on first use. The
  prose says what the account is and what it must allow (a restricted
  key that may write refunds; a bot allowed to post), never the
  provider's console steps: the compile reads the provider's own page
  when it writes the ask, and steps written into a source go stale. A
  login is kept once the provider took it: one that fails in a deploy's
  tests before that is asked for once more, and one that worked stays
  while the compile repairs the code.
- **A file or a folder** of your workspace: `file:prompts/judge.md`,
  `file:notes/`, a path from the source's folder, the agent's own folder
  the usual place. A file several agents share is written by its path
  from the workspace root, with a leading `/`. It ships inside the
  agent and is read as files: prompts, templates, lookup tables,
  anything the code needs verbatim, kept out of the prose.
  Workspace uploads skip `node_modules` and names that start with a dot.
  Keep granted files outside those folders. Each path must be either a
  file or a folder across the whole deploy. For example, `shared` cannot
  be a file if another grant names `shared/terms.md`.
- **The built-in agents** below, by their path like any agent.

What to grant for a service is found by a search. `cernanto search`
reads the agents your plane runs, the registry's agents, the MCP
Registry, a directory of public OpenAPI documents and npm, and prints
each thing it finds as the entry to write on `Uses:` with what it says
of itself, the lists in the order above. An agent is found by its id
and by its description, the first sentence of its source:

```
cernanto search stripe         every list, a few of each
cernanto search mcp jira       one list: agents, registry, mcp, openapi or npm
```

The web UI's `Uses:` field searches the same lists.

The compile prints the line before it writes anything:

```
payments/notify  plan  reads Uses: payments/ledger-lookup, npm:grammy@^1, mcp:https://mcp.stripe.com
```

### The labels

An agent's source declares its premises with five labels and one heading, and a
program reads them, so the same source means the same thing on every
plane and a mistake is refused where it stands:

- `Type:` once, in the head, when the agent is not a task.
- `Uses:` once in the head, what the agent works with; `Implements:`
  once in the head, the interface it is one of or the OpenAPI document
  it serves (`openapi:orders/openapi.yaml`).
- `## Tests` once, and under it the tests' own `Uses:` (a tool only
  the tests use) and `Mocks:` (the agents the tests replace), then the
  sentences about testing.
- `License:` and `Copyright:` once, usually last, under an optional
  `## License` heading.

A label is spelled exactly: the capital, the colon right after the
word, no bold. A near miss is refused with the spelling meant, so a
typo never reads as prose: `"uses:" is not a label; did you mean
"Uses:"`, and `## Testing` gets `did you mean "## Tests"`. A line
inside a fenced code block is an example, never a label, so a source file
may quote another. Everything else in it is prose, yours;
only a line of prose that happens to open with a label's own spelling
(`Type: ` at the start of a wrapped line) reads as the label, so
start such a sentence another way.

## The built-in agents

Every plane starts with these under `cernanto/`; they are agents like
yours, named, listed, traced and replaced the same way. An agent reaches
them by granting them on its `Uses:` line, by their path:

- **decision** (`cernanto/decision`) returns a value that the code uses to
  choose a branch. Describe one decision per sentence. For a yes or no
  answer, write "decide whether the customer is entitled to a refund".
  For one of several options, write "classify the message as billing, shipping or technical".
  For a level, list the choices from least to most, as in
  "rate the incident cosmetic, inconvenient, blocking or data
  loss".

  A filter keeps only the matches, as in "keep the articles
  that answer the question". A ranking puts the best match first, as in "order the candidates
  by how well they fit".

  If the evidence doesn’t settle the question, the call fails. When that
  matters, describe how to handle it
  ("when the handbook does not answer it, say so"). The operator chooses
  a language model or a decision model for the plane. Grant
  `cernanto/decision` in the source. Leave the engine choice to the
  operator. Don’t name the engine or read a setting to select it.

- **llm** (`cernanto/llm`): what only a language model does: a value
  read out of content ("read the total off the receipt", "the date the
  mail names"), a list written ("list the claims the text makes"), text
  written ("write the reminder as a friendly message"). Pictures and
  documents count as data too. An attachment or a file read as bytes
  reaches the judgment unchanged. Both the language model and the decision
  agent use only the facts the code supplies. The model reads the language and
  never fills in facts from memory. If a judgment needs a threshold, a
  provider’s code definition or the date of a message, supply it in the
  source, a file it names, a setting or a search. Without a required
  fact, the judgment fails.
- **search** (`cernanto/search`): web-consulted answers, for
  questions needing current outside information.
- **auth** (`cernanto/auth`): keep credentials out of source. Grant
  it, name the account in prose ("through Stripe", "on Telegram"), and
  the agent asks the operator for it on first use; the call parks until the operator
  answers. One account per provider needs no name; a second one is
  named, and the source says which ("the Google account named billing").
- **webhook** (`cernanto/webhook`): the agent is its own endpoint. It
  asks for the url to hand the provider, waits for each delivery and
  answers it with the reply the provider should see; your source says
  whose deliveries it takes, what each does and what to reply.
- **config** (`cernanto/config`): the settings the operator writes for
  your agent, each under your agent's id, `<your agent id>/<name>`
  (`cernanto config examples/workflows/helpdesk/bot channel=C01`). Your source
  names a setting by its bare name ("the channel the configuration
  names under `channel`"); the plane keeps it under your agent's id,
  and your agent reads nothing else. Its own durable state is its
  records.

## Reaching the outside world

A task, service or worker replays its code after a crash. Calls to other
agents, interface checks, granted OpenAPI or MCP operations and the
plane's storage operations return their recorded results. Code in
a linked module runs again under its caller's journal. Timers keep
their original deadlines. Clock reads and random draws return their
recorded values. A raw fetch repeated after recovery can meet an
already expired deadline. Keep the request and its per-attempt timeout
in one recorded operation or call a live job. For a POST, check for a
previous success before asking again after an uncertain response. An exception from an
agent function ends that call. Only an explicit new call asks the
function to try again.

Generated OpenAPI operations retry transient failures of GET, HEAD and
OPTIONS. The runtime also retries reads declared by an MCP tool’s
`readOnlyHint` in the granted listing. Verify that declaration when
choosing a server. A write can retry a failed connection setup, a
failed tool startup, HTTP 408, 425 or 429, or a 503 carrying a valid
`Retry-After` delay. These policies assume the provider declined the
request. Use a stable business reference where the provider supports
one. If the connection breaks after dispatch or a server error leaves
the result uncertain, check the provider for a receipt before asking
for the write again.

For a module that does its own I/O, name one external operation per
function in the source. Say whether it is a repeatable read, a write
with an uncertain outcome after a crash, or a write that can be
recovered by a stable operation ID. Describe how the provider recognizes
an earlier success. The compiler gives modules the [operation API](inside/JOURNAL-AND-SNAPSHOTS.md#what-the-journal-holds-and-nothing-else)
for this purpose. Pass the full input at entry. Use the callback's private
copy for the work and return JSON or void. Keep local file transfers
in a live job and additional operations outside the callback.
A module's ordinary calculations still run on replay.

The plane's document store can recognize a write even if the process
stopped between committing it and recording the reply. An object write
without a confirmed outcome may require reconciliation. Check the
external state before requesting another write. Keep file transfers
that require machine-local paths in live jobs. A journaled body refuses
`getFile` and `putFile` before touching either path.

Await each agent call. For a publish, await the acceptance with
`wait: false`. A journaled function that returns before a call has a
durable request or outcome fails with the name of that call. Once
recorded, a request remains due until acknowledged. Reusing the same
position with a different target, arguments, key, host, binding or
delivery options fails replay. Await each storage mutation and prompt
as well. Returning with one still pending fails the function, and the
external effect may already have happened.

The built-in coding assistants record each `oneShot` separately. A completed
request replays its original answer or refusal, including a rate limit
after the provider exhausted its retries. If a process dies after dispatch
and before the reply is durable, check the provider before making a new
request. The runtime cannot infer whether the provider billed it.

A bare fetch, query or command can run again. Keep it in a recorded
operation or behind an agent call. Use a job
when changing results from a live tool steer the work. A transaction
belongs inside a single exported function and uses the database's
transaction facility.

For example, put charging a card in a separate `payments/charge`
agent. Once the caller records the answer, replay reuses it. The
provider might have charged the card before a crash interrupted
recording. Use the order or payment id as an idempotency key so a
repeated request cannot charge the card twice.

```md
# Orders database

Uses: npm:pg

Run one query at a time against the orders database with the pg npm
package and answer its rows. Run a transaction as one call: the
statements given, all or none. Every write is keyed by the id it is
given, so asking twice writes once.
```

## Events, waiting, and time

A call that ends stops its outstanding timers and intervals. In a timed
service wait, a deadline signal lets the service remove the exact waiter
when its call is cancelled or its time expires. Only a `TimeoutError`
indicates expiry. An unreferenced one-shot timeout may finish cleanup
in the same process after the function returns. Process exit can lose
that cleanup. Keep business decisions and changes to service memory
inside the call.

- Agents talk by calls. An agent that lets others wait for something
  exports a WAIT FUNCTION ("waits until a reply arrives on that thread,
  or the time given passes, and answers it"); inside a service that
  wait is the coding assistant's code over the service's own memory, and no event
  travels between agents. Whether an arrival matters is a sentence the
  code checks after each wake ("only mail from that customer").
- Waiting on a capability is an ordinary function of its interface: a
  mail client interface declares "wait for the next incoming mail,
  filterable by sender and subject", each provider implements it, and a
  consumer calls it ("wait up to three days for the reply from that
  address, remind once").
- A task waits by calling a service's wait function: each of its calls
  runs alone, so nothing one call does can wake another. A job
  subscribes to no other agent's events: a durable agent owns a wait on
  a caller's behalf and calls the job.
- An agent that uses `cernanto/webhook` asks for the URL where providers
  post events. It calls the wait function to receive the next event, then
  acknowledges it with the reply the provider should see.

  If no wait is open, the provider waits up to thirty seconds for your
  agent to open one and receive the event. After that, the provider must
  post again. To receive every delivery, keep a wait open. Open the next
  wait before you start slow work.

  The same event can arrive twice. For an action that must happen only once,
  remember the provider’s event ID. In your source, write the rule the agent
  must follow, such as "never fulfil the same order twice".

- Waiting on the agent's memory is cheap and durable: "if no reply
  arrives, send one reminder". A wait for time ("wait 5 minutes",
  "within 3 days") is a plain `setTimeout`, durable across a crash:
  the fresh process waits what was left of it. A redeploy of a service
  does one of two things to a call that waits. A call that waits only
  on the service's memory starts again in the new version, from its
  first line and with fresh memory. A call with a timer armed, or a
  call to another agent outstanding, finishes on the old version, and
  a call made later to wake it, such as a person's approval, goes to
  the new version, which holds no such wait. So a deadline that must
  survive a redeploy rides the call that starts the wait, a moment in
  its input, and a wait that must survive one lives in an agent that
  owns storage.
- The clock is UTC and the locale C.UTF-8 on every plane, the laptop's
  included, so a call replays the same wherever it runs and a test
  passes the same on the laptop and the servers. A procedure that needs
  a company's local time names the zone ("in Tokyo time"), and the
  code formats with it.

## Tests

You usually write nothing about testing. The compiler derives the
tests from the source's own prose, runs them live against the deployed
agent, and will not ship code that fails them: what your source states
is the test plan, and a case that must be covered is a sentence under
`## Tests`.

Say how the agent is tested only for what the derived tests cannot
know, and say it in one place: under a `## Tests` heading at the end
of the source, the one home of testing sentences. What you say there
becomes the plan: once the source says how it is tested, the tests prove
what those sentences describe and nothing more, so name every case
you want proved ("prove the four roads: a refund, a late order
refused, a used item refused, an exchange handed to a person"). What
the derived tests cannot know:

- something you want tested in a specific way ("prove the posted
  bytes leave the plane and come back through the front");
- a fact testing needs that the behavior does not carry (a url to
  hit, a sandbox account, a wait that lasts a minute in a test);
- a tool only the tests use, granted on the section's own `Uses:`
  line (`npm:@faker-js/faker` to generate the customers). That line is
  everything the tests may use beyond the agent itself, so grant
  `cernanto/decision` there when your tests judge meaning, and
  `cernanto/llm` when they read text; without it, a machine-only
  agent's tests assert structure and exact values.

```md
Refund the order once, however many times the request comes.

## Tests

The same request sent twice refunds once.
```

Never use testing sentences to restate what the source already says;
expectations that belong to the behavior are said as behavior, where
they bind the code as well as the tests.

**Testing an agent that reaches a real service.** Its tests need what the
source must not carry: an address, a conversation, a project key. Put
those in the configuration at the tester's place, `<your agent
id>/tests/<name>` (`examples/connections/jira/tests/project`), set once
per plane by its operator, grant `cernanto/config` on the Tests section's
`Uses:` line and say that the tests read them, by their bare names. A
deploy whose tests read one that nobody set stops there, changes
nothing, and prints the line that sets it (`cernanto config <your
agent id>/tests <name>=<value>`); the next deploy runs the tests as
they were written. When the proof needs the other side (a mail
received from another mailbox, a comment by another user), connect a
second account of the same provider under the name `tester` and use
it through the same account argument. An agent whose proof is
complete alone (a query, a refund in test mode) needs one account.

### Mocks: when a dependency must not act, or must answer on cue

Tests run your agent and its real dependencies by default. The Tests
section's `Mocks:` line names the dependencies the tests replace with
a mock, for one that must not perform its real actions or one whose
response you need to control. Any agent your source grants can be
replaced; an agent your agent reaches only through another agent is
that agent's to mock, in its own source:

```md
## Tests

Mocks: acme/erp-post
```

That alone keeps the derived tests, with the ERP replaced by a mock the
test session writes from the ERP's contract. A program holds each mock
to the contract it stands for, a test that reaches the real dependency
anyway fails, and the deployed agent has no mock. Say more when a
controlled response needs saying:

```md
## Tests

Mocks: acme/erp-post

The ERP refuses a posting into a closed period and accepts every
other one. Prove the desk parks a refused entry for a person and
never posts it twice.
```

Live means the actual implementation, with synthetic test data, a test
account on the plane, or the demo company. Reach for one of those
first.

| Situation                                                                                                          | Guidance                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| A dependency classifies text, extracts document fields, searches, or makes a judgment you want verified            | Keep it live. Its actual interpretation matters.                                                             |
| A dependency queries a database or returns a document or report your agent interprets                              | Prefer live with test data. A replacement could invent a format the real system never returns.               |
| A dependency sends messages, changes access, refunds money, or deletes data                                        | Use a real test account when one is available. Otherwise, mock the dependency whose actions must be avoided. |
| You need a particular refusal, empty result, or partial failure that the real dependency will not reliably produce | Use a mock to supply that outcome.                                                                           |
| A dependency is unavailable or too expensive to exercise                                                           | Consider a mock, provided its contract defines enough behaviour to write a meaningful replacement.           |

Keep the judgment running and replace the action you need to protect.
If `acme/review-order` calls the AI and then `acme/erp-post`, mock the ERP
and let the reviewer run. If you mock an AI-backed agent, the test covers
its caller. The AI-backed agent itself never runs in that test.

A mock replaces the entire dependency. If a dependency both reads important
data and writes changes, a test account may be a better choice. Use a mock
only when the contract tells you enough to reproduce the answers. If you’d
need a private prompt or an undocumented format, keep the dependency live.

Platform agents stay live with one exception. A mock of `cernanto/config`
can supply the test’s own fixtures, such as a loopback endpoint or model name.
Those values come from the test, so the mock hides no platform behavior.

You can mock only an agent the source already uses. A mock can’t give the
production code access to another agent. The deploy reports whether it
verified the agent live or with mocks and names the agents it mocked.

## A module and its user

`billing/invoice-pdf.cern.md`:

```md
# Invoice PDF

Type: module

Uses: npm:pdf-lib

Render an invoice, its lines and its totals, as a PDF, and answer the
bytes.
```

Any agent can now grant `billing/invoice-pdf` and say "render the
invoice".
In that agent's tests the module's
code runs for real, in process, as does every agent that agent uses,
unless the source says the tests replace one with a mock.

A module deploys on its own, like any agent, verified by its own
tests. Deploying an agent that uses it compiles the module too when it
is in your folder and not yet deployed, or compiles against the
deployed module's contract. Change the module's body and deploy it:
every agent using it rolls onto the new bytes with no recompile. A
change that only adds a function to its contract does the same; a
change to what an existing function takes or answers, a field added to
an answer among them, is breaking, and recompiles the agents that use
it, or goes out under a new name. One
version of a module runs per plane.

A module is called where it runs: inside a task, a service or a job
that uses it. A worker takes no call, so a worker that uses the module
is not one of them. To try one function, name the agent with `--in`:

```
cernanto call billing/invoice-pdf render --in billing/desk invoice:='{"number": "A-17"}'
```

The call is the desk's own, and the module runs in the desk's copy,
with what it holds in memory there. Two agents are refused as a place
to call it, each in words that say what to do: one that still links an
earlier version of the module, pinned to its earlier contract, until
it is deployed again; and one whose copy has run since before the
plane's release could do this, which an upgrade leaves running, until
a new version of it runs. Or call the module by itself, with no
`--in`, when no agent uses it yet or you want it with nothing around
it:

```
cernanto call billing/invoice-pdf render invoice:='{"number": "A-17"}'
```

The first such call starts the module by itself and says so in a
line: it runs as one service, listed as
`billing/invoice-pdf-standalone`, and nothing else starts it. What the
module keeps in memory lives from one call to the next. The plane
parks it as it parks a task: its process ends, what it held of the
machine, a socket or a lock, goes with it, and the next call brings
it back with its memory. To end it now, delete it:

```
cernanto delete billing/invoice-pdf-standalone
```

The delete removes its memory and the records of the calls made
there, and the next call by itself starts it anew, empty; a deploy of
the module empties it too. A service runs no commands, so a module
that runs commands is called inside its task or its job. The UI does
the same from a module's Trace tab, with `In` before the function:
`by itself`, or one of the tasks, services and jobs that use it.

A call of a module's function runs the module as it is deployed, and
never a version before it. Made right after a deploy, it waits for the
copy that runs what was deployed, for up to a minute, while the agent
it runs inside rolls onto it. And `cernanto call` and the UI name the
contract they read the arguments against: when the agent was deployed
again in the meantime, under a contract those arguments do not fit,
the plane refuses the call and says to read the contract again, where
arguments shaped for one version would otherwise be taken by another.
In the trace of the agent it ran inside, such a call is named
`billing/invoice-pdf.render@` and a mark of the module's package.

## An interface and its family

When several agents provide the same capability through different
providers, an interface gives them one shared contract, so a caller
can name a provider at run time without knowing which providers exist.

`email/client.cern.md`:

```md
# Email Client

Type: interface

An email sending client. Two functions. send takes the recipient
address, a subject and a plain-text body, and answers whether the
message was accepted and the provider's reason when it was not; a
refused address is a normal answer, never an error.
waitForMailReceived waits for the next incoming mail, filterable by
sender address and by a subject substring, with a timeout, and answers
the mail or null.

## Tests

Every provider's tests check that a syntactically invalid address
answers delivered false, never a throw.
```

An **implementor** says which interface it is one of on its
`Implements:` line. `email/gmail.cern.md`, a task:

```md
# Gmail

Implements: email/client

Uses: npm:googleapis, cernanto/auth

Sends email through the Gmail API, on the operator's connected Google
account.
```

The compile holds its surface to the interface exactly and stamps the
conformance onto its deployment, so implementors never drift apart.
Saying what an agent is says nothing of what it may reach: what it
works with is still granted on its `Uses:` line. An interface itself
uses and implements nothing, and a worker cannot implement.

A **consumer** grants the interface and says what it does with it:
"send the mail". Which implementor serves is the interface's default, its one
setting, set by the operator (`cernanto config email/client
default=email/gmail`), and the source need not say so. A source may name an
implementor to pin one ("send through email/gmail"), may take the
name as data ("send through the provider named in the request"), and
may name a fallback for a plane that binds none ("the sandbox inbox
when none is bound"); binding a name that is not an implementor fails
in plain words at the first use. Adding an implementor later touches
no consumer. A module
can implement an interface too, and then answers inside the consumer's
process; every other implementor is reached over the wire.

- A consumer's tests go through the implementors the compile finds, on
  the plane or in the workspace; its Tests section grants an
  implementor only to choose among several (`Uses: email/gmail` and
  "send through email/gmail").
- What an interface's Tests section says is the family's: it is applied
  at every implementor's compile beside what the implementor says of its
  own tests, stated once instead of per provider.
- If you have only one provider, wait until you plan to add a second
  before writing an interface. Keep the interface small. When its
  contract changes, every implementor and consumer recompiles.

Two interfaces are published for every author: `interfaces/email` and
`interfaces/chat`, the mail and the chat a process reaches people
through. A workflow grants one and the plane binds the provider
(`cernanto config interfaces/chat default=<an implementor>`); the
examples' sandbox implements both, the Slack and Gmail examples
implement them on the real services, and your own provider joins with
a source that names one on its `Implements:` line.

## Implementing an OpenAPI document

When the API an agent must serve is already fixed, the document is the
contract: the agent names it on its `Implements:` line, and the plane
serves it. `orders/orders.cern.md`, beside its folder `orders/orders/`
holding the document:

```md
# Orders

Implements: openapi:orders/openapi.yaml

Uses: acme/orders-store

Serve the API that the document describes. Orders are kept under their
id. Reading an unknown id is the document's not-found answer with the
id as the problem's detail.
```

The document becomes the contract, one function per operation named
by its operationId, and the compile generates the typed, documented,
empty functions the coding assistant fills. Nothing about paths,
statuses or shapes is written anywhere: they are the document's. The
source names no port and the agent opens no server. The plane serves
the document at the agent's own address on the plane's one port,
`/api/<namespace>/<the agent's id>`, with the document's paths after it
exactly as written: for the agent `orders/orders` in the namespace
`default` of a plane at `https://plane.example.com`, the document's
`POST /orders` is `POST
https://plane.example.com/api/default/orders/orders/orders`. A `GET`
of the agent's address itself answers the document, with that address
as its server, ready for a tool that makes a client from it.

A request is checked against the document before any function is
called. A declared error answer is a refusal answered as the document
declares; your source says which case gets which. Who may ask is the
plane's rule, the same for every agent: a request carries one of the
plane's tokens (`cernanto token create <name>`) as a bearer, or is made
on the plane's own machine, and the token stays with the plane, so the
agent never sees the operator token. The plane provides operator authentication
for these routes. Terminate TLS at your front end. Each served request is
a call and follows the agent's trace setting.

An OpenAPI task can park at zero copies. With the default minimum, the
router wakes a copy on the first HTTP request. The controller adjusts
capacity using sustained CPU use. A service implementing a document
keeps a resident copy even when other services may park. You can also
name a document by URL to implement an API someone else published.

An agent with no document has an API as well, made from its contract:
each function is a `POST` at `/api/<namespace>/<the agent's id>/<the
function>`, its arguments a JSON object by their names, and every
deployed agent is a tool of the plane's MCP server at
`/mcp/<namespace>/<the agent's id>`.
[Agents as MCP servers and APIs](write/MCP-AND-API.md) has both.

## A loop agent

Prefer a compiled task when you can describe the steps. A model can
answer a question inside a task without controlling its tools. Use a
loop when the work is discovering which question to ask next. See
[When to use a loop agent](write/LOOP-AGENTS.md) for the decision guide,
recorded costs and a caller that combines both kinds.

Give the loop the records it needs to investigate. Here is a
read-only example.

```md
# Incident investigation

Type: loop
Uses: examples/workflows/incident-records

Given an IT ticket ID, investigate the reported failure for the engineer
on duty. Follow the evidence, compare affected and unaffected cases
and test competing explanations. Check whether a recorded change
explains the timing before reporting a cause.

Return the likely cause or null if the records cannot establish one,
the IDs of the records supporting the conclusion, including an
inconclusive one, what remains unknown and the next check for an engineer.

A ticket that does not exist fails with status 404.
```

`cernanto deploy` compiles it to a contract and nothing else: the
functions a caller asks of it, with their types, written by one
session from your sentences. There is no code. At each call the
plane's coding assistant is handed your sentences as its instructions
and what the `Uses:` line grants as its tools, does the work, and
replies; the reply is held to the function's return type, so a caller
is handed a value of the contract's type or a failure, never a wrong
shape. A caller cannot tell a loop from a compiled agent: it is called
the same way, has the same addresses, and stands in `cernanto ls` with
the type `loop`.

What its `Uses:` line means:

- **An agent** is a tool: every function of its contract. An interface
  is a tool by the interface's own functions, and a module's functions
  run inside the loop agent.
- **An MCP server**, by its address or by the command that runs it, is
  a tool too, with the login the plane holds for this agent.
- **A file** stands in the loop's own folder, where it reads it.
- **`cernanto/search`** gives the loop a web search tool. The coding
  assistant can use that server even when its own browser is disabled.
  `cernanto/llm` and `cernanto/decision`
  are no tools of a loop, whose own model judges and decides; the
  source may keep naming them, so the same source compiles too.
- **A package (`npm:`) and an API document (`openapi:`) are refused**:
  a loop has no code to use one. Put the document behind a compiled
  agent that shows the few functions the work needs, and let the loop
  use that agent.

The loop agent makes the calls to its granted tools. The called agent
sees the loop agent as its caller. It uses its own settings and logins,
and the trace records the calls. A grant gives the model access to the
whole tool. If the loop needs two read operations on a service that
can issue refunds, give it a small agent exposing just those reads.

The coding assistant also gets a fresh working folder. Its local tools
depend on the provider and host. Claude Code can run scripts where its
sandbox is available. Codex uses supplied servers without a shell.
Antigravity, Grok Build and a model API can use workspace files without
a shell. If a script is essential, check the assistant on the target
host or put that step in a compiled task.

With tracing on, watch the assistant's updates in the running notebook
cell, on the agent's **Trace** tab or with `cernanto trace <agent> -f`.
The provider's messages appear as `said`. A `thought` line can contain a
reasoning summary or a marker that the provider withheld the text.
Open the call under **Calls** or use `cernanto trace <call-id>` to read
the saved updates alongside the tools it used. When a task calls a loop,
open the loop's own call to see its investigation.

**Recovery reuses completed moves.** A loop uses the task lifecycle.
After interruption a fresh session can continue from the recorded history
and choose a different next step. An MCP tool marked read-only in the
granted listing can retry. For a write, if the journal holds the intent
and no conclusive outcome, recovery reports an unknown outcome without
repeating the write. A model can submit a new request. Check receipts
and protect writes with a stable business key. The assistant's scratch
files and shell actions have no replay guarantee.

**Switch between a task and a loop.** For a source with grants both
support, change `Type: loop` to `Type: task` and deploy. The compiler
writes code and tests against the existing contract. Restore `Type: loop`
and redeploy to let the model choose the steps again. Callers keep
the same function signature. Check both forms on the same cases, as
the results, cost and verification can change.

What to know before choosing it:

- **Its tests are not run.** A `## Tests` section is kept, so the
  source flips with no edit, and the compile says that it was kept and
  not run. A loop carries no proof of its tests: you see that it works
  by calling it and reading its trace.
- **A model chooses the steps, at every call.** It can choose
  otherwise tomorrow, and words it reads on the way, in a message or
  on a page, can steer it. A rule that must hold (never refund more
  than the order's price) belongs in a compiled agent the loop uses,
  never in a sentence of the loop.
- **A granted tool that opens addresses or reads files opens the
  machine to the model**: an MCP server that fetches a url or reads a
  path runs outside the sandbox, and a model drives it. The compile
  prints a line for every server a loop is granted. Grant a loop what
  the work needs and nothing more.
- **It costs a model at every call**, where compiled code costs one at
  the sentences that need a judgment. `cernanto ls` shows what each
  agent's calls cost, in the same columns for both.
- **Check how the assistant signs in.** Claude Code and Codex can use
  the machine's login. A model API uses its provider's key, or a local
  model with none. Antigravity and Grok Build require API-key mode for
  these turns so they can start with private settings. Use the
  provider's API key for company work.

A loop remembers nothing between calls. A conversation stays within one call
that waits for messages. Set the loop’s options as you would any agent setting
with `cernanto config <the agent>
model=...`.

- `assistant` selects the coding assistant by ID. If you leave it unset, the
  loop uses the plane’s default.
- `model` and `effort` select the model and its reasoning effort.
- `turn-minutes` limits how long one session can run. The default is sixty minutes.
- `wait-seconds` controls how long the coding assistant stays open while a tool
  answers. The default is a hundred and twenty seconds. After that, the call
  keeps waiting. When the answer arrives, a new session continues the call.

## What the compile warns about

When the agent compiles to a large program, the compile says so and
asks you to move part of what the agent does into another agent that
this one uses. It prints as a warning on the one line every compiler
prints, last, after the card, with its count, the way a compiler ends:

```
support-desk.cern.md: warning: this agent compiles to a large program: move part of what it does into another agent that this one uses
1 warning
```

No sentence settles it; only a split does: an agent for the part that
moves, and a `Uses:` on the one that keeps the rest. A warning never
stops the compile.

An agent the compile cannot plan (a use it cannot find, a label it
cannot read, a label spelled nearly right) ends with an `error:` line
that names the file and the line, and the road to take beneath it:

```
ops/mailer.cern.md:3: error: "uses:" is not a label; did you mean "Uses:"
```

## Changing a deployed agent

Edit the `.cern.md` file and run `cernanto deploy <id>` again. You use the
same command for the first deploy, a one-word edit or a change to the
whole procedure. Leave the `.cern` package beside the source so the
compiler can reuse the code and tests that passed.

Suppose you change the wait in `payments/recovery.cern.md` from 5 minutes
to 10 minutes. The rule against charging twice still applies. Cernanto
compares your file with the source in `payments/.cern/recovery.cern`.
The compiler uses the diff and the previous TypeScript to plan the edit.
It gives the coding assistant that plan, the diff and a working copy of
the TypeScript. The instructions ask the assistant to change the wait
and leave unrelated code alone.

This is [incremental compilation](inside/INSIDE-A-COMPILE.md#incremental-compilation).
If the edit affects the tests, a separate session updates them. By
default, Cernanto runs the full suite against the revised code. If a test
fails, [triage](inside/INSIDE-A-COMPILE.md#when-a-test-fails-the-triage)
compares the code and the test with your instructions. The compiler
sends the problem to the session that can fix it and runs the tests again.

If the deploy reports `no change in meaning`, the compiler updates the
saved source and keeps the existing code. If you meant to correct a
mistake, state the exact number, text or condition in the source.
Add the case under `## Tests` so the next deploy tests it.

Even a large change can use the existing code. If the compiler cannot
plan an edit that fits, it writes new code from the source. To request
that yourself, use `cernanto deploy <id> --recompile`. With unchanged
source, the compiler keeps the contract and runs the previous tests
against the new code. If the package records how many times the assistant
modified the code since the last full compile, the [Compiled tab](UI.md#an-agents-tabs)
shows that count.

To save a package without deploying it or running live tests, use
`cernanto compile <id>`.

An agent runs from its deploy and is removed by its delete; nothing
is started or stopped by hand. The one thing you can ask of a program
that runs is to start again from the top, with no change and no
deploy:

```
cernanto restart billing/ledger
```

A new version of the same code takes over: a service's memory starts
over, a job's too, and a worker's program runs again. What the old
process held, a socket or a lock, goes with it. A task keeps nothing
between calls, so there is nothing of it to start again. What becomes
of the calls the old version holds is what any new version does to
them:
[Deploying over running work](RUNTIME-AND-GUARANTEES.md#deploying-over-running-work).

## Traces: on, debug or off

Every call of an agent is traced: what it was asked, each call it made
with what it handed over and what it got back, the lines it printed
and what it answered. `cernanto trace <id>` reads the latest call as a
conversation. The code a compile writes also notes each operation with
its data, as debug lines, and a normal run prints none of them.

An agent's traces stand at one of three, each set by a command of its
own:

- `on`, where a deployed agent starts: its calls are stored as above.
  `cernanto traces billing/invoices on` sets it.
- `debug`: the same, with the debug lines.
  `cernanto traces billing/invoices debug` sets it. `--debug` on
  `cernanto trace` and `cernanto call` shows the lines, and the UI's
  Trace tab shows them while the agent stands at debug.
- `off`: nothing of its calls is stored.
  `cernanto traces billing/invoices off` sets it.

`cernanto traces` with no agent changes nothing: it lists what every
agent stands at.

A change starts the agent again as a new version, with no deploy: a
service's memory starts over, and a worker's program runs again
([Deploying over running work](RUNTIME-AND-GUARANTEES.md#deploying-over-running-work)
says what becomes of the calls the old version holds). The
new setting is in effect once that version serves: until then the
version that runs stores as before, and an agent that cannot start
again keeps what it has until it is deployed again. A
module is `on` or `off`; its debug lines are stored where an agent
that uses it stands at debug, and a change of it starts the agents
that use it. The UI sets the same in an agent's Settings tab, under
Traces. A deploy keeps what was set, and a delete forgets it.

The call totals and the active calls of `cernanto ls` are counted
under all three. Off keeps no value private: an agent that calls one
whose traces are off still stores what it sent it and what it
answered, and at every setting the journal of a task, a service or a
worker keeps the arguments and answers a replay needs. Most platform
agents start with traces off. The compiler, language-model agent, decision
implementations and coding assistant modules start with traces on. See
[trace defaults and exceptions](run/TRACES.md#on-debug-or-off).

## License and copyright

An agent states its terms with two labels, usually last, under an
optional `## License` heading:

```md
## License

Copyright: 2026 Acme Payments Ltd

License: MIT
```

The license is one SPDX license expression (`MIT`, `Apache-2.0`, `MIT
OR Apache-2.0` for a choice of two, and `LicenseRef-<name>` for terms
of your own) and the copyright is as you give it, one entry per
holder, several holders one per bullet under a bare colon; the
compile prints both:

```
payments/recovery  plan  reads License: MIT
payments/recovery  plan  reads Copyright: 2026 Acme Payments Ltd
```

Nothing about them reaches the coding assistant: the labels are no part of what
any session sees. They ride into the `.cern` package's manifest
as `license` and `copyright`, and the public registry refuses to
publish a package that states no license. The license of a package
your agent works with is not stated here, and a sentence that has the
agent check or print a license is behavior like any other.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
