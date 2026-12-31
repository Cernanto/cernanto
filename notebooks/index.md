# Solutions

Pick a decision you make at work and try it with a fictional company. Compare the original request with the record in the system that received it.

**Start with [Would you pay half this invoice?](supplier-invoices.md)** Open the coffee supplier’s PDF and spot an €855 mistake. When the supplier sends the same bill twice, how many bags does the desk record?

Press **Shift+Enter** to run one cell at a time. Each case has a **Next** link where you can stop. Keep going if you want to inspect the program or try your own model.

---

## What landed on your desk?

| My work            | The decision I need to make                                                            | Where I’ll check                 |
| ------------------ | -------------------------------------------------------------------------------------- | -------------------------------- |
| Accounts payable   | [Is the half bill legitimate?](supplier-invoices.md)                                   | Goods remaining on the order     |
| Inside sales       | [Did the buyer order 480 bottles or 960?](sales-orders.md)                             | Stock reservations               |
| Customer care      | [Mira’s refund says pending. Pay again?](returns.md)                                   | Bank and shop receipts           |
| Site operations    | [Which crew earned the extra $3,000?](contractor-acceptance.md)                        | Signed shifts and active tickets |
| Receivables        | [How much of a $12,000 deduction can I credit?](customer-deductions.md)                | Two promotion balances           |
| Loan servicing     | [Did we reverse the right repayment?](loan-notices.md)                                 | The four linked entries          |
| Corporate actions  | [Did the bank cancel our instruction?](corporate-actions.md)                           | Active shares at the bank        |
| Lease audit        | [Does the tenant owe $12,000 for the roof?](lease-recovery.md)                         | Work order and delivery proof    |
| Records release    | [Which discharge note did the requester ask for?](medical-record-release.md)           | The recipient’s mailbox          |
| Network operations | [Will an East clinic correction touch West?](provider-network-corrections.md)          | Individual release receipts      |
| Paid acquisition   | [Who gets the last €12? Which show should stop advertising?](campaign-optimization.md) | Budget changes and an ad account |

## Before you run

Use a fresh **Solutions** workspace with the supplied simulations. These desks can write to whichever providers are selected. Keep company accounts in a separate pilot. The core cases require no model or business sign-in.

- **You play both sides.** You can make the simulated reader misread a document or make the bank lose its reply. The desk still follows its policy. Check the receiving system to see what changed.
- **When a call waits**, leave it open and run the next cell to answer it. If Run all pauses, continue one cell at a time. Open the last reply above **Raw** to see the result.
- **Trying again?** Clearing the results leaves the records in place. Run each case once in a fresh workspace. To start over, switch to **default → Notebooks → 7 · Choose your next project**. In **Try the solutions**, enter a new name after `-n`. Run that cell again.

---

## Try a pilot

Pick a past decision where you know the outcome. Make a fictional copy of the document, then use **Try your own document** to see how your model reads it. The suggested answer cannot trigger a payment or delivery in that exercise.

For a technical review, compare **Source** with **Compiled**, then follow a call in **Trace**. The invoice, refund and campaign cases also compare the same policy with a model-driven loop. These optional calls use model quota.

When you’re ready to connect a system, try a single lookup in a separate test workspace. The interface defines what the desk can ask for. The provider supplies the answer. For example, compare a purchase receipt from a test ERP with the sample in **Supplier invoices**. Keep the posting and email providers simulated. [Check available providers and their status](https://github.com/Cernanto/cernanto/blob/main/agents/solutions/connections/BINDINGS.md).
