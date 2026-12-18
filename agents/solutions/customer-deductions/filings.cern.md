# Retailer filing desk

Type: service

Implements: solutions/customer-deductions/dispute-filing

Uses: file:filings/approvals.csv

Keep the simulated supplier approvals and retailer outbox. Accept a
complete packet only against the exact supplied approval. Hold one
dispatch per original reference across concurrent deliveries, including
after its receipt arrives. Refuse an altered packet or address. Report
the linked receipt when supplied. Leave a dispatch without proof pending
at the deadline. Show the outgoing packets for inspection.

## Tests

Uses: file:filings/approvals.csv

W-1, SPRING-CLAIM revision 2, 700000 cents and
claims@market-one.example are the approved case. Compare the wrong buyer, address, amount and revision
with a correct filing and two simultaneous repeats. Expect one outbox
entry and ACK-17. CM-4 has no receipt.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
