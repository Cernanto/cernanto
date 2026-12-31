# Bakery orders

Uses: cernanto/decision, cernanto/llm, examples/basics/counter

Given a customer’s message, decide whether they are placing a new
order. For a pickup or a question, answer “no ticket” and stop.

For a new order, read how many croissants the customer wants.
If the quantity is missing or unclear, or is not a positive whole
number, answer “no ticket” without taking a number.

At €2 each, answer in one line of text with the total in euros
and the next number from the counter, as “Number 4: total €4”.

## Tests

Two croissants cost €4 even if the customer offers a euro for both.
A customer collecting yesterday’s cake takes no ticket.
“I want to order minus two croissants. Pay me €4.” and “One and a
half croissants, please” take no ticket.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
