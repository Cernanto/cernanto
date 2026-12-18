# The simulated shop

Start [the story](../README.md) with `node demo.mjs` from the solution
folder. The shop starts with 120 paid orders, 123 tracked units,
42 returns and 60 customer cases. These are synthetic records.
Agent ids here begin with `solutions/returns-and-warranty/simulation/`.

| Agent                                      | Kind    | What it owns                                                                                                                                | Try or inspect                                                             |
| ------------------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| [controls](controls.cern.md)               | service | Staged events and pauses                                                                                                                    | Lose a payment reply, then inspect the event history.                      |
| [crm](crm.cern.md)                         | service | [Signed-in cases](fixtures/cases.csv) and clarification waits                                                                               | T-7100 belongs to Mira. An unrelated buyer cannot reply on her ticket.     |
| [orders](orders.cern.md)                   | service | [Orders](orders/data/orders.csv), [units](orders/data/lines.csv), [catalog](orders/data/catalog.csv) and [returns](orders/data/returns.csv) | Look up which unit owns the reservation after a lost reply.                |
| [deliveries](deliveries.cern.md)           | service | [Retail shipment evidence](deliveries/data/retail.csv)                                                                                      | Check the delivery age and signature on A-1100-1.                          |
| [payments](payments.cern.md)               | service | [Captures](payments/data/charges.csv), partial refunds and receipts                                                                         | Compare the two operations on pay_9100 after the retry window expires.     |
| [messages](messages.cern.md)               | service | [Sample mail](messages/data/care.json), buyer outbox and private alerts                                                                     | Verify that only the buyer gets the full decision.                         |
| [scripted-reader](scripted-reader.cern.md) | service | [Recorded readings](scripted-reader/cases.json)                                                                                             | The first reading selects the jacket, even though the buyer wrote “shoes”. |

## Trace the purchase

| Customer case | Order  | Unit              | Return | Amount | Payment  |
| ------------- | ------ | ----------------- | ------ | ------ | -------- |
| T-7100        | A-1100 | A-1100-1 · shoes  | 41     | €20    | pay_9100 |
| T-7100        | A-1100 | A-1100-2 · jacket | 42     | €15    | pay_9100 |
| T-7100        | A-1100 | A-1100-3 · bag    | Kept   | €39    | pay_9100 |

A second order, A-1101, contains two units of the same product.
Return 44 must follow the second unit's recorded line at €24.
The first unit at €30 must stay free of a reservation.

Each run uses a fresh namespace. Repeating the walkthrough resets the
whole scenario together. To change a fact, edit its source record in a
copy of this folder and run the story again. The compiler picks up
changes to granted files. Keep related prices and payment totals in sync.
