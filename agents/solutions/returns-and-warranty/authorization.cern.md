# Buyer refund authority

Type: module

Decide whether a buyer's entire original message authorizes the
proposed refund. Only “Please refund return 41.” or “Refund return 41”
with the actual number, ignoring case, outer whitespace and a final
period, counts as authorization. Require the proposed return and intent
to agree. Separate a status inquiry, a request needing clarification,
and a refusal for quoted, conditional, negated or multiple instructions.

A question about the progress or whereabouts of an existing refund
for a named return is a status inquiry even when it names the refund.
A question asking to start a refund still needs confirmation.
An unnamed return needs
a neutral question about which return the buyer means, without
endorsing an unverified number. Return the decision and any confirmed
number or clarification.

## Tests

Use the same refund proposal for a quoted training example, a
conditional request, a status question, two actions and a direct
instruction. Compare an incorrect reading of 42 for an explicit 41.
With a proposal of 42, “I sent the shoes back. Can you refund me?”
needs clarification. Compare “Where is the money for return 42?”,
“Where is my refund for return 41?” and “Can you refund return 41?”
The first two ask for progress. The third requests a new action.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
