# IT desk

Uses:

- examples/workflows/incident-records
- examples/workflows/incident-investigation

Triage an attachment failure by ticket ID. If the upload exceeds the
published limit, answer that it is over the limit without investigating.
Otherwise ask for an investigation and return its findings for engineer
review, even when the cause is unknown. Make no change and send no reply
to the requester. An unknown ticket fails with status 404.

## Tests

Mocks:

- examples/workflows/incident-investigation

IT-41 needs no investigation. IT-42 goes to review with the finding and
its evidence. IT-44 goes to review with an unknown cause.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
