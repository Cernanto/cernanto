# Shortlist · Which article will help?

A customer forgot their password. Two of four articles could help. Which one should you send first? Then ask about a topic none of them covers.

A [connected assistant](#/settings/assistant) ranks the articles you supply. Press **Shift+Enter** to step through.

## 1. Start Shortlist

The program uses `cernanto/decision` to select from a list. Its last sentence gives you a useful test.

> When no article answers it, answer an empty shortlist and no article.

```
$ cernanto deploy examples/basics/shortlist
```

## 2. Rank the four articles

Open [the question and articles](data/reset.json). Two titles mention passwords. Would you choose the sign-in instructions or the email guide?

```
$ cernanto call examples/basics/shortlist shortlist --from notebooks/data/reset.json
```

> **Compare Shortlist with Article.** Expect a password article first. The model decides which titles fit and in what order. The first match becomes the suggested reply. If **Article** says “same as above”, open **Raw** and compare `article.title` with `shortlist[0].title`.

---

## 3. Try a question the articles can’t answer

[The second input](data/cancel.json) changes only the question to “How do I cancel my subscription?”

```
$ cernanto call examples/basics/shortlist shortlist --from notebooks/data/cancel.json
```

> **Look for Shortlist [] and Article null.** If an article comes back, check its text. Did the model choose something irrelevant?

## 4. Where does the recommendation come from?

The English says “best first and at most three”. The compiler uses `decideFilter` to rank and limit the matches.

```
$ cernanto source examples/basics/shortlist
```

One decision ranks the matching articles. Code selects the first, if any.

```ts
const first = found[0];
return { shortlist: found, article: first ?? null };
```

[See the surrounding TypeScript](#/agents/examples/basics/shortlist?tab=code&file=code/index.ts&line=50)

> Compare the result with the titles in the input. Every selected article came from your list. Try replacing a title in a personal copy and see whether it changes the ranking.

---

**[Read the articles from files](team-notes.md)** · [All examples](index.md)
