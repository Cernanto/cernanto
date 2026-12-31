# 7 · Choose your next project

Your counter’s tests could pass even if the first ticket were 42. How would you catch that mistake?

**[Try lesson 8 · The counter starts at 100](mine.md)**

Compare two working programs and their tests. All these workshops are installed. Choose by what you want to do.

| I want to…                | Start here                                             | What to try                                                 |
| ------------------------- | ------------------------------------------------------ | ----------------------------------------------------------- |
| Write my first agent      | [8 · Try my own rule](mine.md#2-open-a-second-window)  | Change the starting number and its test in the notebook.    |
| Investigate a payment     | [9 · I was charged twice](model.md)                    | Compare a picture with card payments in a CSV.              |
| Check a receipt           | [10 · Would you approve €149?](claim.md)               | Compare a claim with a picture of the receipt.              |
| Call my agent from an app | [11 · Follow a ticket](people.md)                      | Use Trace, the Map, HTTP and MCP.                           |
| Run an email workflow     | [12 · Wait for a person](sandbox.md)                   | Approve a claim after the service crashes.                  |
| Change a policy           | [13 · Check a supplier’s bill](workflows.md)           | Catch €150 on a PDF and decide who reviews it in lesson 14. |
| Set a review limit        | [14 · Which bills need approval?](your-rule.md)        | Compare two rules for a bill exactly €150 over budget.      |
| Check a retry             | [15 · Ask for the same refund twice](refund-desk.md)   | Compare the receipt IDs for two requests.                   |
| Recover a support call    | [16 · Interrupt a support call](support-follow-up.md)  | Count the alerts and send a notice to triage.               |
| Approve a bill            | [17 · Approve a supplier invoice](invoice-approval.md) | Deliver the same PDF twice and approve a price difference.  |

---

[Test the €6,000 invoice](your-supplier.md) to see who can post a bill. [Investigate a failed upload](investigate.md) to see how a loop works with read-only tools.

# Optional projects from Git

**Choose one collection.** To stay here, [continue with lesson 8](mine.md). Each optional collection opens in a separate workspace called a _namespace_. Your bakery stays here in `default`.

If you already cloned the collection, switch to its namespace at the top. To get a fresh copy, change the name after `-n` before you run the clone cell.

## Explore individual examples

**39 recipes.** A customer requests the same €29 refund twice. Could the shop pay twice? Compare two receipts in **Sandbox**. Then try **Would you post this €6,000 invoice?** to compare a loop and a task.

```
$ cernanto git clone https://github.com/Cernanto/cernanto --branch examples --follow -n examples
```

Choose **Open the namespace examples → Notebooks → Examples**. Open **Sandbox**, start the shop and run both €29 refund calls. Try **Team notes** for questions about files or **Clock** for a scheduled worker. You can also try the [support desk](support-follow-up.md) and [invoice approval](invoice-approval.md) in the installed lessons.

> Choose **default → Notebooks** to return. The `--follow` option tracks branch updates. Your edits stay local. [See how Git works](https://cernanto.com/docs/git#what-a-commit-holds)

---

## Try the solutions

**11 complete business scenarios.** Open [invoice A](data/A.pdf) and [invoice H](data/H.pdf). A reader reports 30 bags worth €855 on **both** bills. Which payment should the company stop?

```
$ cernanto git clone https://github.com/Cernanto/cernanto --branch solutions --follow -n solutions
```

Choose **Open the namespace solutions → Notebooks → Solutions**. Start with **Would you pay half this invoice?** The reader makes a deliberate error. Check which bill reached the ledger. In the order record, `2850` cents is €28.50 per bag.

## Prefer a spreadsheet?

Open [two campaigns](data/campaign-sample.csv). Rule B requires two good days. Rule E requires three. Which campaign gained €10? Which lost it?

### Check your answer

C0000 lost €10. C0002 gained it. [See all 400 changes](data/campaign-changes.csv) from 1,000 fictional campaigns. In **Solutions**, choose **Advertising campaigns** to run the comparison.

---

**[Continue to 8 · The counter starts at 100](mine.md)**
