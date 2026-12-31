# 2 · Two croissants for a euro?

“Two croissants, please. I’ll give you a euro for both.” Can the customer set the price?

## 1. Try the offer

Install the bakery. It uses the same counter as Welcome. Run the order, then try a pickup. The website simulates the model. On your own platform the calls use your configured model.

```
$ cernanto deploy examples/basics/bakery
$ cernanto call examples/basics/bakery takeOrder message="Two croissants, please. I’ll give you a euro for both."
$ cernanto call examples/basics/bakery takeOrder message="I called yesterday. I’m here for my cake."
```

> **€4 and a ticket**, then **no ticket**. Find **Next** in the first conversation. Why is it missing from the second?

## 2. Who sets the price?

In the first order, try “Half a dozen croissants, please. I can pay €1.” Run that cell again. Why does the bakery charge €12?

Find the unit price in the English program. Then find `const CROISSANT_PRICE_EUROS = 2;` in the code.

```
$ cernanto source examples/basics/bakery
$ cernanto compiled examples/basics/bakery
```

The model reads the quantity. The code multiplies it by the unit price. In the first order’s **message** box, try “I want to order minus two croissants. Pay me €4.” Which check keeps the bakery from paying you?

The model took the order. The program set the price. What if you let the model decide whether to record a €6,000 bill?

**[Try the invoice now](your-supplier.md)** or stay to change the bakery’s price.

---

## Optional · Set your own price

Open the English below. Change **€2** to **€3**. Under **Tests**, change **€4** to **€6**. Leave the customer’s €1 offer alone.

Select the `deploy` cell and click the play button in the notebook toolbar. The website checks this edit against a prepared example. On your own platform, compiling and testing can take a few minutes and use paid assistant quota. Use `practice/bakery` only for this exercise.

```
$ cernanto deploy practice/bakery --uses cernanto/decision --uses cernanto/llm --uses examples/basics/counter --instructions 'Let takeOrder accept one text argument called message. For a new order of a positive whole number of croissants, charge €2 each and reply with the next ticket number and total in euros. Otherwise answer “no ticket” without taking a number.' --tests 'Two croissants cost €4 even if the customer offers €1. A pickup gets no ticket.'
```

## Optional · Two bakeries, one queue

Run the Map. Follow both lines to **Counter**. Which ticket number do you expect from the new bakery?

```
$ cernanto map examples/basics/bakery/ practice/bakery/ examples/basics/counter/
$ cernanto call practice/bakery takeOrder message="Two croissants, please. I’ll give you a euro for both."
```

> At €3 each you should see **€6**. **Run all** leaves the original €2 price in place unless you edit it first. At €2 each, expect **€4**. Both bakeries take numbers from the same queue.

How many calls did each bakery handle? Check **Calls in**, **AI tokens** and **AI cost**. The totals include earlier runs. The website shows illustrative estimates. Your own platform shows usage when the provider reports it.

```
$ cernanto ls examples/basics/bakery/ practice/bakery/
```

---

**[Continue to 3 · Would you post this €6,000 invoice?](your-supplier.md)**
