# Facts · When was Everest first climbed?

Three claims about Everest arrive in one paragraph. One has the digits of a year reversed. Can you find it before the checker does?

Use a [connected assistant](#/settings/assistant). Each claim can trigger a separate web search. Press **Shift+Enter** to step through.

## 1. Start Facts

This program names another agent by ID. The compiler reads that agent’s contract so the program can call it for each claim.

```markdown
Uses:

- examples/basics/fact-check
- cernanto/llm
```

```
$ cernanto deploy examples/basics/facts
```

## 2. Check a text

The text makes three claims. Which one will be missing from the answer? This call makes several web searches.

```
$ cernanto call examples/basics/facts facts text="Mount Everest is the tallest mountain above sea level. It sits on the border of Nepal and China, and it was first climbed in 1935."
```

In the conversation below the cell, find the separate Fact check calls. Look for the one about 1935. The first recorded ascent was in 1953. Compare the checker’s verdict with what Facts returned to you. [How callers use another agent’s contract](https://cernanto.com/docs/how-it-works#typed-contracts-and-composition)

---

## 3. Find the second agent

Find “at the same time” in the English. Look for the corresponding calls in [Trace](#/agents/examples/basics/facts?tab=trace).

```
$ cernanto source examples/basics/facts
```

The English asks for a check on each claim. The caller can run those checks together.

```ts
const results = await Promise.all(claims.map((claim) => factCheck(claim)));
```

[See the surrounding TypeScript](#/agents/examples/basics/facts?tab=code&file=code/index.ts&line=34)

Run the Map. You have one connection to **fact-check**. How many times did Facts use it? Compare the Map with the calls in Trace.

```
$ cernanto map examples/basics/facts
```

> Change 1935 to 1953 and try again. Only claims the checker marks true return.

---

**[Inspect the evidence behind one verdict](fact-check.md)** · [All examples](index.md)
