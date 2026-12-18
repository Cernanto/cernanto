# Triage: a judgment with a fixed set of answers

A model can be held to a short list of answers, so that code can act on what it says. Triage reads a support message and answers one of three categories. It asks a model, so it needs a coding assistant connected in [Settings](#/settings/assistant).

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/basics/triage
```

## 2. Read its source

The three categories are in the first sentence: "billing, technical or account access". The answer is always one of those three, never a sentence of the model's own.

```
$ cernanto source examples/basics/triage
```

## 3. Route two messages

The first answers `"category":"technical"` and no order id. The second answers `"category":"billing"` and the order it names, `A-1042`. Each takes a few seconds.

```
$ cernanto call examples/basics/triage triage message="The reports page shows an error every time I open it" minutes:=0
$ cernanto call examples/basics/triage triage message="I was charged twice for order A-1042" minutes:=0
```

## 4. Make it wait before it answers

The source says "Wait the given minutes, then answer the category and the order id." With a tenth of a minute the answer comes six seconds later than the others, and the conversation under the cell shows the wait as `slept 6.0s`.

```
$ cernanto call examples/basics/triage triage message="I cannot sign in since yesterday" minutes:=0.1
```

## 5. Crash Triage during the wait

This time give Triage a minute. The `&` keeps the first cell open. Watch its conversation until both judgments have returned. While it waits, run the crash cell yourself. **Run all** pauses before the crash.

```
$ cernanto call examples/basics/triage triage message="I was charged twice for order A-1042" minutes:=1 &
$ cernanto crash examples/basics/triage
$                                                       # the original call answers
{"category":"billing","orderId":"A-1042"}
$ cernanto trace examples/basics/triage
```

Wait for the original answer before reading the trace. Look for one pair of judgments. The replacement reads both answers from the journal and waits out the rest of the minute.

What if you changed the agent’s instructions during that minute? A deploy can start a new version for later calls while the old version finishes this one. The crash above recovered the **same** version. [Try the two-version experiment in an editable checkout](https://cernanto.com/docs/versions-side-by-side#try-it).

## What this shows

- **A judgment has a shape.** The category is one of three words, so the code that receives it can branch on it.
- **Two judgments are asked at once.** The source says "both at the same time": the category and the order id do not wait for each other.
- **A wait is one sentence.** The agent sleeps in the middle of its work and goes on, with nothing held busy meanwhile.

## Where to go next

- [The triage's own screen](#/agents/examples/basics/triage?tab=trace) shows each message with the two judgments under it.
- [Examples](index.md) is the list of every example, with what each one shows.
