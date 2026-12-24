# Cernanto agents: the examples

For a guided first run, start the local plane with `cernanto dev`,
then open `cernanto ui`. In the default namespace, choose
**Notebooks → [Welcome](notebooks/index.md)**. The
[Examples index](examples/notebooks/index.md) lists the individual lessons
and shows which need a model or a test account.

For the terminal walkthroughs, this folder is the workspace.
Run every command from here. An agent's id is its
path (`examples/basics/counter`, `examples/workflows/refund-desk`,
`examples/connections/slack`, `interfaces/chat`).

```
$ cernanto dev up      # the dev plane on this machine
$ cernanto deploy examples/basics/ examples/sandbox/ examples/workflows/   # lands their packages in dependency order; nothing to compile
```

## Start from a problem you recognize

| I want to...                                                  | start with                                                         | what it teaches                                                                    | to run it          |
| ------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ------------------ |
| check that the install works                                  | `examples/basics/counter`                                          | a service with memory, calls served side by side, a crash survived                 | nothing            |
| answer questions from my own documents                        | `examples/basics/team-notes`, then `examples/workflows/helpdesk`   | granted files and a judgment grounded in them; a chat bot on top                   | a coding assistant |
| investigate an unexplained IT incident                        | [IT desk](examples/notebooks/loop-finds-out.md)                    | a compiled size check, then a read-only investigation for an engineer              | a coding assistant |
| follow up on support tickets                                  | `examples/workflows/support-follow-up`                             | classify, tell the team, wait for a person, remind once                            | a coding assistant |
| approve invoices against orders and receipts                  | `examples/workflows/invoice-approval`                              | a document read by judgment, exact arithmetic in code, an approval chain           | a coding assistant |
| compare two advertising policies on 1,000 campaigns           | [Advertising campaigns](solutions/campaign-optimization/README.md) | compiled portfolio decisions, a local export and a signed exception                | local runtime      |
| decide refunds under a written policy                         | `examples/workflows/refund-desk`                                   | a policy file, an OpenAPI server other systems call                                | a coding assistant |
| approve expenses from a photo of the receipt                  | `examples/workflows/expense-desk`                                  | a picture read by judgment, the receipt's fields one at a time                     | a coding assistant |
| act on an alert from my homelab                               | `examples/basics/hook`, then `examples/basics/notice`              | a webhook through the cloud relay; a notice, its public board mocked               | nothing            |
| route the shared inbox to the desks that handle it            | `examples/workflows/mail-router/desk`                              | two rules before one judgment; a handler reached by a forward, one called in place | a coding assistant |
| put a front desk on the team chat that knows who handles what | `examples/workflows/chat-router/desk`                              | sessions, reroute and takeover; the same handlers behind mail and chat             | a coding assistant |
| renew a contract by mail once a year                          | `examples/workflows/renewal-desk`                                  | a conversation the agent starts: send, wait, counter once, record                  | a coding assistant |
| shortlist the articles that answer a question                 | `examples/basics/shortlist`                                        | the items that pass and the best of them, two decisions over a list                | a coding assistant |
| rate an incident and page at a threshold                      | `examples/basics/severity`                                         | a degree on a scale the code compares, two degrees weighed in arithmetic           | a coding assistant |

"A coding assistant" is Claude Code, Codex, Antigravity or Grok Build installed on this machine and
signed in with your own Claude, ChatGPT, Google AI or Grok subscription, or an API key
set in its place, which the plane's judgments run on; every example here runs on the sandbox company in
`examples/sandbox/`, so none needs an account with an outside service. The
precompiled packages land without a compile, so nothing else is needed
to run them; editing a source and deploying it needs the same login, for
the compile.

Three model-backed agents answer the examples' judgments, and a source
names the one its sentence needs: `cernanto/decision` answers a closed
question with a value the code branches on, yes or no, one of these, a
level on a scale, the ones that pass, best first; `cernanto/llm`
answers an open question with text or a value read out of the
content, or writes text; `cernanto/search` answers a question about
the world with a report and its sources. An example reads the same
whichever engine the plane binds for decisions: the language model
you signed in with unless `cernanto/decision/default` names another, such as
TypeSafe's Jev
(`cernanto config cernanto/decision/model model=typesafe/jev-latest api-key=<key>`
then `cernanto config cernanto/decision default=cernanto/decision/model`), which
answers in well under a second with a probability the trace shows.

