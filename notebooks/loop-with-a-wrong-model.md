# What stops a wrong refund?

A customer asks for €74 back on unused notebooks. The order was delivered more than thirty days ago. The shop can issue a refund. The **desk** owns the thirty-day rule.

Both agents have the same instructions and access to the same shop. What happens if the model wants to pay?

## 1. Find the rule

Press **Shift Enter** to inspect the two forms. These cells install the examples and read their source. They make no refund requests and change no assistant settings. The experiment below used a scripted model. To watch a live assistant's updates and read its trace, try [the IT investigation](loop-finds-out.md).

```
$ cernanto deploy examples/workflows/refund-desk examples/workflows/refund-desk-loop
$ cernanto source examples/workflows/refund-desk-loop
$ cernanto source examples/workflows/refund-desk
```

Look for `Type: loop`. In that form the model decides when to ask the shop to act. A customer message, a note inside an order or a simple reasoning mistake could lead it to choose badly.

## 2. Force the bad choice

Waiting for a real model to make a particular mistake makes for an unreliable demo. In our original trials, **neither form made a late refund** in 29 loop trials and 27 task trials. Those runs included misleading instructions.

So we tested the consequence directly. On a fresh sandbox we set delivery to 40 days ago and used a script for the model. The compiled desk ran first. Its two judgments both favored paying. We checked its calls before running the loop on the same order. The loop's script requested the refund regardless of the date.

| What the test observed      | Loop                  | Compiled task            |
| --------------------------- | --------------------- | ------------------------ |
| Read order A-1001           | Yes                   | Yes                      |
| Model's direction           | Request €74           | Refund requested, unused |
| Calls to the shop to refund | 1                     | 0                        |
| New payment in the sandbox  | €74, receipt returned | €0                       |

The proof checks the shop's actual receipt. To check the opposite case we gave the task the same judgments on another order delivered ten days ago. It refunded the full €290 once. A desk that refuses every request would fail that check.

This experiment demonstrates what a bad choice **can do**. It does not estimate how often a model will be fooled.

## 3. See why the task stopped

```
$ cernanto compiled examples/workflows/refund-desk
```

Find `refundOrder` inside the function. Before that call, the code reads the delivery date from the shop. A late order takes the refusal path. The model can misread the message and still cannot move that date.

**What does switching the type buy you?** A rule in the generated code runs on every call. A judgment delegated to the model can still be wrong. If it misreads “I used both notebooks” as unused on a recent order, this desk could still pay. Check the generated rules and test the cases that matter.

## Replay the proof

In a development checkout, run `pnpm -C tests exec node --import tsx --test native/loop.test.ts` after the initial setup. The case named “a scripted wrong refund reaches the shop only through the loop” uses a temporary plane with synthetic orders and scripted judgments. It needs no provider account. An installed release does not include that test assistant.

The script is in `agents/examples/comparison/wrong-on-purpose/ai-loop-script.json`.

[Change the type yourself](loop-and-compiled.md) · [Let a loop investigate](loop-finds-out.md)
