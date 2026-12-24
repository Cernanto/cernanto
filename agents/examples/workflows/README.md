# Workflows

Business processes to copy and adapt, one folder each, self-contained:
the source named for the desk, its own files in the folder of the same
name (a lookup table, a template, a document, a docs folder), its
README with the walkthrough and the diff to its real form, and its
package under `.cern/`. The practice services use fictional data.
Model-backed examples need a connected assistant. Start with the
[IT desk notebook](../notebooks/loop-finds-out.md) to see when a
compiled task should ask a read-only loop for help.

| id                                          | type   | what it does                                                                                                       | what it shows                                                                                      |
| ------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `examples/workflows/support-follow-up`      | task   | classifies a ticket, tells the team, waits for a response, reminds once                                            | classify, route, wait, remind in one agent; the lifecycle walkthrough                              |
| `examples/workflows/helpdesk`               | task   | answers a question from the handbook, naming the page, or says it cannot                                           | a judgment grounded in granted files                                                               |
| `examples/workflows/helpdesk/bot`           | worker | follows the support channel and answers through the helpdesk                                                       | a worker on a feed, with a cursor; the shortest road to a bot in your chat                         |
| `examples/workflows/refund-desk`            | task   | decides a refund request under the policy and drafts the reply                                                     | an API of its own from an OpenAPI document; a policy in code; a refund made once                   |
| `examples/workflows/invoice-approval`       | task   | reads an invoice PDF from the mail, matches it to the order and receipts, posts or asks the approver               | messy documents, exact arithmetic, an explicit policy, a human approval, a rate from a keyless API |
| `examples/workflows/expense-desk`           | task   | reads a receipt off the picture attached to a mail and approves or refuses it under a policy                       | a picture in the judgment's context: the model sees the photo; one reading per field               |
| `examples/workflows/order-status`           | task   | answers a customer's question about their order in words, for the routers to send                                  | a handler: a function that takes a message and answers words, never a channel                      |
| `examples/workflows/chat-router`            | task   | routes a chat message to the desk that handles it, one judgment per conversation                                   | sessions, reroute and takeover in one agent, on the same handlers the mail router uses             |
| `examples/workflows/chat-router/desk`       | worker | follows the help channel and hands every message that counts to the chat router                                    | a worker keeping the conversations, the rest stateless                                             |
| `examples/workflows/mail-router`            | task   | sends each mail of the shared inbox where it belongs: a desk, a mailbox, a person                                  | two rules before one judgment; a handler entered by a forward and one called with what it takes    |
| `examples/workflows/mail-router/desk`       | worker | follows the company's mailbox and hands every mail to the mail router                                              | a worker on a mail feed, from the last day on                                                      |
| `examples/workflows/renewal-desk`           | task   | asks a contract's provider for a renewal quote by mail, counters once, records the outcome                         | the conversation an agent starts: send, wait a week, follow up, in the source and in the code      |
| `examples/workflows/case-facts`             | task   | answers an order with its invoice, a customer's orders and the mails about an order                                | reads and no acts: what a loop may be handed                                                       |
| `examples/workflows/incident-records`       | task   | reads a fictional IT ticket and searches its evidence                                                              | a narrow set of read-only tools                                                                    |
| `examples/workflows/incident-investigation` | loop   | follows evidence across requests, configuration changes and storage records                                        | a diagnosis for an engineer, including what remains unknown                                        |
| `examples/workflows/it-desk`                | task   | checks the upload limit first, then delegates unexplained failures                                                 | compiled triage with a typed investigation and no authority to change a system                     |
| `examples/workflows/case-answers`           | task   | answers only supported questions about orders and escalates everything else                                        | code controls customer interactions                                                                |
| `examples/workflows/refund-desk-loop`       | loop   | the refund desk's source with the one line `Type: loop`: the same policy, with a model doing the work at each call | one source in two forms, to set a loop beside its compiled twin                                    |
| `examples/workflows/invoice-records`        | task   | supplies invoices, orders, goods receipts and ledger status                                                        | a read-only practice supplier                                                                      |
| `examples/workflows/invoice-review`         | task   | checks an invoice and drafts a note for the buyer                                                                  | only the differing descriptions and review summary go to a model                                   |
| `examples/workflows/invoice-review-loop`    | loop   | checks the same invoice with the same tools                                                                        | compare the context and cost with the compiled review                                              |
| `examples/workflows/expense-audit`          | task   | decides a month of expense claims by a travel policy of seven rules, with the amount each is paid                  | a policy whose limits reach across claims, compiled to code that asks no model                     |
| `examples/workflows/expense-audit-loop`     | loop   | the expense audit's source with the one line `Type: loop`: a model does the work at each call                      | one source in two forms, to count how often each is right and what each costs                      |
| `examples/workflows/expense-audit-check`    | task   | runs a month through both audits and answers the claims they decided differently                                   | a compiled agent that uses a loop and a compiled agent side by side                                |

The front page is the support follow-up's walkthrough,
`support-follow-up/README.md`: run it, change a policy sentence, switch
a provider by configuration, recompile with another model, interrupt a
waiting call.
