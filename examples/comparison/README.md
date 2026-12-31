# Who chooses the next step?

A loop gives the model tools and lets it decide how to handle each request. A task runs code that Cernanto generates and tests from the instructions. It can still use a model for a judgment. Start with [the €6,000 bill](../../notebooks/invoice-intake.md) in a fresh examples namespace with Claude Code connected.

| Try                                                                   | What to look for                                                                                                                          |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| [Would you post this €6,000 invoice?](../../notebooks/invoice-intake.md) | An extra zero changes the bank account number. Check the [recorded calls and the runner](invoice-intake/README.md).                       |
| [Review an invoice](../../notebooks/invoice-review.md)                   | Both forms have the same four read tools. At 50 lines the task sent just two descriptions to the decision and three fields to the writer. |
| [Investigate an IT incident](../../notebooks/loop-finds-out.md)          | Resolve routine tickets with code. Let a read-only loop diagnose unfamiliar failures and report uncertainty to an engineer.               |

## What the calls cost

Claude Code on `claude-sonnet-5-5`, 21 December 2026. Prices in USD are the provider's reported model usage per call, including cache effects. The examples exclude hosting and the one-time compile. The invoice and expense rows are individual observations. The refund row averages eight requests per form for unused items within the policy.

| Workload                                 |    Loop |    Task | What the task asks the model                                                                         |
| ---------------------------------------- | ------: | ------: | ---------------------------------------------------------------------------------------------------- |
| [50-line invoice](results/invoice.json)  | $0.0713 | $0.0143 | Compare one pair of names and draft a buyer note                                                     |
| Exact invoice match                      | $0.0542 |      $0 | Nothing                                                                                              |
| [Ordinary refund](results/refund.json)   | $0.0614 | $0.0264 | Interpret the request, decide whether the customer says the goods are unused, and draft the response |
| [40 expense claims](results/policy.json) | $0.1446 |      $0 | Nothing                                                                                              |

The invoice task and the loop both found €150 extra on line 1. At 5, 50 and 200 lines, the task asked the same two small questions. The size of the model's full input also depends on provider instructions, responses and cache use. See the [measurements](results/invoice.json) for every size. A single run does not predict a future ratio.

## Reproduce a comparison

Run these commands in the workspace containing `cernanto.json` and `examples/`. The plans are local and make no calls.

```sh
node examples/comparison/trials.mjs invoice --plan
node examples/comparison/trials.mjs policy --plan
```

For live calls, use a practice plane with Claude Code as the default assistant and the LLM decision provider. The task's judgments follow the plane's settings. Choose the same model as the loop and check the reported model names before comparing. Setup creates three **new** namespaces and deploys the supplied packages. The refund trials use the sandbox chat. The IT trials read fictional diagnostics. The live runs consume model usage.

```sh
node examples/comparison/trials.mjs setup
node examples/comparison/trials.mjs invoice --only INV-050
node examples/comparison/trials.mjs report
```

To collect all four invoice pairs, omit `--only INV-050`. The runner skips the pair it already recorded. For the recorded month of expenses, use `policy --only 40-claims`. To print the input and reference answers locally, use `batch --seed 1040 --claims 40`.

- `policy` runs one month per size and side by default. `policy --published-counts --plan` previews the historical sample sizes of 10, 40 and 10 months per side on the corrected generator. Removing `--plan` schedules 60 loop calls on a clean run.
- `one` runs refund cases. Each uses a new order. The runner reads actual refund results in the trace. A missing outcome stays unknown.
- `two` runs the IT desk on IT-41 through IT-44. The report checks the route, whether a cause is known and the evidence IDs. Review the diagnosis and proposed next check against the records yourself.
- `--out DIR` selects an experiment directory. The default is `~/.cernanto/labs/loop-comparisons-v2`. Reports go under its `results/`. Keep namespace and requested model options consistent across commands. A changed local package, runner or setup needs a fresh directory. On a changed plane, start fresh too.
- The checkout's native proof uses a temporary plane for the scripted refund. From the development checkout run `pnpm -C tests exec node --import tsx --test native/loop.test.ts`. The public examples workspace needs no rehearsal setting.

## Recorded policy checks

Both agents got all 40 decisions right in the [recorded month](results/policy.json). Compare the [original claims](expense-claims.json) with [a second month](expense-claims-13.json). The [scripted refund](wrong-on-purpose/ai-loop-script.json) tests what happens if a model requests a late payment. In that test the loop issued €74. The task read the date and stopped. The script tests the safeguard. It cannot tell you how often a model makes the mistake.

In the [shipment checks](results/dispatch-receipts.csv), both agents chose to hold the wrong box. The loop missed the one-second deadline. With five seconds to decide, it stopped the box.

[Refund deadline](refund-window.md) records three requests before a policy change and one after. [Escalation timeout](invoice-timeout.md) compares one and two approval windows. These terminal records supply the website comparisons.

## Earlier work

[Archived measurements](results/archive/README.md) retain the original trial data and its limitations. The [hand-written comparison loop](loop/refund-loop.ts) is a separate SDK example. The paired measurements above use Cernanto's `Type: loop` agents, with the same instructions and function contracts as their task counterparts.
