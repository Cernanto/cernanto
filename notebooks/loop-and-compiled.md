# A policy with no model calls

Your finance team can write a travel policy in English. Does a model have to read the same seven rules every month? Try the same policy as a loop and a compiled task. Then change the type yourself.

Use a fresh examples namespace and connect Claude Code in [Settings](#/settings/assistant). **Shift Enter** runs the next cell. The comparison makes one model-backed call. Changing the source and deploying it also uses the coding assistant.

## 1. What would you pay?

```
$ cernanto deploy examples/workflows/expense-audit examples/workflows/expense-audit-loop examples/workflows/expense-audit-check
$ cernanto source examples/workflows/expense-audit-loop
```

Look at the order of the rules. An employee has approval for a €448.94 business flight on a Saturday, with no trip attached. Rule 3 rejects it. The approval exception in rule 5 never gets a turn. Meals and mileage also depend on earlier claims in filing order.

## 2. Run one month through both

```
$ cernanto call examples/workflows/expense-audit-check compareAudits --from notebooks/data/expense-claims.json
```

The checker starts both audits together. Each side reports `paid`, `waiting` and `seconds`. Look for €3,176.80 paid and €2,155.83 waiting for approval. Check the totals as well as `agree`, which compares individual decisions and amounts. Two audits can agree and both be wrong.

The checker calls the loop for you. Run this cell to read the loop's own trace. Look for the assistant's progress messages (`said`) and any reasoning summaries it shares (`thought`). Some providers keep the reasoning private.

```
$ cernanto trace examples/workflows/expense-audit-loop
```

On 21 December 2026 we ran these 40 claims once in each form. Both matched the independent calculation on every claim and both sums.

| Form          | Time in the call | Model cost per call | Input tokens |
| ------------- | ---------------: | ------------------: | -----------: |
| Loop          |    37.50 seconds |              $0.145 |      133,757 |
| Compiled task |   5 milliseconds |                  $0 |            0 |

The times come from each agent's trace. They exclude deployment and the time to start the command. The cost is the model's reported price, including cache use, with Claude Code on `claude-sonnet-5-5`. Compilation has a one-time cost. The task still uses a machine to run.

**Why an agent for arithmetic?** The team maintains the rules as English. Cernanto generates a tested function with a contract that another agent, an application or a person can call. The checker above is one such caller. You can read what will run.

```
$ cernanto compiled examples/workflows/expense-audit
```

## 3. Keep the policy and switch the type

In a writable workspace, open [the loop source](#/agents/examples/workflows/expense-audit-loop?tab=source), change **Type** from `loop` to `task` and press **Deploy**. Leave the instructions and the checker alone. The compiler writes the code and tests for the task. Wait for verification. The agent keeps its name and contract.

A published read-only copy needs a writable copy for this step. Skip the edit if you only want to compare the original pair. The next cell uses a model if the agent is still a loop.

```
$ cernanto call examples/workflows/expense-audit-check compareAudits --from notebooks/data/expense-claims-13.json
```

This month includes the Saturday flight as `c14`. The reference pays €1,519.00 and holds €3,582.14. A previous loop run paid the flight despite rule 3. The dates and order of the sample have since been corrected. A new run can give a different answer.

After the switch, inspect the two times and the trace. Both forms now run code. If they disagree, inspect the differing claims and add a test before relying on the policy. To restore the original pair, change **Type** back to `loop` and deploy.

[Review an invoice](invoice-review.md) when part of the work needs judgment. [Try the refund policy](loop-with-a-wrong-model.md) to see why the placement of a rule matters.
