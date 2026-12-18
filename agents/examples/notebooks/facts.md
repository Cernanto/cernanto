# Facts: one agent uses another

An agent uses another by naming it on its `Uses:` line. It does not say how to call it: the compile reads the other's contract. Facts picks the claims out of a text and has each one checked by the fact checker. It asks a model and searches the web, so it needs a coding assistant connected in [Settings](#/settings/assistant).

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

Installing it brings the fact checker it uses.

```
$ cernanto deploy examples/basics/facts
```

## 2. Read its source

`Uses:` names `examples/basics/fact-check`. No sentence says "check each claim with the fact checker", and none repeats what the checker takes or answers.

```
$ cernanto source examples/basics/facts
```

## 3. Check a text

The text makes three claims. Which one will be missing from the answer? This call makes several web searches.

```
$ cernanto call examples/basics/facts facts text="Mount Everest is the tallest mountain above sea level. It sits on the border of Nepal and China, and it was first climbed in 1935."
```

Find the separate Fact check calls under the result. Look for the one about 1935. The first recorded ascent was in 1953. Compare the checker’s verdict with what Facts returned to you. [How callers use another agent’s contract](https://cernanto.com/docs/how-it-works#typed-contracts-and-composition)

## What this shows

- **Granting is enough.** The source names the agent and says what to answer. How to call it comes from the checker's own contract.
- **The checks can overlap.** Open the call’s timeline and compare when the checks started.
- **Each agent keeps its own record.** One call here is three calls of the fact checker, each with its search.

## Where to go next

- [The facts' own screen](#/agents/examples/basics/facts?tab=trace) shows the three calls to the fact checker inside this one.
- [The Map](#/map?agent=examples/basics/facts) draws the two agents and the line between them.
- [Examples](index.md) is the list of every example, with what each one shows.
