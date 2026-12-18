# Loan servicing history

Type: interface

Find a client by external id and list that client's loans.
Inspect a loan by numeric id only when it belongs to the client.
Include currency, status, principal, outstanding amount and transaction
history with references, dates, amounts and reversals as recorded.
Keep missing and denied requests distinct. Support a named account.
No authority to book a lender entry or to move money.

## Tests

On the demonstration account find CERN-CLIENT-1 and select its
USD 1000 loan. Require a 100 repayment, principal outstanding 900
and no disclosure under an unrelated client. Check an absent id.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
