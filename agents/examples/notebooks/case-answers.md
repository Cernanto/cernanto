# Case answers · Which questions should the help desk answer?

A customer says they paid for three notebooks and received two. The desk can see their order. Does that give it enough information to answer?

Use sandbox chat, orders and mail. Your [connected assistant](#/settings/assistant) classifies the request. Press **Shift+Enter** to step through.

## 1. Start the desk

```
$ cernanto deploy examples/workflows/case-answers
```

## 2. Try three questions the desk handles

The code uses the order and invoice to write each answer. Check that `answeredByDesk` is true.

```
$ cernanto call examples/workflows/case-answers answerCase orderId=A-1001 question="Where is my order?"
$ cernanto call examples/workflows/case-answers answerCase orderId=A-1006 question="Did my payment go through?"
$ cernanto call examples/workflows/case-answers answerCase orderId=A-1003 question="When is the invoice due?"
```

> **Read the last reply in each cell.** Check the order status, payment and due date against the shop records in the trace.

---

## 3. Find the list of topics

```
$ cernanto source examples/workflows/case-answers
```

The model picks a topic. The desk has code for three topics and hands the rest to a person.

```ts
topic = await decision.decideWhich(
  { question: asked },
  'Which single one of these does the customer message ask, or does it ask none of them? A message that reports a problem or asks for an act asks none of them.',
  TOPICS,
);
```

[See the surrounding TypeScript](#/agents/examples/workflows/case-answers?tab=code&file=code/index.ts&line=56)

## 4. Ask about the missing notebook

Jonas wants to know what happened to his order. In the first reply, check **Answered By Desk**. In the second, find the message the desk sent to a person for review.

```
$ cernanto call examples/workflows/case-answers answerCase orderId=A-1012 question="I paid for three notebooks and only two arrived. What happened?"
$ cernanto call examples/sandbox/chat read chat="#support"
```

The order proves what Jonas bought. It cannot establish which items reached him.

> Check the message in **#support** for A-1012. Compare it with the three answers above. Extend the supported topics only when you can name the records needed for a reliable answer.

---

**[Inspect the missing item yourself](case-facts.md)** · [All examples](index.md)
