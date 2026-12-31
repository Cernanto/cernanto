# DeepWiki · Which tools answered the React question?

A teammate asks what React’s useEffect hook does. Ask DeepWiki, then follow the answer back to its documentation and the tool that found it.

This call reaches a public service. You don’t need a Cernanto model connection or an account. Press **Shift+Enter** to step through.

## 1. Start DeepWiki

```
$ cernanto deploy examples/connections/deepwiki
```

## 2. Ask about a repository

Identify the public repository by its owner and repository name. Allow a few seconds for the answer. Some replies include a source URL with no page titles. Check **Answer** first and expand **Show more** if needed.

```
$ cernanto call examples/connections/deepwiki ask owner=facebook name=react question="What does the useEffect hook do?"
```

---

## 3. Find the MCP server

Select **mcp.deepwiki.com** under the agent. Then select the agent and choose **Source**. The program gives the server address and the question to answer. Where did the names of the tools come from?

```
$ cernanto map examples/connections/deepwiki
```

The English asks for an answer only if a wiki exists. The first MCP tool supplies the table of contents.

```ts
if (toc.length === 0) return none;
```

[See the surrounding TypeScript](#/agents/examples/connections/deepwiki?tab=code&file=code/index.ts&line=112)

## 4. Where did the time go?

Read the trace of the question you just asked. Which took longer, reading the table of contents or asking the question?

```
$ cernanto trace examples/connections/deepwiki
```

Look for `read_wiki_structure` and `ask_wiki_question`. Each duration belongs to one tool call. Open [the compiled code](#/agents/examples/connections/deepwiki?tab=code) and find `toc.length`. If the contents are empty, the agent returns early and the second operation never appears. [Compare the recorded trace with debug lines](https://cernanto.com/docs/traces#recorded-one-call-at-debug-then-one-at-off)

> Try a repository you maintain, using only public information. Compare the tool calls in [Trace](#/agents/examples/connections/deepwiki?tab=trace). A second question starts a fresh request.

---

**[Compare MCP with OpenAPI](open-meteo.md)** · [All examples](index.md)
