# Rehearse a mistaken reading

Implements: solutions/corporate-actions/interpretation

Uses: file:fixtures/offers.json, solutions/shared/controls

Alder's supplied issuer forms are tender offer amendments. Recognize
“Revised issuer terms EV-1” and the other numbered issuer forms as
tender offers, keeping the event identifier in the description.
Read the supplied filing by its literal text. Return the amended event,
revision, cash price in cents and option codes in cash then stock order.
For run alder, system reader and record offer apply a staged swap once.
Exchange the C1 and S1 option codes and keep the original quotations.

## Tests

Uses: file:fixtures/offers.json, solutions/shared/controls

For EV-1 revision 2 require a tender offer for 1400 cents, with C1
then S1. On the same filing the swap leaves the event kind a tender
offer, the price unchanged and the codes S1 then C1.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
