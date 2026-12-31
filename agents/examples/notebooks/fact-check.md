# Fact check · Can you see the Great Wall from the Moon?

Suppose a source says the Great Wall is visible from space. Does that settle a claim about the view from the Moon? Check what the agent found.

Use a [connected assistant](#/settings/assistant) for a live web search and a judgment about the results. Press **Shift+Enter** to step through.

## 1. Start Fact check

```
$ cernanto deploy examples/basics/fact-check
```

## 2. Check a claim

Would you mark this true, false or uncertain? Give the search about half a minute.

```
$ cernanto call examples/basics/fact-check factCheck claim="The Great Wall of China is visible from the Moon with the naked eye."
```

In the conversation below the cell, find the search report and the two decisions that use it. One checks for support, the other for contradiction. Two yeses or two noes give `uncertain`. Read one of the sources. Does it discuss the view from the Moon or only the view from orbit? [What a judgment receives after a search](https://cernanto.com/docs/what-a-model-sees#what-the-code-hands-a-judgment)

One search feeds two independent questions. Does the evidence support the claim? Does it contradict it?

```ts
const verdict: FactCheckVerdict =
  supported && !contradicted ? 'true' : contradicted && !supported ? 'false' : 'uncertain';
return { verdict, sources };
```

[See the surrounding TypeScript](#/agents/examples/basics/fact-check?tab=code&file=code/index.ts&line=52)

---

## 3. What if the evidence is mixed?

The `Uses:` lines grant access to search and a judgment. Read the last sentence. A claim the sources don’t settle "is uncertain, with the sources read".

```
$ cernanto source examples/basics/fact-check
```

> Try changing “from the Moon” to “from low Earth orbit”. Check the sources as well as the verdict. Mixed evidence can return **uncertain**.

---

**[Check a whole paragraph](facts.md)** · [All examples](index.md)
