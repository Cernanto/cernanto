# Tenant lease records and dispatch

Type: service

Uses:

- file:leases/data/
- file:fixtures/statements.json
- solutions/shared/controls

Implements: solutions/lease-recovery/evidence, solutions/lease-recovery/lease-events, solutions/lease-recovery/letter-dispatch

Keep the approved lease terms, original statement revisions and
work orders. Supply the approved lease evidence including the
work-order lookup. Read the job's actual amount in cents, currency,
completion, asset and serials directly from its record, independently
of the statement or its reading. Set
deadlines relative to opening. Show applied amendments and wait for
statement arrivals. Apply staged amendments or corrected statements once
in run acme, system leases and the lease reference. Preserve older years.

Offer a separate conditional dispatch of one itemized letter per
tenant, lease, site and year. Check the latest lease and statement versions,
authority, recipient, permitted method and deadline together when taking
the exact letter. A changed version refuses the whole dispatch. Honor a
pause named send- followed by the lease before those checks. A lost-reply
event commits once and fails with a plain connection error. Find the original letter and
its unique reference even after that failure.

Offer a directly callable statement upload for the demo visitor,
taking a new statement reference and the file's exact plain text
on the simulated channel for L-01, S-01 and 2025. This operation
must work without staging an event or waiting for an arrival.
Require the corresponding property, lease, year and currency in
the header. Use the approved tenant and landlord independently of
the upload. Return the reference and make the statement available
for ordinary review, with no dispatch. Refuse blank text, a different
property and a changed repeat. Never overwrite a seeded statement.

## Tests

Uses: solutions/shared/controls

For ST-03 pause a 2000000-cent proposal, then raise the cap of L-02
to 11000000 cents. Require stale refusal and only the revised 1000000
letter. Check a lost reply and repeat lookup separately. Check the unchanged
serials on WO-73, the new installation on WO-74, the incomplete WO-75
and a missing work order. Verify that WO-73 holds 1200000 USD cents
and WO-77 holds only 760000 USD cents. Require the exact status
“completed” for WO-73 and “in progress” for WO-75.

Use the direct upload operation with a “Property S-01 / Lease L-01 / 2025 / USD” statement with
a $9,000 roof repair. Verify the literal submitted text, revision
one, no letter, and that a changed submission needs another reference.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
