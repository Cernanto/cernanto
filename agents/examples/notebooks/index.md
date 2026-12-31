# Examples

Pick a project, read its English program and run it in your own workspace.

**Start with [a €29 refund](sandbox.md).** Ask twice, then compare the receipts. It takes three cells and needs no model or account.

**Have a coding assistant? [Would you post this €6,000 invoice?](invoice-intake.md)** The bank account number has one extra zero. Check whether your model catches it. Change one line and inspect the ledger.

Start with the setup cells in the recipe you choose. Press **Shift+Enter** to run one cell at a time. Clearing the results on screen leaves the service’s records intact.

---

# What are you building?

| I want to…                  | Try this                                                               | Needs                   |
| --------------------------- | ---------------------------------------------------------------------- | ----------------------- |
| Answer questions from files | [Find a holiday policy and spot a missing answer](team-notes.md)       | Model                   |
| Build a chat bot            | [Interrupt a conversation and check the next reply](helpdesk.md)       | Model                   |
| Process an invoice          | [Send the same PDF twice and check the ledger](invoice-approval.md)    | Model                   |
| Enforce a refund policy     | [Check an old order before paying €74](refund-desk.md)                 | Model                   |
| Route incoming mail         | [Send a PDF and a customer question to the same inbox](mail-router.md) | Model                   |
| Schedule work               | [Watch a clock run without a caller](clock.md)                         | Local                   |
| Receive a webhook           | [Wake a waiting call with a backup alert](hook.md)                     | Network and terminal    |
| Reduce model usage          | [Compare two reviews of the same 50-line invoice](invoice-review.md)   | Model with loop support |

**Already tried the tour?** The recipes below stand on their own. Follow a topic or jump straight to [real services](#connect-a-test-account).

---

# Learn the language

## State, time and recovery

These run locally with the included data.

- [Counter](counter.md) · Could a broken ticket machine pass its own tests?
- [Approval](approval.md) · What happens if you approve too early?
- [Clock](clock.md) · Who wakes a worker every five seconds?
- [Greeting](greeting.md) · Give the same function two providers.
- [Orders](orders.md) · Serve an existing OpenAPI contract.
- [Sandbox](sandbox.md) · Compare refund receipts, wake a mailbox and mention a bot.
- [Case facts](case-facts.md) · Give an investigator read-only access to the shop.
- [Notice](notice.md) · Test an alert with a mock. The low-severity sample stays local.

## Give a model a specific job

Use your connected model. The two fact-checking recipes also search the web.

- [Team notes](team-notes.md) · Answer from a handbook and cite a file.
- [Triage](triage.md) · Recover two model replies during an interrupted task.
- [Shortlist](shortlist.md) · Rank four articles, then try a question none can answer.
- [Severity](severity.md) · Rate an incident and find the line that decides to page.
- [Fact check](fact-check.md) · Separate a claim from its evidence.
- [Facts](facts.md) · Check several claims from one paragraph in parallel.

## Choose between code and a loop

A **loop** lets a model choose its next action. A **task** runs compiled code and can delegate individual decisions to a model. Live loops use your assistant’s quota.

- [Invoice intake](invoice-intake.md) · Does the agent ask to post the wrong bill?
- [Invoice review](invoice-review.md) · Which parts of a bill reach the model?
- [IT investigation](loop-finds-out.md) · Follow three different trails and stop when the evidence runs out.

---

# Build a workflow

Use your connected model and simulated providers. A worker can start reading messages as soon as you deploy it. Use a fresh namespace for a new story if another worker is already listening.

| Project                                   | What to check                                                |
| ----------------------------------------- | ------------------------------------------------------------ |
| [Support follow-up](support-follow-up.md) | Does the desk repeat a post after a crash?                   |
| [Helpdesk](helpdesk.md)                   | Which handbook page did the bot read?                        |
| [Case answers](case-answers.md)           | Which questions reach a person?                              |
| [Order status](order-status.md)           | What can a stranger learn about an order?                    |
| [Refund desk](refund-desk.md)             | Does the return deadline hold?                               |
| [Invoice approval](invoice-approval.md)   | When does the manager have to intervene?                     |
| [Expense desk](expense-desk.md)           | Can a vision model read a photo with no amount in the email? |
| [Chat router](chat-router.md)             | Who handles the next message in a thread?                    |
| [Mail router](mail-router.md)             | Which messages skip the model?                               |
| [Renewal desk](renewal-desk.md)           | Will a supplier receive two counteroffers?                   |

---

# Reach a public service

These use the network. No new account is needed.

- [Open-Meteo](open-meteo.md) · Read a forecast through OpenAPI.
- [DeepWiki](deepwiki.md) · Trace two MCP tools behind a documentation answer.
- [Frankfurter](frankfurter.md) · Find the exchange rate used on a Saturday.
- [Ping](ping.md) · Run a system command once as a job.
- [Hook](hook.md) · Receive an event through the webhook relay.
- [ntfy](ntfy.md) · Inspect the test or opt in to posting **publicly**.

# Connect a test account

Use a separate namespace with test data. These recipes reach real services. Read the marked cells before sending anything. Changing the mail or chat provider can redirect other agents here.

- [Slack](slack.md) · Find a channel and send a test message.
- [Gmail](gmail.md) · Identify the signed-in mailbox and search it.
- [Postgres](postgres.md) · Run a parameterized query.
- [Stripe](stripe.md) · Look up a test payment and compare refund receipts.
- [HubSpot](hubspot.md) · Find or update a test contact.
- [Jira](jira.md) · Compile against your Atlassian site using a full checkout.

---

## Read your first program

Here’s the source for [Shortlist](shortlist.md) without its license. The heading names the agent. `Uses:` gives it access to a decision model. The last sentence tells you what to test when the model finds no match.

```markdown
# Shortlist

Uses:

- cernanto/decision

Given a customer's question and the articles of a help centre, each a
title and a text, answer the articles that answer the question, best
first and at most three, and the one article the answer should come
from. When no article answers it, answer an empty shortlist and no
article.
```

The model ranks the articles. The compiled program returns the first match or `null`. [Run both cases](shortlist.md).

## Make a recipe your own

If you already have a separate practice workspace, skip this step. Otherwise, open a terminal and clone the collection under a new name. You can then try an edit without changing this collection.

```text
cernanto git clone https://github.com/Cernanto/cernanto --branch examples -n practice
```

Switch to **practice → Agents**. Open `examples/basics/clock` and choose **Source**. Change the first line of the instruction. Leave the thirty-second finish alone.

```diff
- Five seconds after it starts, and every five seconds after that,
+ Ten seconds after it starts, and every ten seconds after that,
```

**Deploy** uses your coding assistant to compile and test the edit. In **Compiled**, look for `10000` milliseconds. Open **Trace** after thirty seconds. You should see three announcements instead of six. [Inspect the original clock](clock.md).

For a complete simulated business, switch to **default → Notebooks → 7 · Choose your next project** and choose **Try the solutions**.
