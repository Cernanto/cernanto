# Issuer filings

Type: service

Implements: solutions/corporate-actions/issuer-filings

Uses:

- file:fixtures/offers.json
- solutions/shared/controls

Return the original synthetic issuer text for an event and revision.
Start at revision one. Publish later filings once in run alder and
system filings when a staged event names the revision. Wait for the
next published filing after a position through the given deadline.
Keep one quiet wait open for the whole filings system using record *.
Never poll the histories. A direct filing wakes the same feed
immediately by reference, with no second publication. Keep each
staged filing on its original event record.

Let a visitor file an issuer amendment as original text for an event
and revision after revision one. Require the matching event and
revision in the heading. Publish it immediately in run alder without
changing any custodian record. Return the exact uploaded text on
subsequent reads instead of the sample for that revision. Accept an
identical replay and refuse blank, conflicting or already published
replacements. Other event revisions keep their original behavior.

Discover all recorded events and revisions from the supplied filings, including amendments submitted later.

## Tests

Uses: solutions/shared/controls

For EV-1 revision 2 file a price different from the example. Verify
the new text is returned exactly, even on a repeat, and a second
different filing for the same revision is refused. With a long wait
already open, publish an amendment on a different event. Confirm
that it arrives once and preserves the original record.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