## Three roads through the tree

- **Learn** the language in `examples/basics/`: seventeen tiny agents, one lesson
  each, read in order, each with a sentence to change and the result to
  expect. Start with `examples/basics/counter`.
- **Adapt** a desk in `examples/workflows/`: business processes on the fictional
  company in `examples/sandbox/`, each a source you copy and change, with a
  walkthrough and a recipe for moving it into your own workspace: the
  support follow-up (the entry tutorial), the helpdesk and its chat bot,
  the invoice approval, the refund desk, the expense desk, the mail
  router and the chat router with the order-status handler behind them,
  and the renewal desk.
- **Connect** your own services by naming them: a service is reached
  through its npm package, its OpenAPI document or its MCP server,
  named on a `Uses:` line of your own source, and a search finds the
  line to write (`cernanto search stripe`). `examples/connections/`
  shows each way on a real service, a few examples of how little it
  takes: four that need no account and seven that ask for theirs
  (Slack, Postgres, Stripe, Jira, HubSpot, the Google client and
  Gmail) on the first call, with the steps to create it. Each desk's README
  carries its real form as a diff to apply.

## What is here

In the tree: the seventeen basics; five sandbox stores; nine desks
with three workers beside them: the support follow-up, the helpdesk
and its chat bot, the invoice approval, the refund desk, the expense
desk, the order-status handler, the mail router and the chat router
with their desks, and the renewal desk; eleven examples of connecting
to an external service, four with no account and seven with one
(Slack, Postgres, Stripe, Jira, HubSpot, the Google client and Gmail);
and, beside the examples, the two interfaces under `interfaces/`. The local examples
are verified live against their real dependencies by the compile that
wrote them; an example that needs an account is verified by its deploy
once the account is logged in, as its README shows.

## The two interfaces

`interfaces/email` and `interfaces/chat` are the mail and the chat a
process reaches people through: tell someone, wait for an answer. A
workflow grants one on its `Uses:` line and says what it does with it;
which provider serves is one setting, read at each call, so a switch
needs no recompile
(`cernanto config interfaces/chat default=examples/connections/slack`).
The sandbox's inbox and chat implement them, the Gmail and Slack
examples implement them on the real services, and your own provider
joins with a source that names one on its `Implements:` line. They are
the two we recommend, and nothing requires them.
[Their README](interfaces/README.md) has their waits, their accounts
and their tests.

## The same agents from the registry

An agent here is also a package of the Cernanto registry under the
same name, published with each release, once its tests have run live;
an example that needs an account joins when its own tests have run on
an account of that service, and until then it is here, in the tree. So
there are three more ways to take a published one, none of which
needs this repository:

- **As source, in a folder of your own:**
  `cernanto registry get examples/` brings every example, each source
  beside its package with the files it names, and
  `cernanto deploy examples/` lands them with nothing to compile. They
  are yours from that moment: change a sentence and deploy.
  `cernanto registry get examples/connections/frankfurter` takes one agent the
  same way.
- **As it is, by its name:** `cernanto deploy examples/connections/frankfurter`
  installs the package and what it needs, with no source in your folder.
- **From an agent of your own:** an agent whose `Uses:` line names
  `interfaces/email` has the package installed by its compile and kept
  in your tree.

An agent taken as source and the same agent installed by its name are
two standings of one id, and a plane holds one of them:
`cernanto delete <id>` before taking the other road. The delete removes
the agent with what it remembers and its traces, so the other road
starts it fresh.

## Reading and running an agent

Every agent is read the same way: `cernanto contract <id>` prints
what it does and what each function takes and answers, `cernanto
source <id>` the source it was compiled from (`--to <folder>` writes
it there with the files it names), `cernanto compiled <id>` the
code the compile wrote and `cernanto tests <id>` its tests, `cernanto
call <id> <function> key=value` calls it, `cernanto trace <id>` reads
its latest call as a conversation, `cernanto ls` shows your agents.

Edit any source and `cernanto deploy` it: the compile edits the
code of the previous package, gates it, writes or keeps the
tests, proves them live against the real dependencies, and lands the
result beside the source. The author's guide is `docs/WRITING-AGENTS.md`
in the repository; the folder READMEs are the indexes.
