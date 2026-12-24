# Examples

Cernanto comes with examples: small agents that each show one thing, and whole business processes built from them. This is their list, in three groups by what an example needs to run.

Pick a lesson and press `Shift Enter` to step through it. The first cell of most lessons checks that the agent is installed. Clearing results leaves the agents’ records intact.

To try recovery, use a quiet demo namespace. A crash ends one process, including its other calls. **Run all** pauses for you to run that cell yourself. Start with [Counter](counter.md) for memory or [Approval](approval.md) for a waiting request.

## Should a model choose each step?

Start with [Same invoice, two ways to run it](invoice-review.md). A **loop** lets the model choose each step. A **task** runs code compiled from the same instructions and can still ask a model for a judgment. For live loops, connect Claude Code in [Settings](#/settings/assistant).

1. [What does one call cost?](invoice-review.md) Check a supplier's bill. See how little the model needs to read when code does the matching.
2. [Does every call need AI?](loop-and-compiled.md) Compare an expense policy, then change the type and run the same checker again.
3. [Can a bad decision move money?](loop-with-a-wrong-model.md) Inspect a forced mistake and the rule that stops the payment.
4. [Why did the uploads fail?](loop-finds-out.md) Watch the IT desk resolve a routine ticket in code, then use a read-only loop to investigate two different faults and recognize missing evidence.

## Run with nothing

**The basics**, one lesson each:

- **[Counter](counter.md)** hands out queue numbers. It shows a service: memory that outlives a call.
- **[Approval](approval.md)** asks a person to decide. Try a crash during the wait, then a decision that comes too early.
- **[Clock](clock.md)** announces the time every five seconds. It shows a worker: a program on its own schedule, which nobody calls.
- **[Ping](ping.md)** runs a command-line tool. It shows a job, which makes one live attempt.
- **[Greeting](greeting.md)** greets Ada through two providers. Find out which one gives her a queue number.
- **[Orders](orders.md)** serves an API from an OpenAPI document that is already fixed.
- **[Notice](notice.md)** announces an incident on a public board. It shows a mock: its tests do not post to the real board.
- **[Hook](hook.md)** takes an alert from a system that posts webhooks. The post itself is made from a terminal.

**The sandbox**, a fictional company:

- **[The sandbox](sandbox.md)** is Acme Ledgers: its mailboxes, its chat, its customer records, its shop and its purchasing, one service each. The workflows below run against them.

**Connections** to public services that ask for no account:

- **[Frankfurter](frankfurter.md)** answers the euro rate of a currency on a date. It shows a public address named in a sentence.
- **[DeepWiki](deepwiki.md)** answers a question about a public repository. It shows a service reached through its MCP server.
- **[Ntfy](ntfy.md)** publishes a message to a public board, so its call is yours to run.

## Need a coding assistant

These ask a model for a judgment. The model is the coding assistant connected in [Settings](#/settings/assistant).

**The basics:**

- **[Team notes](team-notes.md)** answers a question from the team handbook. It shows files of its own and a judgment over them.
- **[Triage](triage.md)** routes a support request. It shows a judgment with a fixed set of answers.
- **[Fact check](fact-check.md)** checks a claim against the web, and says "uncertain" when it is.
- **[Facts](facts.md)** checks every claim a text makes. It shows one agent using another.
- **[Shortlist](shortlist.md)** picks the articles that answer a question, best first.
- **[Severity](severity.md)** rates an incident on a scale and pages at a threshold. The model picks a level and the code does the arithmetic.

**The workflows**, business processes that run on the sandbox:

- **[Support follow-up](support-follow-up.md)** classifies a ticket, tells the team, waits for a response and reminds once.
- **[Helpdesk](helpdesk.md)** answers from a handbook. Crash the bot between questions, then inspect which pages the model saw.
- **[Order status](order-status.md)** answers a customer's question about their order, in words that any channel can send.
- **[Refund desk](refund-desk.md)** decides a refund request under a written policy and drafts the reply.
- **[Invoice approval](invoice-approval.md)** reads an invoice PDF from the mail, matches it to the order, and posts it or asks the approver.
- **[Expense desk](expense-desk.md)** reads a receipt off a picture and approves or refuses it under a policy.
- **[Chat router](chat-router.md)** sends each message of the team's chat to the desk that handles it.
- **[Mail router](mail-router.md)** does the same for the company's shared mailbox.
- **[Renewal desk](renewal-desk.md)** negotiates by mail. Crash the desk after its counteroffer and check Henrik’s mail for duplicates.

**Customer support with defined topics**

- **[Case facts](case-facts.md)** reads orders, invoices and messages without changing the shop.
- **[Case answers](case-answers.md)** uses a model to classify the question. Code handles the supported topics and sends other cases to a person.

**A connection:**

- **[Open-Meteo](open-meteo.md)** answers tomorrow's forecast for a place. It shows a service reached through its OpenAPI document.

## Need your own account

These reach real services. Use test accounts and run the marked calls yourself. A provider change can redirect later calls from other workflows. Try such changes in a separate pilot and leave the examples on sandbox mail and chat. [What each namespace keeps](https://cernanto.com/docs/namespaces#what-each-copy-keeps)

- **[Stripe](stripe.md)** makes a refund once for each order, and waits for the next payment event.
- **[Slack](slack.md)** is the team's real chat: it sends a message and waits for one.
- **[Gmail](gmail.md)** is real mail: it sends, replies and waits for mail on a Google account.
- **[HubSpot](hubspot.md)** reads and writes contacts and deals.
- **[Postgres](postgres.md)** runs one SQL statement against your database.
- **[Jira](jira.md)** reads and writes tickets and comments, through an MCP server.
