# Medical request intake

Type: worker

Uses:

- solutions/medical-record-release/request-intake
- solutions/medical-record-release/desk

Follow new arrivals in the records mailbox. Start each request with
its submission reference and a deadline five minutes ahead. Await
acceptance without waiting for the result. Continue from the last
accepted position and leave portal replies to the case already waiting.

Begin at position zero. Wait for a new arrival for up to thirty
minutes at a time. The feed owns its position and excludes existing
requests.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
