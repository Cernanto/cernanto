# 9 · I was charged twice

“I was charged twice for order A-1042.” Ada wants her money back. Before you refund her, which record would you check?

[Route the message](#1-route-the-message) · [Check the payments](#2-check-the-payments) · [Recover a task](#3-recover-a-task)

---

# 1. Route the message

Find “classify” and “pick out” in the source. Run the two calls. Only the problem changes.

```
$ cernanto deploy examples/basics/triage
$ cernanto source examples/basics/triage
$ cernanto call examples/basics/triage triage message="I was charged twice for order A-1042" minutes:=0
$ cernanto call examples/basics/triage triage message="The page freezes when I open order A-1042" minutes:=0
```

> **Billing** became **technical**. Both replies should name **A-1042**. Try “I can’t sign in.” What if there’s no order number?

```
$ cernanto compiled examples/basics/triage
```

Find `orderId: string | null`. The English said “when it names one”. Look for `Promise.all` to see how both questions run together.

---

# 2. Check the payments

Ada sent a coffee receipt. The card company sent a CSV. On the Map, select **csv-parse**. The library reads the rows and the model reads the receipt. Click the two attachments in the request and count the **Collected** payments on A-1042.

```
$ cernanto deploy examples/basics/charge-check
$ cernanto map examples/basics/charge-check
$ cernanto call examples/basics/charge-check checkCharge orderId=A-1042 --file receipt=notebooks/data/coffee.png --file activity=notebooks/data/card-activity.csv
```

> **Payment Count 1, Extra Eur 0.** A released payment never settled. Ada saw two entries, but the shop collected €14.90 only once.

Now try another order for the same amount. Only the order ID changes.

```
$ cernanto call examples/basics/charge-check checkCharge orderId=A-1043 --file receipt=notebooks/data/coffee.png --file activity=notebooks/data/card-activity.csv
```

**Two payments, €14.90 extra.** The model read the picture. Code filtered and summed the CSV locally. [Check what went to the model](#/agents/examples/basics/charge-check?tab=code).

---

# 3. Recover a task

Can Triage finish without paying for the same two answers again? This time it pauses for **15 seconds** after the answers arrive (`minutes:=0.25`).

Use a quiet demo. Look for **This call waits** under the form. That lets you run another cell while Triage waits.

1. Find the `crash` cell below before you start. It ends the process and interrupts other calls to this agent.
2. Run the `triage` cell once. When **Decide which** and **Llm list** have both replied, run `crash` during the pause.
3. Let the first cell finish on its own. Then run `trace`.

```
$ cernanto call examples/basics/triage triage message="I was charged twice for order A-1042" minutes:=0.25 &
$ cernanto crash examples/basics/triage
$                                                       # Ada’s original request
$ cernanto trace examples/basics/triage
```

> **Check the crash cell** for “A new process is ready”. In the trace, count outgoing questions. You should see one **Decide which** and one **Llm list**.

Recovery reuses recorded replies and waits out the remaining time. If you missed the pause, run the `triage` cell again to start a new request. Run the crash cell during the new pause.

---

Ada’s receipt says €14.90. What happens if she claims €149?

**[Continue to 10 · Would you approve €149?](claim.md)**
