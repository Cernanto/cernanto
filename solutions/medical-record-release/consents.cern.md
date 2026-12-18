# Hospital authorizations

Type: service

Uses:

- solutions/shared/controls
- file:consents/data/

Implements: solutions/medical-record-release/grant-evidence, solutions/medical-record-release/release-authority

Keep the supplied permissions and their versions. Count expiry days
from opening. Show each signed scope and any withdrawal. Honor staged
withdrawal or expiry for run elm, system consents and the authorization
reference, once per event.

Grant access to one immutable packet for a request only while the
authorization still covers the patient, requester, recipient, visit and
every kind. Check the expected version and current permission together
at the grant. Honor a pause named release- followed by the request
reference immediately before checking. On lost-reply commit once but
report an unknown outcome. Return the receipt by request with the exact
packet reference, scope, destination and time. Reuse an identical grant
and refuse a different packet under that request.

## Tests

Uses: solutions/shared/controls

Use separate authorizations for expiry, withdrawal before release,
a mismatched destination, duplicate and conflicting packets, and recovery
after a lost reply. Pause a grant for a staged packet just before
release. While paused withdraw that permission and check the new
version. The recipient must have no grant receipt after resumption.
Use run elm with a new event reference and a short deadline.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
