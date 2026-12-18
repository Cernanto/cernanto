# Microsoft work account

Type: module

Uses: cernanto/auth, npm:@azure/msal-node@^7

Sign in a named or default work account through the browser for the
delegated Microsoft Graph permissions requested by the caller. Use the
test tenant and public client id registered for that sign-in. Renew
the grant for the same tenant and identity, asking again for missing
consent. Supply a short-lived secret access token and account identity.
Keep the token cache private to the login. Refuse other audiences.

## Tests

Request only the signed-in user's profile. Reuse the same identity
on the second request without another consent prompt.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
