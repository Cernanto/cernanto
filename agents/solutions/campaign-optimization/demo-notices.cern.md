# Simulated staff decisions

Type: service

Implements: solutions/campaign-optimization/staff-notices

Uses:

- interfaces/chat
- solutions/campaign-optimization/journal

Post the claimed message to the simulated chat once for this
delivery, keeping the returned parent and the exact approved revision.
Lantern is the required workspace, never a staff member. Reject
another workspace. Use the simulated staff account care for both
posting and reading. Retain Lantern as the workspace on the thread.
Reload the canonical thread from the journal before every page.
Read overlapping windows using the saved message position. Only
include replies on the exact parent. Never infer approval.

## Tests

Mocks: interfaces/chat, solutions/campaign-optimization/journal

The approved workspace is Lantern. Require the care account on
every outbound chat operation.
Exercise a missing thread, an expired claim and a correct page.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
