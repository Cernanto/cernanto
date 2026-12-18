# Connecting to external services: a few examples

An agent reaches an outside service by naming it on one line of its
source: an MCP server, an OpenAPI document or an npm package. The
compile turns that line into typed functions, your coding assistant
writes the calls from the provider's own documentation, and the tests
run against the real service before the agent ships. These eleven
agents are a few examples of it, each a page of English or less: read
one, deploy it by its name, or copy it and change it. None of them is
needed to reach anything. `cernanto search <service>` finds the line
to write for the service you use.

## Through an MCP server

| example                         | the line that connects it                           | what it does                                                                                                              | its account                            |
| ------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `examples/connections/deepwiki` | `Uses: mcp:https://mcp.deepwiki.com/mcp`            | answers a question about a public repository from its documentation as DeepWiki reads it, naming the pages                | none                                   |
| `examples/connections/jira`     | `Uses: mcp:https://mcp.atlassian.com/v1/mcp/authv2` | the open tickets of a project, a ticket with its comments, a new ticket, a comment, a wait for the next ticket or comment | Atlassian's own sign-in in the browser |

The server's tools are read at the compile and pinned in the package,
each typed and journaled.

## Through an OpenAPI document

| example                           | the line that connects it                                                                         | what it does                                                                                                                                           | its account                                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `examples/connections/open-meteo` | `Uses: openapi:https://raw.githubusercontent.com/open-meteo/open-meteo/main/openapi/forecast.yml` | tomorrow's forecast for a place from Open-Meteo's free API: the high, the low, the chance of rain, a word for the sky                                  | none                                                                                               |
| `examples/connections/hubspot`    | `Uses: openapi:https://api.hubspot.com/public/api/spec/v2/specs/release/22154/version/3`          | contacts and deals in a HubSpot CRM through HubSpot's objects API: a contact by email, a contact created or updated, a deal created, a contact removed | a private app's access token, pasted in the ask in place of the OAuth client the document declares |

The document is pinned in the package, its operations typed and
journaled.

## Through an npm package

| example                              | the line that connects it                   | what it does                                                                                                                            | its account                                                                                                   |
| ------------------------------------ | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `examples/connections/postgres`      | `Uses: npm:pg@^8`                           | one SQL statement with its parameters against the connected database: the rows, the count, the database's refusal                       | a connection url                                                                                              |
| `examples/connections/slack`         | `Uses: npm:@slack/web-api@^8`               | chat on a Slack workspace as a Slack app: send, wait for messages by Slack's Events API, the channels the bot sees, a reaction          | a Slack app's bot token and signing secret; its events arrive through `cernanto/webhook`                      |
| `examples/connections/stripe`        | `Uses: npm:stripe@^22`                      | a refund by payment and order, once per order; a payment's and an invoice's status; a wait for the next payment event                   | a restricted test-mode key; it registers a webhook endpoint of its own                                        |
| `examples/connections/google/client` | `Uses: npm:googleapis@^182`                 | the one Google sign-in every agent that reaches Google shares: an access token for the scopes asked, the default account or a named one | a Google Cloud project's OAuth client asked for once, the consent in the browser, the token renewed by itself |
| `examples/connections/google/gmail`  | `Uses: npm:googleapis@^182`, and the client | mail on a Google account through the client: send, reply, wait for mail by Gmail's push, the account's address, a search, a mail by id  | the client's; the push arrives through a Pub/Sub topic it makes                                               |

## By an address alone

Two reach a public address their source names in a sentence, with no
line at all:

| example                            | what it does                                                                                                   | its account |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------- |
| `examples/connections/frankfurter` | the euro rate of a currency on a date, from the European Central Bank's reference rates                        | none        |
| `examples/connections/ntfy`        | publishes a message under a title to a topic on the public ntfy.sh board, and answers the id the board gave it | none        |

Each is an agent of its own, so a caller's call to it is journaled and
never asked again on a replay. `examples/basics/notice` lists the
board under `Mocks:`, so a verify never posts to it.

Ask Frankfurter for a Saturday, and it answers with Friday's rate and
Friday's date, as its source says ("a weekend or a holiday answers the
last rate before it"):

```sh
cernanto call examples/connections/frankfurter euroRate currency=USD date=2024-01-06 --output json
```

```json
{
  "rate": 0.91567,
  "date": "2024-01-05T00:00:00.000Z"
}
```

That is 0.91567 euros for one US dollar, the rate the bank published
on Friday 5 January 2024.

## Accounts

Every operation takes an optional account name: without one it acts as
the agent's default account (named for its provider), with one as the
account of that name; an account nobody has logged in parks the call
until the operator answers the agent's ask, in the terminal that
deployed or called it, or with `cernanto auth login`.

An example that needs an account asks for it on the first call that
needs it, with numbered steps for the provider's console, and its
README carries those steps, the login line and what its tests need.
Its package here is compiled and carries no verified stamp until you
deploy it on a test account of your own:
`cernanto deploy examples/connections/<name>` once its account is
logged in.

The Slack and the Gmail examples implement
[the two interfaces](../../interfaces/README.md), the chat and the mail
a workflow reaches people through, so a desk written against an
interface runs on either without a recompile.
