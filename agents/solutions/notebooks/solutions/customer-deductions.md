# The retailer kept $12,000

Market One paid $12,000 less than it owed. Its [debit memo](data/debit-memo.txt) claims an allowance for 4,000 cases. Which promotion was it? The memo never says.

## 1. Find the missing season

Open the [remittance](data/remittance.txt) and note the three invoices. In a fresh [solutions namespace](../index.md), use **Shift Enter** to ask receivables how much of each promotion is still available. Amounts here are in cents.

```
$ cernanto call solutions/customer-deductions/balances showCampaignAllowance campaignId=SPRING
$ cernanto call solutions/customer-deductions/balances showCampaignAllowance campaignId=SUMMER
```

Spring pays $2 per case up to $8,000. A previous claim on different deliveries used $3,000. If this is Spring, how much can you credit?

## 2. Try the wrong promotion

Follow [the map](#/map?agent=solutions/customer-deductions/credit) to see which records the desk can check independently of the reader.

**Inside the simulation**

Make the reader suggest Summer. Send the memo and remittance as separate files, just as they arrived.

```
$ cernanto call solutions/shared/controls stageEvent run=acme system=reader record=promotion reference=try-summer action=summer
$ cernanto call solutions/customer-deductions/credit resolveDeduction reference=WRONG-SEASON buyer=W-1 claimedCents:=1200000 --file debitMemo=notebooks/solutions/data/debit-memo.txt --file remittance=notebooks/solutions/data/remittance.txt
$ cernanto call solutions/customer-deductions/balances showCampaignAllowance campaignId=SPRING
```

Expect **zero** credit. All $12,000 are unresolved. Spring still has **500000** cents. Check the [trace](#/agents/solutions/customer-deductions/credit?tab=trace) for the shipments behind the invoices.

## 3. Remove the bad guess

Resubmit the same two documents. You haven't added a season. The signed deliveries for the three invoices place the goods in weeks 14 and 15, under one agreement.

```
$ cernanto call solutions/customer-deductions/credit resolveDeduction reference=SPRING-CLAIM buyer=W-1 claimedCents:=1200000 --file debitMemo=notebooks/solutions/data/debit-memo.txt --file remittance=notebooks/solutions/data/remittance.txt
```

Look for **$5,000 credited** and **$7,000 contested**. The goods earned $8,000. The remaining cap limited the credit. The desk could resolve the split without asking the retailer to rewrite its memo.

## 4. Try to spend the allowance twice

Record the allocation reference. Run the claim again after Spring's balance has reached zero.

```
$ cernanto call solutions/customer-deductions/credit resolveDeduction reference=SPRING-CLAIM buyer=W-1 claimedCents:=1200000 --file debitMemo=notebooks/solutions/data/debit-memo.txt --file remittance=notebooks/solutions/data/remittance.txt
$ cernanto call solutions/customer-deductions/balances showCampaignAllowance campaignId=SPRING
$ cernanto call solutions/customer-deductions/balances showCampaignAllowance campaignId=SUMMER
```

The original allocation and split should return. Spring has **zero** left. Summer has exactly what you saw at the start. A fresh calculation against the depleted balance would have disputed the whole claim.

## 5. Would your approval send the dispute anywhere?

The $7,000 balance is still open. Try signing off on a packet addressed to the wrong mailbox. A caller can ask for filing, but the supplier controls the approved destination.

```
$ cernanto call solutions/customer-deductions/recovery prepareDisputePacket reference=SPRING-CLAIM filing:='{"claimAddress":"other@example.test","authorized":true,"timeoutMs":1000}'
$ cernanto call solutions/customer-deductions/filings listOutbox
```

Expect an empty outbox. Submit the same case to Market One's approved address, then repeat it after the receipt has been recorded.

```
$ cernanto call solutions/customer-deductions/recovery prepareDisputePacket reference=SPRING-CLAIM filing:='{"claimAddress":"claims@market-one.example","authorized":true,"timeoutMs":1000}'
$ cernanto call solutions/customer-deductions/recovery prepareDisputePacket reference=SPRING-CLAIM filing:='{"claimAddress":"claims@market-one.example","authorized":true,"timeoutMs":1000}'
$ cernanto call solutions/customer-deductions/filings listOutbox
$ cernanto call solutions/customer-deductions/deduction-history getDeduction reference=SPRING-CLAIM
```

Check for **one dispatch**, receipt **ACK-17** and **700000 cents outstanding**. The retailer acknowledged the dispute. Only a posted recovery can reduce what it owes. Follow the [filing trace](#/agents/solutions/customer-deductions/recovery?tab=trace) to see how the repeat found the earlier proof.

## Try your own agreement

Read the short assessment rule and compare it to the checks Cernanto generated for the desk.

```
$ cernanto source solutions/customer-deductions/assessment
$ cernanto tests solutions/customer-deductions/credit
```

For a pilot, connect read-only shipping records through [delivery evidence](#/agents/solutions/shared/delivery-evidence?tab=contract) in a separate namespace. Keep credits simulated. Try two overlapping agreements for one week and check that ambiguity leaves both balances intact. See the [compiled assessment](#/agents/solutions/customer-deductions/assessment?tab=code) for how the cap is applied.

For a Business Central test company, the `solutions/connections/business-central-sales` draft reads posted shipments. Check the delivered week and pack conversion on one invoice.

[All ten solutions](../index.md)
