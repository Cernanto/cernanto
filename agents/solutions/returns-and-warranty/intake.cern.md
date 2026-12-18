# Care intake

Type: worker

Uses:

- solutions/returns-and-warranty/interfaces/case-arrivals
- solutions/returns-and-warranty/care

Follow new signed-in requests from the first eligible arrival.
Preserve each original message reference across redeliveries.
For each new request start its own case with a deadline five minutes
ahead. Wait only for acceptance, without waiting for the case’s answer.
Continue after the last accepted position. A clarification belongs to
the conversation already waiting for it.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
