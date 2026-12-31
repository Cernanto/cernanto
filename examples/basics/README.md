# Basics

Start with [Counter](../../notebooks/counter.md) for memory across calls or [Triage](../../notebooks/triage.md) for a task that recovers a model’s answer. Each source file is a complete program.

| Source                                             | Type      | Purpose                                           | Notebook                                 |
| -------------------------------------------------- | --------- | ------------------------------------------------- | ---------------------------------------- |
| [approval](approval.cern.md)                       | service   | Ask a person and wait for the answer              | [approval](../../notebooks/approval.md)     |
| [bakery-after](bakery-after.cern.md)               | task      | Take the same order at €3 per croissant           | [Tour 2](https://github.com/Cernanto/cernanto/blob/main/agents/notebooks/bakery.md)      |
| [bakery](bakery.cern.md)                           | task      | Quote a price and issue a ticket for a new order  | [Tour 2](https://github.com/Cernanto/cernanto/blob/main/agents/notebooks/bakery.md)      |
| [bill-reviewer-after](bill-reviewer-after.cern.md) | task      | Route an overcharge above €150 to a manager       | [Tour 14](https://github.com/Cernanto/cernanto/blob/main/agents/notebooks/your-rule.md)  |
| [bill-reviewer](bill-reviewer.cern.md)             | task      | Route an overcharge of at least €150 to a manager | [Tour 14](https://github.com/Cernanto/cernanto/blob/main/agents/notebooks/your-rule.md)  |
| [charge-check](charge-check.cern.md)               | task      | Check a receipt against card activity             | [Tour 9](https://github.com/Cernanto/cernanto/blob/main/agents/notebooks/model.md)       |
| [clock](clock.cern.md)                             | worker    | A program on its own schedule                     | [clock](../../notebooks/clock.md)           |
| [counter-100](counter-100.cern.md)                 | service   | Start a second queue at 100                       | [Tour 8](https://github.com/Cernanto/cernanto/blob/main/agents/notebooks/mine.md)        |
| [counter](counter.cern.md)                         | service   | Hand out unique tickets across a crash            | [counter](../../notebooks/counter.md)       |
| [expense-check](expense-check.cern.md)             | task      | Check a claimed amount against a receipt          | [Tour 10](https://github.com/Cernanto/cernanto/blob/main/agents/notebooks/claim.md)      |
| [fact-check](fact-check.cern.md)                   | task      | Check a claim against the web                     | [fact-check](../../notebooks/fact-check.md) |
| [facts](facts.cern.md)                             | task      | Check every claim a text makes                    | [facts](../../notebooks/facts.md)           |
| [formal](formal.cern.md)                           | module    | A provider that is a line of code                 | [greeting](../../notebooks/greeting.md)     |
| [greeting](greeting.cern.md)                       | interface | Define a shared contract for two greeters         | [greeting](../../notebooks/greeting.md)     |
| [hook](hook.cern.md)                               | task      | Take an alert from a system that posts webhooks   | [hook](../../notebooks/hook.md)             |
| [invoice-reader](invoice-reader.cern.md)           | task      | Read an attached coffee invoice                   | [Tour 6](https://github.com/Cernanto/cernanto/blob/main/agents/notebooks/external.md)    |
| [notice](notice.cern.md)                           | task      | Announce an incident on the team's board          | [notice](../../notebooks/notice.md)         |
| [orders](orders.cern.md)                           | service   | Receive orders                                    | [orders](../../notebooks/orders.md)         |
| [ping](ping.cern.md)                               | job       | Run a command-line tool                           | [ping](../../notebooks/ping.md)             |
| [severity](severity.cern.md)                       | task      | Rate an incident and page at a threshold          | [severity](../../notebooks/severity.md)     |
| [shortlist](shortlist.cern.md)                     | task      | The articles that answer a question, best first   | [shortlist](../../notebooks/shortlist.md)   |
| [team-notes](team-notes.cern.md)                   | task      | Answer a question from the team handbook          | [team-notes](../../notebooks/team-notes.md) |
| [triage](triage.cern.md)                           | task      | Route a support request                           | [triage](../../notebooks/triage.md)         |
| [usher](usher.cern.md)                             | task      | A provider that uses other agents                 | [greeting](../../notebooks/greeting.md)     |
| [welcome](welcome.cern.md)                         | task      | Pick the provider when the call is made           | [greeting](../../notebooks/greeting.md)     |

Source paths are relative to `examples/basics/`. Tour lessons open in **default → Notebooks**. [Browse all recipes](../../notebooks/index.md).
