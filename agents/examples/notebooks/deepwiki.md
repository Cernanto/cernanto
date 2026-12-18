# DeepWiki: a service by its MCP server

An MCP server is a set of tools that a service offers to AI agents. One line of this agent's source names the server's address, and the compile reads its tools and types them. It answers a question about a public repository from its documentation, and names the pages. It needs no account, and it reaches the internet.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/connections/deepwiki
```

## 2. Read its source

The line that connects it is `Uses: mcp:https://mcp.deepwiki.com/mcp`. The sentences say what to answer and when to say that the documentation does not cover it. They name none of the server's tools.

```
$ cernanto source examples/connections/deepwiki
```

## 3. Ask about a repository

A public repository is named by its owner and its name. The answer takes some seconds and comes with the pages it rests on.

```
$ cernanto call examples/connections/deepwiki ask owner=facebook name=react question="What does the useEffect hook do?"
```

## 4. Where did the time go?

Read the trace of the question you just asked. Which took longer, reading the table of contents or asking the question?

```
$ cernanto trace examples/connections/deepwiki
```

Look for `read_wiki_structure` and `ask_wiki_question`. Each duration belongs to one tool call. Open [the compiled code](#/agents/examples/connections/deepwiki?tab=code) and find `toc.length`. If the contents are empty, the agent returns early and the second operation never appears. [Compare the recorded trace with debug lines](https://cernanto.com/docs/traces#recorded-one-call-at-debug-then-one-at-off)

## What this shows

- **The server's tools are read at the compile.** They are pinned in the agent's package, each with its types.
- **The agent decides which tool to call.** The source says the job. The compiled code calls the tools the job needs.
- **Completed operations are recorded.** Recovery reuses their recorded answers. Running the question cell again makes a fresh request.

## Where to go next

- [The agent's own screen](#/agents/examples/connections/deepwiki?tab=trace) shows the tool it called and what came back.
- [Jira](jira.md) uses the same kind of line for a server that needs a sign-in.
- [Examples](index.md) is the list of every example, with what each one shows.
