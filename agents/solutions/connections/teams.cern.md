# Microsoft Teams conversations

Implements: interfaces/chat

Uses: solutions/connections/microsoft-graph, npm:@microsoft/microsoft-graph-client@^3, cernanto/webhook

Follow conversations and share messages and files within the
delegated Teams test user’s permissions.
Address a channel by its team and channel ids or a chat by its id.
Join history and replies with authenticated, renewed Graph change
notifications. Deduplicate by conversation and message.

Share files from the conversation's authorized Microsoft 365 storage
as references in the same post. Preserve names, order and bytes.
Refuse a share that broadens access. Never use anonymous links or
expose download URLs. Resolve mentions by the user's directory id.

## Tests

Uses: cernanto/config

Use the private test channel identified by the team and channel test
settings and the signed-in user's own mention. Keep file shares in
that channel's test folder.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
