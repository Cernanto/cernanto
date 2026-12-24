# River Hall box office

Type: service

Implements: solutions/campaign-optimization/availability

Uses:

- solutions/shared/controls

Keep a simulated box office. T14 is sold out, T19 has seats.
Both sales windows are public, with no held seats or baskets.
For run acme, system box-office and that ticket ID apply each staged
hold, reopen, sold-out, close, hide or unknown event before the next observation
and acknowledge it once. Return a fresh observation ID and ISO time.
A sold-out event means available=false, publicSale=true,
inWindow=true and zero holds and baskets. In contrast close
ends the selling window and cannot prove a sellout.
A missing occurrence never supplies affirmative evidence.

## Tests

Uses: solutions/shared/controls

Keep initial availability checks separate from staged changes.
Stage changes under run acme, system box-office and record T19.
Verify sold-out and close separately. Reopen after the test.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
