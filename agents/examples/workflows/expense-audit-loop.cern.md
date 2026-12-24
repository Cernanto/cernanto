# Expense audit loop

Type: loop

A month of expense claims, held to the company's travel policy. Given
the claims of one month, in the order they were filed, decide each
one: approved, reduced, rejected, or waiting for a manager's approval,
with the amount the company pays for it. Answer every claim's
decision, its amount and the rule that decided it, by the claim's id
and in the order given, and the two sums: what is paid, and what waits
for approval.

A claim says its id, the employee, the day of the expense and the day
it was filed, its category, the amount claimed in euros, whether it
has a receipt, whether it was approved in advance, and the trip it
belongs to when it belongs to one. A meal says the part of its amount
that was alcohol. A hotel says its city and its nights. A flight says
its class, economy or business, and its hours. A mileage claim says
its kilometres. A client entertainment claim says how many people
attended.

The policy, one rule at a time and in this order. The first rule that
rejects a claim decides it, and nothing of a rejected claim counts
towards a later claim's limits.

1. A claim that repeats an earlier claim of the list, the same
   employee, day, category and amount claimed, is rejected as a
   duplicate, whatever became of the earlier one.
2. A claim filed more than sixty days after the day of its expense is
   rejected.
3. An expense on a Saturday or a Sunday is rejected unless it belongs
   to a trip.
4. A claim of more than 25 euros with no receipt is rejected. Mileage
   needs no receipt.
5. What a claim is worth depends on its category, and a claim that is
   worth nothing is rejected:
   - a meal is worth its amount less the alcohol. An employee's meals
     of one day are paid up to 60 euros together, in the order they
     were filed: a meal is paid what is left of the day's 60, and one
     for which nothing is left is rejected;
   - a hotel is paid up to its city's rate for each night: 220 euros
     in London, 200 in Paris, 160 in Berlin and 140 anywhere else;
   - a flight in economy is worth the amount claimed. A flight in
     business class is worth the amount claimed when it lasts more
     than six hours or was approved in advance, and is rejected
     otherwise;
   - mileage is paid by the kilometre and never by the amount claimed:
     30 cents for each of an employee's first 500 kilometres of the
     month, counted over their mileage claims in the order they were
     filed, and 20 cents for each kilometre beyond;
   - client entertainment is paid up to 75 euros for each person who
     attended;
   - a taxi, a train and any other expense are worth the amount
     claimed.
6. A claim that was not approved in advance waits for a manager's
   approval when it is worth more than 500 euros, when it is a taxi
   worth more than 80 euros, when it is client entertainment worth
   more than 300 euros, or when its category is none of those this
   policy names. Its amount is what it would be paid.
7. Every other claim is paid what it is worth: reduced when that is
   less than the amount claimed, and approved otherwise.

A rejected claim's amount is zero. Amounts are in euros, to the cent.

## Tests

One list proves the rules that touch each other, every claim filed in
November 2026 by Dana and with a receipt unless said otherwise. Three
meals on Tuesday 3 November: 30 euros with 6 of alcohol is reduced to
24; 40 is reduced to 36, which is what is left of the day's 60; and 12
is rejected. Mileage of 400 kilometres is paid 120, and a later claim
of 300 kilometres is paid 70: 100 of them at 30 cents and 200 at 20.
A hotel of two nights in Berlin for 400 is reduced to 320. A taxi of
95 waits for approval with 95, and another taxi of 95 on another day,
approved in advance, is approved. A train of 30 with no receipt is
rejected, and so are a meal on Saturday 7 November with no trip, a
train filed 61 days after its day, a business flight of five hours not
approved in advance, and the second of two trains that are the same.
What is paid and what waits are the sums of those amounts.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
