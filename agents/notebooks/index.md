# Welcome

Two customers take tickets at your bakery. Then the ticket machine crashes. Will the next customer get 3 or 1?

Want to test an AI agent first? [Would you post this €6,000 invoice?](your-supplier.md) Run it with your coding assistant or try the recorded loop in the browser demo.

## 1. Start the counter

In Cernanto, the English is the program. This one keeps a single count for everyone who calls it. A **service** remembers its state between calls.

```markdown
# Counter

Type: service

Hand out queue numbers from one count this agent keeps for everyone
who calls it. Each call gets the next number: 1, then 2,
then 3, and so on. Never hand out the same number twice, even when
calls arrive together.
```

Select the command below and press **Shift+Enter**, or use the orange play button in the toolbar. Step through one cell at a time. This installs the compiled counter, so you can start without a model.

```
$ cernanto deploy examples/basics/counter
```

## 2. Take two tickets

Select the first `next` cell below. Press **Shift+Enter** once per customer. Remember the second number.

```
$ cernanto call examples/basics/counter next
$ cernanto call examples/basics/counter next
```

> A fresh counter gives you **1**, then **2**. If you’ve used it before, make your prediction from the last ticket you saw.

## 3. Crash the ticket machine

Use a practice counter nobody else needs. A crash interrupts other calls to it. Run **crash**, wait for **A new process is ready**, then take another ticket.

```
$ cernanto crash examples/basics/counter
$ cernanto call examples/basics/counter next
```

> **Did you get 3?** With no other callers, you should get the number after your last ticket.

## 4. See what survived

Run this cell and find **Calls in**. To see the table change, run the last ticket cell once more. Each call adds one to the count.

```
$ cernanto ls examples/basics/counter
```

The counter records calls in a journal. The new process replayed them to recover the count. On your own platform you can also see memory and journal size. A dash means a figure isn’t available.

## 5. Look inside

The compiler gave the counter a function called `next`. Open its **contract** to see what it takes and returns. Then look for two lines in the generated TypeScript.

```
$ cernanto contract examples/basics/counter
$ cernanto compiled examples/basics/counter
```

`let issued = 0` starts the count in a fresh process. `issued += 1` advances it. The model helped write that code. Giving out tickets needs no model calls.

Next, let a model take an order. Can a customer talk the program into a discount?

**[Continue to 2 · Two croissants for a euro?](bakery.md)**
