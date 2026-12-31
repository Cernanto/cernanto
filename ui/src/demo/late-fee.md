# Change the cap on a late fee

A theater pays a €250 invoice 57 days late. How much does the fee change when the cap rises from 10% to 15%?

## Try both caps

Choose **Run all**. The first cell deploys the rule in the browser simulator. The second cell calls `lateFee`. Look for **25** in the reply.

```
$ cernanto deploy practice/late-fee --instructions "Given an invoice's amount in euros and how many days late it is paid, answer the late fee in euros. The first 7 days late cost nothing; from the eighth day on, each started week costs 2 percent of the amount, and the fee is at most 10 percent of the amount."
$ cernanto call practice/late-fee lateFee amount:=250 days:=57
```

In the first cell, change **10 percent** to **15 percent**. Choose **Run all** again. Eight weeks at 2% would cost €40. The new cap limits the fee to €37.50.

The simulator has prepared versions for these two caps. You can change the invoice amount and the number of days in the call.

## Find the boundary

Try 7 days and then 8. When does the first €5 charge appear? Now try 56 days and then 57. Look for the line that limits the fee in the code and the test that covers day 57.

```
$ cernanto compiled practice/late-fee
$ cernanto tests practice/late-fee
```
