# Solutions

Take a turn at one of the desks in simulated companies. Open the original document, give the reader a plausible wrong answer and check what actually changed in the company’s records.

## Start with a refund

[Mira sent back the shoes](solutions/returns.md). The reader picks the jacket. You get to play Mira, answer the desk and make the payment receipt disappear. Can you find the money before anyone pays twice?

Prefer a quick first look? Open [the coffee invoice](solutions/supplier-invoices.md). The reader reports 30 bags twice. Only one bill should post.

## How to play

1. **Check the namespace** at the top. Use a fresh copy of the solutions with simulated systems only. The first installation selects the simulated providers. A repeat run keeps the current settings, even if someone changed the payment or mail provider. Keep company accounts in a separate pilot namespace.
2. Press **Shift Enter** to move through the cells. Use **Run all** for a quick tour, then read the results from the top. The scripted reader makes the same mistake each time you start fresh. No model key or company login is needed.
3. When you see **&**, the call can stay open while you act. When **Run all** pauses, check the waiting call, then continue to let the next cells answer it. If you open a trace, come back to the notebook to finish the case.
4. **Check the destination.** A desk can lose a reply after a bank, shop or portal has acted. Compare its answer with the record the other system kept.

You can run all the solutions in the same fresh namespace. A repeat call sees the records you just changed. To start a story from the beginning, make a fresh copy under a new namespace name. Clearing the page only clears what you see.

## What is an interface?

An interface is the name a desk uses to ask for a service. For example, `purchase-evidence` can read an order from the demo company, ERPNext or PostgreSQL. The namespace decides which provider answers. The notebooks call the same interfaces as the desks.

**Inside the simulation** marks the first time you act on the company's side. You can deliver a file, make a payment receipt disappear or play a customer. These controls belong to the demo. A real bank or mailbox has its own way to produce those events.

## Pick a decision

| Solution                                                                       | Your challenge                                                                                            |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| [01 · Medical record release](solutions/medical-record-release.md)             | Both visits are authorized. Stop the wrong month and decline an extra document.                           |
| [02 · Supplier invoices](solutions/supplier-invoices.md)                       | Keep a mistaken half bill off the books, then post a genuine one once.                                    |
| [03 · Corporate actions](solutions/corporate-actions.md)                       | Change a share instruction while the bank is still cancelling the old one.                                |
| [04 · Contractor charges](solutions/contractor-acceptance.md)                  | Find the right crew when two genuine approvals are worth $3,000 each.                                     |
| [05 · Customer deductions](solutions/customer-deductions.md)                   | Split a $12,000 deduction using three invoices and a memo that omits the season.                          |
| [06 · Returns and warranty](solutions/returns.md)                              | Recover one €20 refund after the provider's duplicate protection expires.                                 |
| [07 · Loan notices](solutions/loan-notices.md)                                 | Catch the wrong reversal even though the final balance would be right.                                    |
| [08 · Sales orders](solutions/sales-orders.md)                                 | Stop a valid pack size from doubling a shipment.                                                          |
| [09 · Provider network corrections](solutions/provider-network-corrections.md) | Change a batch during review and prove a West clinic visit was left alone.                                |
| [10 · Lease recovery](solutions/lease-recovery.md)                             | Distinguish a repair from a replacement, then prove delivery of one objection.                            |
| [11 · Advertising campaigns](solutions/campaign-optimization.md)               | Two rules increase 200 settings apiece. Change one cent and follow the allocation into the compiled code. |

## Make one change of your own

Open [the map](#/map) and pick the agent that made the decision. **Source** shows its English instructions. **Compiled** shows the code Cernanto runs. A `tests` cell displays the tests that came with the agent. A trace shows the calls you just made.

For your first pilot, copy the work into a separate namespace you can edit. Choose one historical case your team already settled. Connect one read-only test system to the interface the notebook names. Keep the agents that send, pay or publish bound to simulations. Compare the same case before and after the switch.

Then change one sentence in a copy of the policy. Connect a [coding assistant](#/settings/assistant), deploy the change and check the tests and the destination again. Keep the old case as a test for the next edit.

Each story names a possible first connection. You’ll find the provider sources in the full checkout. The simulation deliberately leaves them out. Treat a draft as a starting point that still needs credentials and a successful test deployment.

For example, in a pilot with the ERPNext reader already deployed and verified, change just the purchase evidence setting. Leave bill posting simulated. Here is the terminal command for a namespace called `pilot`.

```text
cernanto config -n pilot solutions/shared/purchase-evidence default=solutions/connections/erpnext
```

Run the same read you saw in [supplier invoices](solutions/supplier-invoices.md) using the test company's own order reference.

```text
cernanto call -n pilot solutions/shared/purchase-evidence getOrderEvidence orderId=PO-1043
```

Check the received quantity against ERPNext. Replaying a notebook never changes the selected provider. To switch back, finish any open work first, then set the default explicitly.

```text
cernanto config -n pilot solutions/shared/purchase-evidence default=solutions/shared/purchasing
```
