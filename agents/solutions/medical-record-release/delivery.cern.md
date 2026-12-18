# Private portal

Type: service

Implements: solutions/medical-record-release/release-portal

Uses:

- solutions/medical-record-release/grant-evidence
- file:delivery/data/

Keep the supplied synthetic requester sessions and recipient mailboxes.
Present a private proposal for the exact request revision, patient, visit,
document kinds and destination until a deadline. Wait for the designated
requester’s explicit decision. Only a matching, current portal session
can accept or decline. An earlier revision or expired decision cannot
approve a new proposal.

Stage an immutable private packet with its selected document identifiers
and bytes. Refuse a conflicting repeat. Show the recipient only the
packets with a matching grant receipt, including the identifiers and
original bytes. Expose pending proposals to the matching requester.
A proposal or a staged packet alone leaves the mailbox empty.

## Tests

Uses: solutions/medical-record-release/consents

Use LAW-1, portal-1 and BOX-1 with a distinct request and immutable
packet for each case. Cover accept, decline, wrong session, late or
changed proposals, withheld access and a valid grant.
For the grant use AUTH-001 at version 1, PT-001 and PT-001-1 for
the discharge summary. Stage a copy, check the mailbox, grant the
same packet for that request, then verify the exact bytes in BOX-1.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
