# Simulated publication

Type: service

Implements: solutions/campaign-optimization/brief-delivery

Uses:

- interfaces/chat
- solutions/campaign-optimization/creative-store

Consume the approved publication once before sending its fixed
text to the recorded private channel. Preserve uncertain replies
without reposting. Never accept a caller-supplied destination.

## Tests

Mocks: interfaces/chat, solutions/campaign-optimization/creative-store

Only REVIEW-1 is approved. Prove duplicate and lost responses.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
