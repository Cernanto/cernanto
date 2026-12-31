# 8 · The counter starts at 100

The bakery opens a second window. Both counters hand out tickets. How do you make sure the new one starts at 100 without resetting the original?

---

# 1. What would slip through the tests?

Install the original and read its tests. This shows the generated tests without running them again.

```
$ cernanto deploy examples/basics/counter
$ cernanto tests examples/basics/counter
```

Find `Promise.all`. Five customers ask at once. The test checks that the tickets are consecutive and distinct.

Now find `v >= 1`. Would the first test accept 42, 43, 44? Yes. It checks a positive starting number and the steps between numbers. It never insists on ticket 1.

---

# 2. Open a second window

This is a separate agent called `practice/counter`. Use that name only for this exercise. Read the program and the test under it. Would giving out 42 first pass this time?

Select the `deploy` cell below and press **Shift+Enter**. On your own platform, your coding assistant writes and tests the program. This may take a few minutes and use paid quota.

```
$ cernanto deploy practice/counter --type service --instructions 'Keep a single count across calls. Each call to next takes no arguments and returns the next ticket number, starting at 100. Hand out consecutive numbers, even when customers arrive together.' --tests 'On a fresh counter the first three calls return 100, 101 and 102.'
```

Take two tickets from your new window. Then take one from the original.

```
$ cernanto call practice/counter next
$ cernanto call practice/counter next
$ cernanto call examples/basics/counter next
```

> A fresh second window gives you **100**, then **101**. The first window carries on with its own count.

## 3. Make every ticket even

Go back to the editable program. Replace “Hand out consecutive numbers” with “Hand out only even numbers”. In the test, replace **100, 101 and 102** with **100, 102 and 104**. Deploy again. Run the two calls to `practice/counter` and look for a gap of two.

```
$ cernanto tests practice/counter
```

Find the check for 102. You changed the promise and the test together.

---

## Optional · Write one in your workspace

Open a terminal in an empty folder. If you already have a `pickup` agent, choose a new name. Use it in place of `pickup` in the filename and commands below.

Save the following program as `pickup.cern.md` or use the name you chose. If you want to work with a coding assistant, run `cernanto skill` in the same folder to install the language guide.

```markdown
# Pickup desk

Uses: cernanto/decision, cernanto/llm

Given a message, decide whether the customer is ordering or
collecting. Return their choice and ticket number. If they
didn’t give a number, return null for the number.

## Tests

“I’m collecting my cake” is a pickup with no ticket number.
```

Run these commands from that folder. The first compile uses your assistant and can take a few minutes.

```text
cernanto deploy pickup
cernanto contract pickup
cernanto compiled pickup
cernanto tests pickup
```

Use the function and input that **Contract** shows. In **Agents → pickup → Trace**, compare “I’m here to collect my order. My ticket number is 45.” with “I’m collecting my cake.” Look for **45** and **null**.

**What do you keep?** Edit `pickup.cern.md` to change the rule. Commit it and `.cern/pickup.cern` together in Git. The package carries the contract, code and tests. A teammate can deploy the same package.

---

A customer writes “I was charged twice.” How much can you tell from that message?

**[Continue to 9 · I was charged twice](model.md)**
