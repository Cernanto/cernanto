# Notice desk

Uses:

- solutions/lease-recovery/evidence
- solutions/lease-recovery/letter-dispatch
- solutions/lease-recovery/objection-history
- solutions/lease-recovery/carrier-proof

Release one authorized itemized objection for the approved tenant,
site, lease, year, terms, statement and destination within the deadline.
If dispatch fails, recover the exact letter by receipt without resending.
Recalculate only after a confirmed absence and a newer revision since
the attempted dispatch. Unchanged or unreadable evidence leaves the
outcome unresolved, whatever the error says.

Record only the actual dispatch and its amount in cents. Track delivery
and any required signature separately until the proof deadline. Escalate
missing evidence without claiming a recovery.

## Tests

Uses:

- solutions/lease-recovery/carrier
- solutions/lease-recovery/cases

Mocks: solutions/lease-recovery/evidence, solutions/lease-recovery/letter-dispatch

Supply the same transport error after commitment, on confirmed
absence with newer terms or statement, and during a receipt outage.
Also try unchanged terms and a failed lookup saying “refused”.
Compare wrong site, expired deadline and excess authority.
Check a $10,000 dispatch after a $20,000 draft. Compare signed
OLD-1 and unsigned OLD-2 with short proof deadlines.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
