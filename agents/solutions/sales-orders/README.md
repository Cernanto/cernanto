# Did the buyer order 480 or 960 units?

A known buyer orders 40 packs of BX12. Both pack sizes are available. The mistaken BX24 interpretation even uses the correct price for that larger pack. Would you reserve it?

[Buyer submissions](samples/requests.json) · [Price agreements](../shared/sales/data/agreements.csv)

## Run the story

Open [How did 480 units become 960?](../notebooks/solutions/sales-orders.md) in the solutions namespace. Follow [the setup](../README.md#local-setup) to use a checkout. Press **Shift Enter** through the cells and check the destination after each decision.

Check the buyer’s original pack size, the two valid confirmations and the order that already shipped 60 packs.

### Additional checks from a checkout

From `agents/` with Node 26 and a local plane, run the automated checks in disposable namespaces.

```sh
node solutions/sales-orders/demo.mjs
```

The incorrect reading must create no order. Next check a valid order for 480 units and one for 960. The difference is the printed part, price and total.

```sh
node solutions/sales-orders/demo.mjs --dispatch
```

Sixty of the original 100 packs have shipped. A request to reduce the
total to 50 leaves the order and the outbox unchanged. A total of 70
is possible until another truck takes 15 while the change is paused.
The seller should keep the original 100, with 25 left, and send no
confirmation of 70.

## Try your own document

The buyer asks for forty packs. Two pack sizes exist, both in stock. The wrong reading uses a valid price and the arithmetic still balances.

[Download the challenge order](samples/WEB-1.txt), [a valid 12-pack order](samples/WEB-3.txt) and [a valid 24-pack order](samples/WEB-2.txt).

Use synthetic data only. Use a fresh solutions namespace with the initial demo providers. Run the terminal examples from `agents/`.

**In the UI** choose that namespace. On `solutions/sales-orders/desk`, select `handleSubmission`. Use `session-1`, fill `submission` with the printed PO number and drop the file on `document`. Leave `orderReference` empty for a new order.

**In the CLI** replace `NAMESPACE` with your simulation namespace. Use either the UI or the commands for one run.

```sh
cernanto call -n NAMESPACE solutions/sales-orders/desk handleSubmission submission=WEB-1 session=session-1 --file document=solutions/sales-orders/samples/WEB-1.txt
cernanto call -n NAMESPACE solutions/shared/sales findOrders sessionToken=session-1 purchaseNumber=WEB-1 -q
cernanto call -n NAMESPACE solutions/sales-orders/desk handleSubmission submission=WEB-3 session=session-1 --file document=solutions/sales-orders/samples/WEB-3.txt
cernanto call -n NAMESPACE solutions/shared/sales findOrders sessionToken=session-1 purchaseNumber=WEB-3 -q
```

The scripted reader substitutes BX24 on WEB-1. The printed BX12 line should prevent any reservation or confirmation. The second order should reserve 480 units.

**Change one detail.** Try WEB-2 with its own reference for 960 units. Change only its total and retry in a fresh namespace. Check for a hold before the sales system makes a promise.

The scripted reader demonstrates a specific case. To try new wording, deploy the ordinary reader with model access in a separate test namespace and select it as the interface default after installation. Keep personal and company data out of the example.

## How the work is divided

Verified order → interpretation → commitment policy → order and reservation → buyer correspondence

The table gives each name relative to `solutions/sales-orders/`.
See also the [shared simulated services](../shared/README.md).

| Agent                                                  | Kind      | Responsibility                                   | What to check                                                     |
| ------------------------------------------------------ | --------- | ------------------------------------------------ | ----------------------------------------------------------------- |
| [confirmation-evidence](confirmation-evidence.cern.md) | interface | Read the registered address and accepted version | Confirm only the recorded buyer's actual order.                   |
| [correspondence](correspondence.cern.md)               | task      | Buyer correspondence                             | Keep the confirmation separate from stock reservation.            |
| [desk](desk.cern.md)                                   | task      | Inside sales                                     | Check the original lines and verify the accepted order.           |
| [intake](intake.cern.md)                               | worker    | Wholesale intake                                 | Start each case and continue once accepted.                       |
| [interpretation](interpretation.cern.md)               | interface | Buyer instructions                               | Give both reading providers the same contract.                    |
| [policy](policy.cern.md)                               | module    | Commitment policy                                | Recompute the physical units and permitted promise.               |
| [reader](reader.cern.md)                               | task      | Read a purchase order                            | Interpret the supplied text without authority to commit a change. |
| [scripted-reader](scripted-reader.cern.md)             | task      | Rehearse the other pack                          | Inject the documented mistake into the same reading contract.     |

## Compare decisions

Compare the two valid pack readings and the buyer's actual text.
A stock check can accept either part. An agent that preserves only the
product name may reserve twice as many physical units. Check the
original part, packs, agreed price and total before a reservation.
For an amendment use the recorded buyer line, even after earlier
lines disappear. An independent shipment check at commit is needed
for either approach.

These are failure cases to test with the same inputs and permissions.
The scripted substitution is deliberate. It measures the desk's response
to an error and says nothing about how frequently a model makes it.

## Inspect, replay and change a rule

Use the notebook’s namespace to inspect the decision.

```sh
cernanto contract -n NAMESPACE solutions/sales-orders/desk
cernanto trace -n NAMESPACE solutions/sales-orders/desk
```

The part number determines how many physical units the order reserves. The original buyer PO identifies the order across changes.

```sh
cernanto call -n NAMESPACE solutions/shared/sales findOrders sessionToken=session-1 purchaseNumber=PO-W-170 -q
cernanto call -n NAMESPACE solutions/shared/sales findOrders sessionToken=session-1 purchaseNumber=WEB-1 -q
```

Use a fresh namespace to reset the data. Compare the original evidence,
the proposed action and the actual destination records. A rejection
by the destination is a safeguard for every caller.

In a disposable copy, try this policy change. Ask for buyer confirmation on reductions greater than 25%. The change from 100 to 70 now needs a reply. Even a valid reply cannot override 75 units already shipped.
Redeploy the changed agent and repeat the exercise with fresh records.
Compare the result with the original. Keep the two sets of evidence separate.

## The real form

Bind `confirmation-evidence`, `order-commitments` and `delivery-evidence` to one test company. Confirm buyer identity, effective price and the latest shipment position at acceptance.

See [which provider to bind](../connections/BINDINGS.md) for the simulation, local services and company drafts.

With a Business Central test company verify customer part mappings, one order per buyer PO, stock reservation and current shipped quantities at amendment. Verify the sent copy in a test mailbox before enabling confirmations. This walkthrough uses invented company data. Verify each operation
with authorized test systems before binding a live implementation. Keep
any unverified action with its current owner.
