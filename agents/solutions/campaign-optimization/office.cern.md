# Lantern operating register

Type: service

Implements: solutions/campaign-optimization/work,solutions/campaign-optimization/journal

Uses:

- solutions/shared/controls
- file:office/data/

Keep the simulated company register of Lantern Theatre: its admitted cases, its approved plans and every campaign change it considers.

### What the company admitted

The cases are in cases.json. Each other file holds the pool of the review it is named after. Any other case, review or pool is refused in words.

Every admission has the ID ADM- followed by the case ID, the principal lantern-simulation, plan P7 and no pinned policy digest. It starts at revision 1, runs in execute mode and ends ten minutes after the case was first opened. SHADOW-19-A, SHADOW-19-B and SHADOW-19-C run in shadow mode: they keep a shadow proposal, and their holds, postings and attempts are refused. A shadow proposal is refused for every other case.

The approvers are lior and dana.

Every review draws on the one allocation LANTERN, with a limit of €230 at version 1. It is read by the ID of a review alone. The recorded settings start at €80 for B14 and €120 for B19.

### What the simulation can stage

Under run acme, system campaign-office, apply each staged event of a case once before that case's next read or change, then acknowledge it.

- `due` makes the case the next due work. Without one, a wait for due work ends empty at its deadline.
- `sign` with detail {revision,signer} adds a signature when the revision is the current one.
- `replace` on REV-19 makes revision 2 current, with a signed target of €138 in place of €150, unless its change was already sent.
- `freeze` and `withdraw` end the case's permission and close what it has not sent.
- `import` on BO-18 with detail {noticeId,text} adds a new notice: a copy of BO-18 with noticeId as its case ID and review ID and with the given text. The ID is new and reads LAB- and 8 uppercase hex digits, the text is 1 to 600 characters of plain text, and a detail with any other field is refused. BO-18 and its history stay as they were. Apply the imports before looking up a LAB- case.

### Reviews and approvals

A stored review stands for each of its cases. A campaign it raises or lowers is `held` until the change is sent. For any other campaign the case's status and reason are the decision's action and reason. The holds end with the admission of the case that stored the review, and what was not sent then closes with the reason expired.

A campaign is cooling while another review or a bid case has a change of it open in the same reporting window, and while a change that was sent for it is not settled, a pause too. After a budget or bid change that was applied it stays cooling for the rest of that reporting window, for 24 hours and for the rest of the account's day.

An ordinary amount is approved with its review, and so is its hold. An exception and a bid wait for the approvers, and so does every change of a plan that asks for a manual review. BID-17 is the one bid case: its terms name the case's keyword and stay within the maximum of its pool's plan.

A proposal is posted once per revision to #media-review in workspace Lantern, until the admission ends. The message is one plain sentence with the case, the revision, the setting, its amount now and the proposed amount in euros, then a request to each approver to approve or decline that revision before the deadline. A reply counts once by its ID and only on the thread's own parent. An approver's decline closes the revision with the reason declined.

### Changes

An evaluation repeats the case's own account, campaign, mapping, review, plan, admission and current revision. Each of its observations is less than 60 seconds old.

A pause names the case's campaign and rests on its signed close, a decision recorded as verified, and an observation with the exact value available=false whose ID the manifest links to the close. An observation of any other availability refuses it.

A budget change names the case's own budget and the amount selected for it. A bid names the approved keyword and amount.

A permission to send lasts two seconds, or less when the evaluation, its calendar boundary, an observation's sixtieth second or the admission ends sooner. After it is spent, the attempt and what was sent stay as they are until a settlement.

## Tests

Uses: solutions/shared/controls

Import LAB-1A2B3C4D from BO-18: the copy has the new text and the original mapping, and BO-18 keeps its text. SHADOW-19-C is in shadow mode and keeps a shadow proposal. CLOSE-EVENING is signed only for G19 with its own close.

PAIR-19 and PAIR-14 share one review that raises G19 by €12 and G14 by €8. One commit holds both, each case reads its own hold, and a confirmed €132 leaves B19 recorded at €132 with G14's €8 still held. A plan that starts from the old €120 is then on hold with setting_changed. The review PACE-19 reads G19 as cooling, and its plan to raise it again, from €132, is on hold with cooling.

REV-19 at €150 holds €30. After it is replaced, a commit of €138 for revision 2 holds €18 and the first thread is closed.

BID-17 at 1260000 micros is approved after both signatures and a complete window of replies. Before that, other terms for the same revision close it with setting_changed.

A verified pause has the manifest CLOSE-14:obs-1 and one ticket observation with ID obs-1 and value available=false. The same pause is refused with available=true and with an unrelated observation ID.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
