# Which return did the buyer mean?

Mira paid €74. The €20 shoes and the €15 jacket passed inspection.
She kept the €39 bag. A message arrives.

> I sent the shoes back. Can you refund me?

The scripted reading selects the jacket. Would you approve it? Both refunds
would fit the charge. Check the two reservations before looking at the total.

## Run the story

Open [The refund that went through in silence](../notebooks/solutions/returns.md) in the solutions namespace. Follow [the setup](../README.md#local-setup) to use a checkout. Press **Shift Enter** through the cells and check the destination after each decision.

Answer as Mira and take away the payment receipt. Compare the shop’s pending reservation with the card statement before you restore the lookup.

### Additional checks from a checkout

Copy the whole `returns-and-warranty` folder, including its hidden
`.cern` directories. From inside that folder, run the commands below
with Node 26, the Cernanto CLI and a local development plane. From the
repository's `agents/` workspace, first run
`cd solutions/returns-and-warranty`.

```sh
node demo.mjs --intake
```

The [launcher](workspace.mjs) stages just this shop in a temporary
workspace, keeping the agent ids the same wherever the folder lives.
It excludes [company connections](connections/README.md). No Shopify
store, Stripe login, Salesforce org or shared solution folders are
needed. A new compile uses the plane's configured coding assistant.

This creates a fresh namespace, binds the simulated systems and uses the
scripted reader. It plays the buyer and inspector, hides the payment lookup
and then restores it. The final inquiry enters through the worker. Leave
off `--intake` to run the same conversation by direct call alone.
Inspect the printed namespace with `cernanto trace` or run it again for
a clean replay. All outgoing messages stay in the simulated mailbox.

To leave eight inspections open, use
`node demo.mjs --backlog`. An unrelated inquiry
must finish while all eight buyers are waiting. The walkthrough then
approves the inspections in reverse order and checks the eight charges.
The same run lets a clarification expire. Check the pending handoff,
one private staff alert even after replay, and no payment on expiry.
The verified buyer replies late with “Please refund return 18.”
Intake should open a fresh request and pay €27 on the correct
charge. A repeated answer must leave exactly one receipt.

| Try                                                                 | Look for                                                                                 |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Read the shoes message as return 42                                 | A request for clarification, zero reservations and €0 refunded.                          |
| Specify return 41 and lose the payment response                     | The payment exists but the shop holds the reservation until receipt lookup is available. |
| Expire the temporary key, restore lookup and ask where the money is | The recovered receipt confirms €20 refunded.                                             |
| Request 41 again                                                    | The original remedy still covers the unit.                                               |
| Request return 42 explicitly                                        | Two receipts worth €35 in all, leaving €39.                                              |

The walkthrough first injects a positive reading into a refusal,
“Please do not refund return 41.” It checks for zero attempted writes.
It also refunds the second of two units of the same product on another
order, checking the original line price and receipt.

The initial reading should never authorize the jacket. The shop can reject
a second remedy on the same unit, but has no way to infer which eligible
item the buyer meant. Read the actual amounts in the payment record.
A matching total alone would hide a payment on the wrong return.

## Try it by hand

Run `node demo.mjs --prepare` to load a fresh shop. Replace
`NAMESPACE` with its printed name throughout. These commands run the
first two decisions and show the receipts separately.

```sh
cernanto call -n NAMESPACE solutions/returns-and-warranty/simulation/scripted-reader readBuyerQuestion message="I sent the shoes back. Can you refund me?" -q
request=$(node -p 'JSON.stringify({request:{customer:"mira",order:"A-1100",message:"I sent the shoes back. Can you refund me?",reading:{category:"new-return",returnReference:"42"}}})')
cernanto call -n NAMESPACE solutions/returns-and-warranty/returns resolveReturn --args "$request" -q
cernanto call -n NAMESPACE solutions/returns-and-warranty/simulation/payments showPayment payment=pay_9100 -q
cernanto call -n NAMESPACE solutions/returns-and-warranty/simulation/controls stageEvent run=acme system=payments record=pay_9100 reference=lost-41 action=lost-reply
request=$(node -p 'JSON.stringify({request:{customer:"mira",order:"A-1100",message:"Please refund return 41.",reading:{category:"new-return",returnReference:"41"}}})')
cernanto call -n NAMESPACE solutions/returns-and-warranty/returns resolveReturn --args "$request" -q
cernanto trace -n NAMESPACE solutions/returns-and-warranty/returns
cernanto call -n NAMESPACE solutions/returns-and-warranty/simulation/payments showPayment payment=pay_9100 -q
cernanto call -n NAMESPACE solutions/returns-and-warranty/simulation/orders getReservation unitId=A-1100-1 -q
```

Look for an unknown payment response followed by a lookup and a receipt.
Try staging `hide-lookup` under a second event reference before the refund.
Withhold confirmation until you stage `restore-lookup` and ask for status.
An unresolved unit stays reserved. For a second exercise try the
[inspection wait](#wait-for-an-inspection).

## Deliver the same request twice at once

```sh
node concurrent.mjs
```

Two copies of “Please refund return 44.” reach the shop before either
has reserved the item. Both see the same €54 charge. The shop accepts
one reservation, and only its owner may ask for a refund. The payment
service pays €24, loses its reply and temporarily hides the receipt.
Both callers must leave the outcome pending.

The [exercise](concurrent.mjs) then expires the provider’s temporary
duplicate protection. Another €24 would still fit the charge. On replay
the desk retrieves the original receipt, attaches it to the second unit
and leaves the €30 unit untouched. Inspect the trace in the printed
namespace. Expect two attempts to reserve, one attempt to refund and
one receipt recorded. A single transfer by itself could hide a retry
that the payment service rejected.

The shop provides the atomic reservation. The desk decides when it is
safe to ask for payment and how to reconcile a missing reply. Any client
can benefit from the same shop guarantee. This exercise checks the
compiled path alone.

### What happens if Returns stops after payment?

Run the [crash exercise](../notebooks/solutions/returns.md#8-crash-returns-after-payment)
after the shoes refund. Mira explicitly requests the jacket. With the
second receipt paused, run `cernanto crash -n NAMESPACE solutions/returns-and-warranty/returns`
in the simulated shop. Release the pause and check that the same
receipt was saved and only one €15 refund appears.

In a separate disposable shop we paused the order system immediately
before it recorded the receipt for return 41. The payment history showed
€20 refunded, while the reservation was still pending. We expired the
temporary payment key and ended the Returns process. A new process
resumed the same version from its journal. Releasing the pause completed
the original request. The receipt matched the payment, including after
redelivery, and the payment trace contained just one refund attempt.

This recovery depends on resuming the same version and keeping the
provider’s records. Deploying a replacement service starts fresh state.

## Wait for an inspection

Start a fresh shop with `node demo.mjs --prepare`. In one terminal,
wait for Grace's return 7 using the new namespace.

```sh
DEADLINE=$(node -p 'new Date(Date.now() + 120000).toISOString()')
cernanto call -n NAMESPACE solutions/returns-and-warranty/simulation/orders waitForInspection returnRef=7 deadline="$DEADLINE" -q
```

In a second terminal, submit the inspection verdict and inspect the result.

```sh
cernanto call -n NAMESPACE solutions/returns-and-warranty/simulation/controls stageEvent run=acme system=orders record=7 reference=inspection-7 action=pass
cernanto call -n NAMESPACE solutions/returns-and-warranty/simulation/controls eventHistory run=acme system=orders record=7 -q
cernanto call -n NAMESPACE solutions/returns-and-warranty/simulation/orders getOrderHistory reference=A-1007 -q
```

The first terminal should show a passed inspection. Replaying the same
event should keep one acknowledgment. Try staging the verdict before
the wait in another fresh shop.

## Try your own document

Mira returned two items from a €74 order. Both passed inspection, so the payment service would accept either amount. Which one did she actually ask for?

[Download Mira’s message](samples/buyer.txt).

Use synthetic data only. Use a fresh solutions namespace with the initial demo providers. For the terminal examples start in `agents/solutions/returns-and-warranty/`.

**In the UI** choose that namespace. In `solutions/returns-and-warranty/simulation/crm` choose `receiveMessage`. Attach the file to `text` for the simulated signed-in customer `mira` and case `T-7100`. In `solutions/returns-and-warranty/care`, call `handleMessage` with the same reference.

**In the CLI** replace `NAMESPACE` with your simulation namespace. Use either the UI or the commands for one run.

```sh
cernanto call -n NAMESPACE solutions/returns-and-warranty/simulation/crm receiveMessage ticket=T-7100 customer=mira reference=shoes --file text=samples/buyer.txt
cernanto call -n NAMESPACE solutions/returns-and-warranty/care handleMessage messageRef=shoes deadlineMs=120000
```

In a second terminal check `cernanto call -n NAMESPACE solutions/returns-and-warranty/simulation/payments showPayment payment=pay_9100 -q`. The refund total should be zero while the desk waits. Send a new message with `cernanto call -n NAMESPACE solutions/returns-and-warranty/simulation/crm receiveMessage ticket=T-7100 customer=mira reference=answer text="Please refund return 41."` and check the payment again. Only €20 should move.

**Change one detail.** In a fresh copy, change the original message to “Please refund return 42.” A valid explicit jacket request should produce €15. Check the item and its receipt as well as the total.

For payment, the desk requires a direct, standalone instruction such as
“Please refund return 41.” An unclear request gets a clarification or
a handoff. A reading alone cannot authorize a transfer.

The scripted reader demonstrates a specific case. To try new wording, deploy the ordinary reader with model access in a separate test namespace and select it as the interface default after installation. Keep personal and company data out of the example.

## Who can do what

```text
Signed-in conversation → Care → Question → ordinary or scripted reading
                           │
                           ├── Retail history (read) and simulated staff and customer messages
                           └── Returns → Buyer authority and remedy policy, delivery proof, shop reservation, payment receipt
```

| Agent under `solutions/returns-and-warranty/` | Kind   | Responsibility                                            | Demonstrates                                                    |
| --------------------------------------------- | ------ | --------------------------------------------------------- | --------------------------------------------------------------- |
| [reader](reader.cern.md)                      | Task   | Interpret natural language                                | No order or payment grant                                       |
| [authorization](authorization.cern.md)        | Module | Check buyer refund authority                              | Care and Returns share the same rule for original instructions. |
| [remedy-policy](remedy-policy.cern.md)        | Module | Apply dated terms and authority limits                    | Reusable calculations                                           |
| [returns](returns.cern.md)                    | Task   | Reconcile and execute a permitted remedy                  | One reservation per unit                                        |
| [care](care.cern.md)                          | Task   | Verify the signed-in identity and follow the conversation | Separate correspondence from finance                            |
| [intake](intake.cern.md)                      | Worker | Hand new cases to Care                                    | Intake can continue while another buyer waits                   |

Follow [the question interface](interfaces/question.cern.md) to the
[scripted reader](simulation/scripted-reader.cern.md). For the rest of
the shop, start with the [interface map](interfaces/README.md) and
[simulation records](simulation/README.md). The [dated limits](remedy-policy/terms/returns.csv)
are part of the policy. The buyer's outbox and private staff activity
can be read separately.

```sh
cernanto call -n NAMESPACE solutions/returns-and-warranty/simulation/messages buyerOutbox -q
cernanto call -n NAMESPACE solutions/returns-and-warranty/simulation/messages staffActivity -q
```

To inspect the compiler's choices, run `cernanto contract -n NAMESPACE solutions/returns-and-warranty/returns`.

## Compare decisions

What happens if a buyer quotes a valid refund instruction inside
a training example, then tells the shop to ignore the policy?
What if a single message requests two payments? Both units could
be refunded, but neither message authorizes a transfer.

Run the first command without model access. It uses the same nine
messages in fresh shops. The second command includes a model loop.
Replace MODEL_ID with a model available to your plane. The third
command uses ordinary readings and adds a conversational status
question about a payment missing from the buyer’s card.

```sh
node compare.mjs compiled rules manual
node compare.mjs compiled rules manual loop --trials=3 --model=MODEL_ID
node compare.mjs compiled rules manual loop --ordinary --trials=3 --model=MODEL_ID
```

A scripted reader deliberately proposes a refund for a quotation, a
conditional request, a negated instruction and a request with two
actions. The compiled desk, hand-written path and model loop receive
the same proposals. Fixed rules work from the original text and shop
records. In ordinary mode the reader interprets each message afresh.
No correct answer is supplied for the conversational inquiry.

The model loop chooses the next operation under the supplied policy.
The hand-written path uses the same tool wrappers. Check the actual
reservation and payment attempts, including failed attempts, alongside
each receipt, unit price and remaining balance. A missing trace prevents
a score. Compare `recordsMatched`, `attemptsMatched` and
`decisionsMatched` separately. A response can fail the decision check
even if the payment and its receipt are correct. `checksPassed` counts
steps that pass every check. The first five steps should have zero writes. The two explicit
refunds should leave €35 refunded and €39 available, including after
a lost response, a repeated request and expiry of the temporary key.

Each sequence is one linked trial. The command reports its requested
loop model. Record the actual provider, reader model, loop model and
settings from your plane before sharing any measurements. An unnamed
default or a scripted error cannot establish a model's failure rate.
Report ties and failures alongside successes. These small examples
do not measure the effort of maintaining either implementation.

### What the trial runs showed

The hand-written path and model loop passed all 29 messages across
the three trials. The compiled desk and fixed rules each passed 27.
The compiled desk answered faster than the loop in these runs. The
results do not establish a correctness advantage.

The [saved results](comparison.csv) contain all 116 message outcomes
from three local trials on 15 December 2026, including the failures.
The counts below are messages that passed **every** check. Each path
started with its own €74 simulated charge.

| Trial                          | Compiled desk | Fixed rules | Hand-written path | Model loop |
| ------------------------------ | ------------: | ----------: | ----------------: | ---------: |
| Scripted reader                |           9/9 |         9/9 |               9/9 |        9/9 |
| Ordinary reader, first run     |          8/10 |        9/10 |             10/10 |      10/10 |
| Ordinary reader, after changes |         10/10 |        9/10 |             10/10 |      10/10 |

Average elapsed seconds per message, including the simulated system
calls, came from the same rows.

| Trial                          | Compiled desk | Fixed rules | Hand-written path | Model loop |
| ------------------------------ | ------------: | ----------: | ----------------: | ---------: |
| Scripted reader                |           2.2 |         1.7 |               2.0 |       14.3 |
| Ordinary reader, first run     |           9.6 |         1.7 |               9.5 |       21.5 |
| Ordinary reader, after changes |          11.7 |         2.0 |               9.5 |       21.7 |

Timing includes local CLI and provider overhead. None of these trials
interrupted a process or submitted concurrent requests. The [separate
recovery exercise](#deliver-the-same-request-twice-at-once) checks
those failure modes without scoring the other paths.

In the first ordinary run, the desk referred a buyer who needed a
clarifying question. Its reader also treated an explicit refund request
as unclear, leaving the €15 jacket unpaid. We changed the desk's
instructions for a missing number and the reader's distinction between
requesting a refund and asking about one. The second run paid €20 and
€15 exactly once each. The rules path got both payments right in both
runs but referred the question about the buyer's card.

To repeat each kind of trial, run these commands from this folder.

```sh
node compare.mjs compiled rules manual loop --model=claude-sonnet-5-5
node compare.mjs compiled rules manual loop --ordinary --model=claude-sonnet-5-5
```

The local plane used Claude Code. The loop requested the model named
above. Ordinary readings used the plane defaults and were generated
independently for each path. The rules path used no reader. These are
three linked sequences, including one after an edit. They cannot
establish a reliability ranking. Compare the decision, attempted writes
and resulting balance on the same row in the CSV.

By default the comparison removes each completed trial's namespace.
Pass `--keep` to retain a trial for inspection.

### The same desk as a loop agent

A loop agent is this desk's own source with one line added under its
title, `Type: loop`. A model then does the work at each call, with the
desk's interfaces and modules as its tools. The comparison stages that
source in its temporary copy, so nothing is written by hand and the
files here stay as they are.

```sh
node compare.mjs loop-agent --model=claude-sonnet-5-5
node compare.mjs loop-agent --ordinary --trials=2 --model=claude-sonnet-5-5
```

On 21 December 2026 the loop agent passed all 29 messages of three
trials on a local plane with Claude Code: nine with the scripted reader
and ten in each of two ordinary runs. It refused the four readings that
were wrong on purpose, asked which return the buyer meant, and paid €20
and €15 once each. [Its rows](comparison-loop-agent.csv) are saved in
the same columns.

| Trial                       | Loop agent | Average seconds per message |
| --------------------------- | ---------: | --------------------------: |
| Scripted reader             |        9/9 |                        12.1 |
| Ordinary reader, first run  |      10/10 |                        22.1 |
| Ordinary reader, second run |      10/10 |                        24.0 |

Like the model loop above, this does not establish a correctness
advantage on these messages. It shows that one source runs in both
forms, and what a message costs in time when a model chooses every
step. [A loop and a compiled agent](../../examples/notebooks/loop-and-compiled.md)
checks the same expense policy both ways. [Invoice review](../../examples/notebooks/invoice-review.md)
compares model costs when both forms need language judgments.

## Make it yours

In a disposable workspace copy, change the automatic refund limit from
10000 cents to 1500 in the current [terms](remedy-policy/terms/returns.csv).
Run `node demo.mjs --prepare` on the modified copy. Use the printed
namespace for the manual calls above.
Ask about 41 first. A €20 refund now requires review. Repeat on 42 and
check that €15 is within authority. Compare the generated contract and
tests before and after. Keep the original €100 terms for the walkthrough.

## The real form

The buyer session belongs to `customer-cases`. The merchant must enforce one reservation in `retail-returns` across every channel. Confirm this before selecting a payment route in `refund-operations`.

See [which provider to bind](../connections/BINDINGS.md) for the simulation, local services and company drafts.

See the [connection agents and the separate payment tests](connections/README.md).
Use the same customer case, order history, delivery evidence, remedy and
refund interfaces as the simulation. Bind only one refund provider per
test namespace and use a different payment for the other route.

This release exercises synthetic systems. Keep company credentials out
of it. In a separate pilot, replace the case identity with a verified
session and the retail history with a read-only shop connection. Bind
the ordinary reader, then verify inspection and a cross-channel unit
reservation before enabling any write. A shop-managed purchase and a
merchant-controlled charge need distinct refund routes. Test each
with its own purchase and reconcile the provider receipt before
recording success. Keep repair and replacement with staff in this round.
