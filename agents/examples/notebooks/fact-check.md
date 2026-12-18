# Fact check: search the web, then judge

What an agent knows of the world is a search and a judgment over what the search found. This one checks a claim against published sources and answers true, false or uncertain. It asks a model and searches the web, so it needs a coding assistant connected in [Settings](#/settings/assistant).

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/basics/fact-check
```

## 2. Read its source

Its `Uses:` lines grant a search and a judgment. The last sentence is the honest part: a claim the sources do not settle "is uncertain, with the sources read".

```
$ cernanto source examples/basics/fact-check
```

## 3. Check a claim

This one is false. The answer is `"verdict":"false"` with the sources it read. A real search runs, so it takes about half a minute.

```
$ cernanto call examples/basics/fact-check factCheck claim="The Great Wall of China is visible from the Moon with the naked eye."
```

In the conversation, find the search report and the two decisions that use it. One checks for support, the other for contradiction. Two yeses or two noes give `uncertain`. Read one of the sources. Does it discuss the view from the Moon or only the view from orbit? [What a judgment receives after a search](https://cernanto.com/docs/what-a-model-sees#what-the-code-hands-a-judgment)

## What this shows

- **The verdict is one of three words.** True, false or uncertain, so a caller can act on it.
- **It shows its sources.** The pages it read come back with the verdict.
- **It can say uncertain.** A claim that no source settles is not guessed at.

## Where to go next

- [The fact check's own screen](#/agents/examples/basics/fact-check?tab=trace) shows the search and what came back from it.
- [Facts](facts.md) uses this agent to check every claim in a text.
- [Examples](index.md) is the list of every example, with what each one shows.
