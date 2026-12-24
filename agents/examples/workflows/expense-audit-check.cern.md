# Expense audit check

Uses:

- examples/workflows/expense-audit
- examples/workflows/expense-audit-loop

Two audits of one month, set side by side: the compiled audit and the
loop audit. Given the claims of one month, ask both for their
decisions at the same time, and answer whether the two agree on every
claim, how many claims they decided differently, and each of those
claims with both decisions and both amounts, the compiled audit's
first. Two decisions agree when they are the same decision for the
same amount, to the cent, and a claim that one of the two did not
decide is decided differently. Answer as well what each of the two
pays in all, what each holds for approval, and how long each took to
answer, in seconds. Every input id is unique and each audit must
return exactly one decision for each input id. Refuse duplicate ids
and unexpected decisions in words naming the id. A missing decision
is a difference. Before comparing, refuse either audit's answer if
any decision amount is a fraction of a cent, even when both audits
gave that amount. For example 1.005 euros is invalid.

## Tests

Mocks:

- examples/workflows/expense-audit
- examples/workflows/expense-audit-loop

Both audits are mocks, so the check is proven by what it does with
their answers. Two audits that answer the same three decisions agree,
with no claim named. When the loop audit answers one of the three with
another amount, and one with another decision, the check says that the
two do not agree, counts two, and names those two claims with both
decisions and both amounts, the compiled audit's first.
Refuse two decisions for the same id even if the last one is correct,
an id outside the input and a decision amount of 1.005 euros. A missing
decision is a difference.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
