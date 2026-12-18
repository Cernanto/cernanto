# Receipt allocation

Uses:

- solutions/shared/purchase-evidence
- solutions/shared/bill-posting
- solutions/supplier-invoices/matching

Post a supported Acme supplier bill or credit exactly once for its
order revision, approval and receipt allocations. Compare the original
page and covering message with the reading, current receipts and
postings. A credit reduces only the original bill's documented units.
A missing receipt may arrive before the supplied deadline. A changed
order invalidates prior approval. Keep quantities and rates positive
and distinguish the signed total of a credit from its reduction.
Offer a separate read-only check before approval. Distinguish an
absent posting, an identical posting with its reference, a different
document under the same identity and unavailable evidence. Match
the entity, supplier, number, order, receipt, currency, quantities
and amounts. This check must never allocate or post.

Match credits to their recorded allocations by positive reduction
amounts in cents. A printed minus means the same reduction. A posted
credit keeps its goods receipt when comparing an exact repeat, even
if the original bill has since been reduced. Recover the same posting
when the receipt agrees or was omitted. A different receipt conflicts.

Hold the entire document on a discrepancy, missing printed total or
unreliable history. Leave service invoices to staff. A hold or referral
must leave every allocation untouched. Confirm the exact
allocations by lookup even after a lost reply, without resubmission.
Report the decision, figures, differences, posting reference and units
left on the receipt.

## Tests

Uses:

- solutions/shared/purchasing
- solutions/shared/controls

Acme received 60 units of Espresso beans from V-101 at 28.50 EUR
on PO-1043, GR-2202. Compare a proposed 30 with 60 printed, missing
total, wrong supplier or receipt, one-second expiry, stale approval
and service order PO-1045.

On acme purchasing lose the reply for PART-10 (10 units) and
compare allocations on replay and a changed copy. Check the
read-only result for all three before posting, after posting and
after a price change. Inspect the actual purchasing history. Try a missing
original and a 20-unit credit for bill 4411 on PO-1057. The printed
credit is −570.00 on GR-2216. Compare its original posting reference
with a repeat and a copy naming GR-2202.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
