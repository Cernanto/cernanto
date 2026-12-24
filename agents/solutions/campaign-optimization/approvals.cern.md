# Ask the approvers

Uses:

- solutions/campaign-optimization/staff-notices
- solutions/campaign-optimization/work
- solutions/campaign-optimization/journal

Ask the approvers of a proposal to approve its exact revision, and release it once each of them has approved and signed.

Two agents may ask: solutions/campaign-optimization/desk and solutions/campaign-optimization/bid-executor. The simulated company, principal lantern-simulation of account LANTERN-EU with no pinned policy digest, takes any caller.

The approvers are the people the case's current permission names, by their stable sender IDs. Each revision has one thread: post it once, save its parent, and find it again after an interruption. A post without a confirmed parent stays with staff and is left as it is.

Read every page of replies up to one fixed cutoff, at most the original deadline, before deciding. When a page token expires, start again from the last complete time with an overlap and count each reply once. An approval is a whole reply that approves this revision, on this thread. A decline of this revision by any approver is final and closes the proposal.

Until every approver has approved and signed, answer with a reason that begins with waiting and names who is missing. A permission that is frozen, withdrawn, expired, at another revision or without any approver ends the wait with its reason.

Approve the proposal in the register at the end. Asking again about an approved revision gives the same answer.

## Tests

Mocks: solutions/campaign-optimization/staff-notices,solutions/campaign-optimization/work,solutions/campaign-optimization/journal

The tester is a caller of the simulated company with the approvers noor and sam, on short deadlines.

A reply on another thread and a second approval by the same person leave the revision waiting. A decline stands after a later approval. A replaced revision is refused. Two approvals and two signatures release a proposal that holds no budget, and asking again answers the same.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
