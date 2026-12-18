# Jira: an MCP server that needs a sign-in

Atlassian runs an MCP server for Jira. One line of this agent's source names it, and the account is the server's own sign-in in the browser. It lists a project's open tickets, reads and creates a ticket, adds a comment, and waits for the next ticket or comment. It needs an Atlassian account of your own.

This example needs a compile against your Atlassian account. Use a test project. From the `agents/` folder of a full checkout, replace `NAMESPACE` with the name shown in the UI and `SUP` with your project key. The tests create tickets that stay in that project.

```text
cernanto config -n NAMESPACE examples/connections/jira/tests project=SUP
cernanto deploy -n NAMESPACE examples/connections/jira
```

Why sign in before asking a question? The compiler reads the tools available to your account and checks the generated calls against their types. [Who asks for the account](https://cernanto.com/docs/accounts-and-sign-ins#who-asks-the-module-the-compiler-writes-or-the-agents-own-code)

## 1. Read its source

The line that connects it is `Uses: mcp:https://mcp.atlassian.com/v1/mcp/authv2`. The sentences say what to answer and name none of the server's tools.

```
$ cernanto source examples/connections/jira
```

## 2. See its functions

```
$ cernanto contract examples/connections/jira
```

## 3. Use it

Put the key of a project of your own in place of `SUP`.

<!-- lab manual: needs your own Atlassian account, signed in at the deploy -->

```
$ cernanto call examples/connections/jira listOpenTickets projectKey=SUP
```

<!-- lab manual: creates a ticket in a Jira project of your own -->

```
$ cernanto call examples/connections/jira createTicket projectKey=SUP summary="A ticket from a Cernanto agent" description="Created by the Jira example."
```

## What this shows

- **A sign-in is the server's own.** No key is pasted: you sign in to Atlassian in the browser, pick the site, and allow the access.
- **The tools are read at the compile.** They are pinned in the agent's package, each with its types.
- **A wait is part of it.** A workflow can wait for the next ticket of a project, or the next comment on a ticket.

## Where to go next

- [DeepWiki](deepwiki.md) is the same kind of line with no account.
- [Support follow-up](support-follow-up.md) is a workflow whose real form reads its tickets from Jira.
- [Examples](index.md) is the list of every example, with what each one shows.
