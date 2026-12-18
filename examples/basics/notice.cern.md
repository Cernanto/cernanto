# Notice

Uses:

- examples/connections/ntfy

Given an incident's title and its severity, announce the incident
on the team's public board, the topic `cernanto-examples-incidents`,
when the severity is high, and answer whether it was announced.

## Tests

Mocks:

- examples/connections/ntfy

Prove a high severity is announced once, with the incident's title, and a low one never.
Every test announces the incident `Database down`. The mock of the
board keeps no memory and judges each post by what it brings: it
refuses a post to another topic and a post that does not carry that
title.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
