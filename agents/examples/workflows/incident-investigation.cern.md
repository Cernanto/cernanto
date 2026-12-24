# Incident investigation

Type: loop
Uses: examples/workflows/incident-records

Given an IT ticket ID, investigate the reported failure for the engineer
on duty. Follow the evidence, compare affected and unaffected cases
and test competing explanations. Check whether a recorded change
explains the timing before reporting a cause.

Return the likely cause or null if the records cannot establish one,
the IDs of the records supporting the conclusion, including an
inconclusive one, what remains unknown and the next check for an engineer.

A ticket that does not exist fails with status 404.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
