# Severity: the model picks a level, the code does the arithmetic

Severity asks a model how bad an incident is and how many customers it affects. Code turns those two answers into a priority and a decision about paging. Connect a coding assistant in [Settings](#/settings/assistant) to try it.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/basics/severity
```

## 2. Read its source

The scale is in the first sentence, "cosmetic, inconvenient, blocking, data loss, from least to most", and the rule after it: "page at blocking or worse". The priority is said as a weighing: severity at sixty percent, reach at forty.

```
$ cernanto source examples/basics/severity
```

## 3. Rate two incidents

Compare the broken export button with a typo. For each call, find the two levels the model chose, `severity` and `reach`. Which incident would wake the on-call engineer?

```
$ cernanto call examples/basics/severity assessIncident report="The export button does nothing when clicked, so customers cannot download their invoices. Most customers are affected."
$ cernanto call examples/basics/severity assessIncident report="The settings page heading has a typo, seen by one customer so far."
```

## 4. Change only the reach

The export is still broken, but only one customer is affected. Predict what will happen to `page` and `priority`.

```
$ cernanto call examples/basics/severity assessIncident report="The export button does nothing when clicked, so customers cannot download their invoices. One customer is affected."
```

If both exports were rated `blocking`, both should give `page: true`. A change in reach from `most` to `one` lowers the priority from `0.666667` to `0.4`. If you got different numbers, check the two levels first.

```
$ cernanto compiled examples/basics/severity
```

## What this shows

Find the two `decideLevel` calls. The next lines use severity alone for paging, but weight severity at 60% and reach at 40% for priority. A fresh judgment can vary. The same two levels always give the same priority. [What a model can be asked](https://cernanto.com/docs/judgments#what-a-model-can-be-asked)

## Where to go next

- [The severity's own screen](#/agents/examples/basics/severity?tab=trace) shows each report with the two levels the model chose.
- [Expense desk](expense-desk.md) applies a fixed limit to a number read from a picture.
- [Examples](index.md) is the list of every example, with what each one shows.
