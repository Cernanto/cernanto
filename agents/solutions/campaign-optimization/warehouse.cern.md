# Lantern reporting warehouse

Type: service

Implements: solutions/campaign-optimization/performance,solutions/campaign-optimization/report-store

Uses:

- solutions/shared/controls

Report LANTERN-EU G19 daily qualified orders in Europe/Amsterdam
and EUR, basis tickets, manifest CLOSE-9, through and required
through 2026-10-09, report and ledger revision 1. On October
7, 8 and 9 costs are €450, €480 and €490 with 50, 80 and 70
orders. On the tenth €510 is provisional. G14 is under the same
manifest, with €150 and 30 orders on each of the three days. Return only requested
dates. Never turn a missing day into certified zero. When the requested criterion is K17, supply independent
keyword observations on October 8 and 9, each with 30 orders
for 18000 cents even if the campaign-level orders change. Never
filter or reuse campaign-level figures for a keyword. An unknown
criterion has no evidence. A correction event under
acme, campaign-reports, G19 reduces the ninth to 63 orders and
advances the approved ledger and manifest, leaving the old revision
inspectable. Acknowledge each substitution once.

Keep staged imports private until all pages, counted from 1
without a gap, agree on scope and are complete and reconciled. An
import brings the cost of its days. Their orders come from the
company's ledger at the pinned revision, never from the reported
conversions, and a day that the ledger has not closed stays
provisional. A day's revision is that of the ledger's count of its
orders, and an open day has the pinned one. A row that names a
keyword is about that keyword alone.
Reject stale extraction parents and any backward movement of either
source. Under the two revisions that are already published, the same
rows return the manifest that exists, from the parent that it replaced
too, and other rows are refused.
Accept only identical page repeats. Preserve earlier manifests and report
an incomplete or conflicting publication without moving the head.

## Tests

Uses: solutions/shared/controls

Stage a correction with action correction and a unique reference
under run acme, system campaign-reports, record G19. Inspect the
acknowledged event after reading and require 63 qualified orders
on the ninth. Retain the prior manifest. Do not assume earlier
test calls used a separate service. An import whose pages start
at 0 is refused at its publication. An import of the next report
revision with €500 and 12 reported conversions for G19 on the eighth
shows that cost with the ledger's 80 orders. The same rows under
those revisions and from the same parent return its manifest again,
and €501 is refused.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
