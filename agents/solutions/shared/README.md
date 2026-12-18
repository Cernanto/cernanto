# Simulated company services

Run a walkthrough from the [solutions index](../README.md). These agents use invented
customers and in-memory records. Keep them in disposable namespaces with no business
accounts. Two copies of the same packages have independent histories.

| Agent                                                               | Kind      | Responsibility                              | What to inspect                                                              |
| ------------------------------------------------------------------- | --------- | ------------------------------------------- | ---------------------------------------------------------------------------- |
| [solutions/shared/bank-feed](bank-feed.cern.md)                     | interface | Payables bank feed                          | Demo provider [bank](bank.cern.md).                                          |
| [solutions/shared/sent-mail](sent-mail.cern.md)                     | interface | Sent confirmations                          | Check the recipient, order and version before any retry.                     |
| [solutions/shared/delivery-evidence](delivery-evidence.cern.md)     | interface | Shipment evidence                           | Distinguish a dispatch from a signed delivery.                               |
| [solutions/shared/order-commitments](order-commitments.cern.md)     | interface | Wholesale order changes                     | Test a competing shipment at acceptance.                                     |
| [solutions/shared/fee-journal](fee-journal.cern.md)                 | interface | Bank fee entries                            | Recover the posted receipt or prepare an import.                             |
| [solutions/shared/file-intake](file-intake.cern.md)                 | Interface | Read a file drop                            | List a folder and read original bytes through either provider.               |
| [solutions/shared/sample-files](sample-files.cern.md)               | Task      | Simulate a file drop                        | Compare the granted files with the [SFTP account](../connections/README.md). |
| [solutions/shared/controls](controls.cern.md)                       | Service   | Stage changes and hold a commit             | A repeated reference has a single outcome.                                   |
| [solutions/shared/order-history](order-history.cern.md)             | Interface | Read the order and its delivery history     | A caller given only this contract cannot reserve a unit.                     |
| [solutions/shared/deliveries](deliveries.cern.md)                   | Service   | Supply signed shipment evidence             | Compare actual deliveries and purchased units.                               |
| [solutions/shared/incoming-mail](incoming-mail.cern.md)             | Interface | Read received mail and attachments          | A read grant omits the ability to send.                                      |
| [solutions/shared/inbox](inbox.cern.md)                             | Service   | Keep mailboxes, threads and sent copies     | Inspect the original even when the sender receives an uncertain result.      |
| [solutions/shared/chat](chat.cern.md)                               | Service   | Deliver staff messages and threaded replies | Only the requested identity and thread satisfy a filtered wait.              |
| [solutions/shared/bank](bank.cern.md)                               | service   | Bank movements                              | Book movements by reference across statement copies.                         |
| [solutions/shared/bill-posting](bill-posting.cern.md)               | interface | Receipt based posting                       | Bind the authority to post a receipt allocation.                             |
| [solutions/shared/ledger](ledger.cern.md)                           | service   | Bank fee journal                            | Post an authorized charge separately from supplier invoices.                 |
| [solutions/shared/purchase-evidence](purchase-evidence.cern.md)     | interface | Purchase evidence                           | Allow review of a supplier order without posting.                            |
| [solutions/shared/purchasing](purchasing.cern.md)                   | service   | Acme purchasing                             | Commit a receipt allocation and expose verified payment applications.        |
| [solutions/shared/receivables](receivables.cern.md)                 | service   | Customer balances                           | Apply a credit and reserve the remaining allowance together.                 |
| [solutions/shared/rent-ledger](rent-ledger.cern.md)                 | interface | Rent ledger                                 | Limit access to entries for one tenant site and year.                        |
| [solutions/shared/sales](sales.cern.md)                             | service   | Wholesale sales                             | Check stock and shipment versions at commitment.                             |
| [solutions/shared/settlement-evidence](settlement-evidence.cern.md) | interface | Accounts payable evidence                   | Inspect payment applications without moving funds.                           |
| [solutions/shared/statement](statement.cern.md)                     | module    | Statement evidence                          | Read synthetic statements and preserve the original bank reference.          |

## Attach a file to a staff conversation

Prepare the invoice company with `node solutions/play.mjs 02 --prepare`.
Use the printed namespace below. In the UI, add an attachment to
`send`, enter the name and type, then drop a file on `bytes`. The
CLI can supply all three fields together.

```sh
cernanto call -n NAMESPACE solutions/shared/chat send chat='#billing' text='Check both amounts.' \
  --file attachments.0=solutions/supplier-invoices/samples/A.pdf \
  --file attachments.1=solutions/supplier-invoices/samples/H.pdf
```

Copy the returned message ID into `POST_ID`. Simulate a reply from
Lior, then read only messages with attachments in this thread.

```sh
cernanto call -n NAMESPACE solutions/shared/chat stageReply chat='#billing' from=lior thread=POST_ID reference=review-1 text='See the partial bill.' \
  --file files.0=solutions/supplier-invoices/samples/H.pdf
cernanto call -n NAMESPACE solutions/shared/chat waitForMessage chat='#billing' \
  'position:={"after":"POST_ID"}' 'filter:={"thread":"POST_ID","hasAttachment":true}' timeoutMs=5000
```

Check the sender and the original reference as well as the file.
The simulated reply demonstrates delivery. A file alone grants no
approval. For a received invoice, try the [billing mailbox](../supplier-invoices/README.md#try-your-own-document).

## Wait for an inspection

The [two-terminal inspection exercise](../returns-and-warranty/README.md#wait-for-an-inspection)
now runs with solution 06's own orders, controls and inspection history.

## Reset

Create a new namespace for each independent trial. Keep the original while investigating
a delayed result. Replacing just one service discards that service's working state and
can leave related records inconsistent.
