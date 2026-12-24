# Ticket Tailor occurrence

Implements: solutions/campaign-optimization/availability

Uses:

- cernanto/auth
- npm:axios@^1

Read the exact authorized box-office occurrence at
api.tickettailor.com/v1/events/{event_id} with the box office
API key as the HTTP Basic username and an empty password.
Verify identity. Read tickets_available as a nullable true or
false string, relevant ticket type statuses, sale windows,
total_holds and basket quantities. Keep missing, conflicting and
restricted data unknown or blocked. A false availability flag
is never independent proof of closure. Preserve a fresh local
observation identity and start time. Never follow redirects.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
