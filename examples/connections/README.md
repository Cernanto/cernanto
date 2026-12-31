# Connections

Each program names its service directly. Use `cernanto search <service>` to find a grant for another provider. Start with [a forecast](../../notebooks/open-meteo.md) or [a public repository](../../notebooks/deepwiki.md). Keep test accounts in a separate namespace. The first call that needs a login shows the instructions for that service. Enter secrets only in the sign-in form. [How to answer a pending sign-in](https://cernanto.com/docs/accounts-and-sign-ins).

| Source                                 | Type   | How     | Purpose                                 | Access       | Notebook                                   |
| -------------------------------------- | ------ | ------- | --------------------------------------- | ------------ | ------------------------------------------ |
| [deepwiki](deepwiki.cern.md)           | task   | MCP     | Public project documentation            | Public read  | [deepwiki](../../notebooks/deepwiki.md)       |
| [frankfurter](frankfurter.cern.md)     | job    | HTTP    | Exchange rates                          | Public read  | [frankfurter](../../notebooks/frankfurter.md) |
| [google/client](google/client.cern.md) | module | npm     | Shared Google sign-in                   | Test account | [gmail](../../notebooks/gmail.md)             |
| [google/gmail](google/gmail.cern.md)   | task   | npm     | Search a mailbox                        | Test account | [gmail](../../notebooks/gmail.md)             |
| [hubspot](hubspot.cern.md)             | task   | OpenAPI | Find and update a contact               | Test account | [hubspot](../../notebooks/hubspot.md)         |
| [jira](https://github.com/Cernanto/cernanto/blob/main/agents/examples/connections/jira.cern.md)                   | task   | MCP     | Project tickets · compile in a checkout | Test account | [jira](../../notebooks/jira.md)               |
| [ntfy](ntfy.cern.md)                   | job    | HTTP    | Public posting                          | Public write | [ntfy](../../notebooks/ntfy.md)               |
| [open-meteo](open-meteo.cern.md)       | task   | OpenAPI | Tomorrow’s forecast                     | Public read  | [open-meteo](../../notebooks/open-meteo.md)   |
| [postgres](postgres.cern.md)           | task   | npm     | Parameterized SQL                       | Test account | [postgres](../../notebooks/postgres.md)       |
| [slack](slack.cern.md)                 | task   | npm     | Channels and messages                   | Test account | [slack](../../notebooks/slack.md)             |
| [stripe](stripe.cern.md)               | task   | npm     | Test payments and refunds               | Test account | [stripe](../../notebooks/stripe.md)           |

Source paths are relative to `examples/connections/`. Tour lessons open in **default → Notebooks**. [Browse all recipes](../../notebooks/index.md).
