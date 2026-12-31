# Triage · Who handles a double charge?

“I was charged twice for order A-1042.” A colleague needs the right team and an order number. Can the agent keep both answers if it crashes before replying?

Your [connected assistant](#/settings/assistant) picks a category and extracts an order ID. The messages are examples. Nothing is sent to a team. Press **Shift+Enter** to step through.

## 1. Start Triage

```
$ cernanto deploy examples/basics/triage
```

## 2. Route two messages

`message=` gives the agent text. `minutes:=0` gives it the number zero so it answers without waiting. Predict which message will produce an order ID. Then change only `A-1042` to `A-1099` in the second message. What should change in the result?

```
$ cernanto call examples/basics/triage triage message="The reports page shows an error every time I open it" minutes:=0
$ cernanto call examples/basics/triage triage message="I was charged twice for order A-1042" minutes:=0
```

---

## 3. Which decisions can run together?

The excerpt below omits the license. The words “when it names one” allow a missing order ID. The category must still be one of the three choices.

```markdown
# Triage

Uses: cernanto/decision, cernanto/llm

Given a support message and a number of minutes: classify the message
as billing, technical or account access, and pick out the order id
when it names one, both at the same time. Wait the given minutes, then
answer the category and the order id.
```

```
$ cernanto source examples/basics/triage
```

Classifying a message and extracting order IDs can run in parallel.

```ts
const [category, ids] = await Promise.all([
  decision.decideWhich(
    { message: text },
    'Which kind of support request is the message?',
    CATEGORIES,
  ),
  llmList(
    { message: text },
    'Which order id does the message name? An order id is the identifier of an order the message mentions.',
    { maxItems: 1 },
  ),
]);
```

[See the surrounding TypeScript](#/agents/examples/basics/triage?tab=code&file=code/index.ts&line=39)

## 4. Make it wait before it answers

A tenth of a minute is six seconds. Look for the pause after both answers in the trace. The model takes additional time.

```
$ cernanto call examples/basics/triage triage message="I cannot sign in since yesterday" minutes:=0.1
```

---

## 5. Crash Triage during the wait

This time give Triage a minute. The `&` keeps the first cell open. Watch the conversation until both judgments have returned. While it waits, run the crash cell yourself. **Run all** pauses before the crash.

```
$ cernanto call examples/basics/triage triage message="I was charged twice for order A-1042" minutes:=1 &
$ cernanto crash examples/basics/triage
$                                                       # the original call answers
{"category":"billing","orderId":"A-1042"}
$ cernanto trace examples/basics/triage
```

Wait for the original answer before reading the trace. Look for one pair of judgments. The replacement reads both answers from the journal and waits out the rest of the minute.

---

## Two live versions

What if you changed the agent’s instructions during that minute? A deploy can start a new version for later calls while the old version finishes this one. The crash above recovered the **same** version. [Try the two-version experiment in an editable checkout](https://cernanto.com/docs/versions-side-by-side#try-it).

**Optional.** Open two terminals in a separate, editable checkout. Start the long call in the first terminal and leave it running. Use the second terminal for the edit and deployment. In `examples/basics/triage.cern.md`, change “answer the category and the order id” to “answer the category, the order id and the minutes it waited”. Deploying the edit uses your coding assistant.

<!-- lab exercise -->

```
$ cernanto call examples/basics/triage triage message="I was charged twice for order A-1042" minutes:=10 &
```

<!-- lab edit examples/basics/triage.cern.md
answer the category and the order id.
=>
answer the category, the order id and the minutes it waited.
-->

```
$ cernanto deploy examples/basics/triage
$ cernanto call examples/basics/triage triage message="I was charged twice for order A-1042" minutes:=0
{"category":"billing","orderId":"A-1042","minutes":0}
```

Compare the active versions. The new call includes `minutes`. The original answer still has two fields.

<!-- lab exercise -->

```
$ cernanto calls examples/basics/triage
$ # the original version finishes the ten-minute request
{"category":"billing","orderId":"A-1042"}
```

> A task recovers the unfinished call and its recorded steps. Calling Triage again starts a new task. It has no counter shared across requests.

---

**[Use the category to decide who answers](case-answers.md)** · [All examples](index.md)
