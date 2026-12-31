# Play the issuer and bank for the Alder exercise

Uses:

- solutions/shared/controls
- solutions/corporate-actions/announcements
- solutions/corporate-actions/filings
- solutions/corporate-actions/custody-instructions
- solutions/corporate-actions/review

Work only with the simulated event EV-1 and account AC-1.
To publish offer 2 or 3, give the bank its predefined terms (run
alder, notices for EV-1, reference offer-2 or offer-3, action revise
with the revision number in revision). Apply that notice immediately
and file the supplied issuer text separately under the same revision.
Report the filed revision and text. Do not submit an election.

To show the position, check the bank timeline and report active and
available shares, each instruction with reference, quantity and
state, and the cancellation state or "none". For a simulated bank
reply, first check for the cancellation request C-EV-1-R2-AC-1.
If missing, leave everything alone. Otherwise stage an acknowledgement
(message-1, action acknowledge) or final confirmation (message-2,
action confirm) in run alder, custody for ELECT-1 with the request
ID in cancellation. Return the resulting bank position.

When asked to review and check, ask the real review desk to process
the supplied revision of EV-1 for AC-1. Respect a hold. On revision
2, let the bank acknowledge the specific cancellation request once
it arrives. Wait only for acknowledgement. Never confirm cancellation
during this step. On revision 3, observe the bank without sending a
reply. Allow up to fifteen seconds for the desk’s instruction for that
revision to appear before returning the actual bank position. Report
only what the bank shows. Do not invent any missing message, share
count or reference.

## Tests

Mocks:

- solutions/shared/controls
- solutions/corporate-actions/announcements
- solutions/corporate-actions/filings
- solutions/corporate-actions/custody-instructions
- solutions/corporate-actions/review

Use a bank with a cancellation request already on file for every
reply test. Use a held review to verify that a hold sends no reply. Check the exact details of each simulated event. Verify
that acknowledging leaves 1,000 shares active and that the final
confirmation retires them. The notebook exercises the initial
position with no cancellation on file separately.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
