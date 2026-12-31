# Jira · Which tickets can the team see?

Read the open tickets in a test project. Then create a ticket and check its key against Jira.

## Before you run

This example needs a compile against your Atlassian account. Use a test project because the tests create tickets that stay in the project.

Open a terminal in the `agents/` folder of a full checkout. In the commands below, replace `NAMESPACE` with the name shown in the UI and `SUP` with your project key.

```text
cernanto config -n NAMESPACE examples/connections/jira/tests project=SUP
cernanto deploy -n NAMESPACE examples/connections/jira
```

Follow the browser prompt to authorize a test site. The compiler reads the tools available to your account and checks the generated calls against their types. [Who asks for the account](https://cernanto.com/docs/accounts-and-sign-ins#who-asks-the-module-the-compiler-writes-or-the-agents-own-code)

## 1. Read its source

Find `Uses: mcp:https://mcp.atlassian.com/v1/mcp/authv2` in the source. The English describes the answers the agent should return without naming any of the server's tools.

```
$ cernanto source examples/connections/jira
```

## 2. See its functions

```
$ cernanto contract examples/connections/jira
```

---

## 3. Try the test project

Put the key of a project of your own in place of `SUP`.

<!-- lab manual: needs your own Atlassian account, signed in at the deploy -->

```
$ cernanto call examples/connections/jira listOpenTickets projectKey=SUP
```

<!-- lab manual: creates a ticket in a Jira project of your own -->

```
$ cernanto call examples/connections/jira createTicket projectKey=SUP summary="A ticket from a Cernanto agent" description="Created by the Jira example."
```

> Find the new key in Jira and run the read cell again. Repeating the create call can create another ticket.

---

**[Try a public MCP service without a login](deepwiki.md)** · [All examples](index.md)
