# Counter

Type: service

Hand out queue numbers from one count this agent keeps for everyone
who calls it. Each call gets the next number: 100, then 101,
then 102, and so on. Never hand out the same number twice, even when
calls arrive together.

## Tests

On a fresh counter, the first three tickets are 100, 101 and 102.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
