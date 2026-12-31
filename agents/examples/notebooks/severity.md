# Severity · Would you wake the on-call engineer?

Customers can’t download their invoices. Would you page the on-call engineer? Try the same problem with just one customer and see whether the priority changes.

Use a [connected assistant](#/settings/assistant) to rate the incident. Nobody actually gets paged. Press **Shift+Enter** to step through.

## 1. Start Severity

```
$ cernanto deploy examples/basics/severity
```

## 2. Rate two incidents

Compare the broken export button with a typo. For each call, find the two levels the model chose, `severity` and `reach`. Which incident would wake the on-call engineer?

```
$ cernanto call examples/basics/severity assessIncident report="The export button does nothing when clicked, so customers cannot download their invoices. Most customers are affected."
$ cernanto call examples/basics/severity assessIncident report="The settings page heading has a typo, seen by one customer so far."
```

---

## 3. Find the paging rule

The first sentence ranks the four levels as "cosmetic, inconvenient, blocking, data loss, from least to most". The next rule says "page at blocking or worse". Find the two weights used to calculate priority. Which one affects paging?

```
$ cernanto source examples/basics/severity
```

Severity alone determines whether to page the engineer.

```ts
page: SEVERITY_LEVELS.indexOf(severity) >= SEVERITY_LEVELS.indexOf('blocking'),
```

[See the surrounding TypeScript](#/agents/examples/basics/severity?tab=code&file=code/index.ts&line=59)

## 4. Change only the reach

The export is still broken, but only one customer is affected. Predict what will happen to `page` and `priority`.

```
$ cernanto call examples/basics/severity assessIncident report="The export button does nothing when clicked, so customers cannot download their invoices. One customer is affected."
```

If both exports were rated `blocking`, both should give `page: true`. A change in reach from `most` to `one` lowers the priority from `0.666667` to `0.4`. If you got different numbers, check the two levels first.

```
$ cernanto compiled examples/basics/severity
```

> Find the two `decideLevel` calls. The ranking gives severity 60% and reach 40%. The same two levels always give the same priority even if another model rates the report differently.

---

**[Test the alert without sending it](notice.md)** · [All examples](index.md)
