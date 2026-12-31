# cernanto/git/provider/gitlab

Type: module

Implements: cernanto/git/provider
Uses: cernanto/auth, npm:simple-oauth2

Let a person sign a namespace in to GitLab through their browser
without handling a token. Support both `gitlab.com` and a company's
own GitLab host.

Use the URL's lowercase host, including any nondefault port, as the
provider. Each namespace has its own account `<namespace>@<host>`.
All namespaces on the host share one application under the account
`<host>`. Keep its fields `id` and `secret`, with the secret hidden.
Ask for the application during sign-in only if either field is missing.

Open the setup instructions with `Signing in through the browser takes an application of your own at GitLab, once for this plane.`
Start at `<the address's scheme and host>/-/user_settings/applications`.
Walk the person through adding an application for their own account,
a group or the server. Show the host account's exact sign-in address
as the redirect URI. Ask them to select `read_user`, `read_repository`
and `write_repository`, then copy the Application ID and Secret into
the two fields.

Sign in at the URL's own scheme and host. Use the namespace account's
callback and state at `/oauth/authorize`. Request `read_user` and
`read_repository` for every login. Add `write_repository` only when the
namespace commits. Request the same scopes when exchanging the code
directly at `/oauth/token`. Send the application credentials in the
request body. Ask `/api/v4/user` once for the `username` using the new
token. Allow 20 seconds per request. Leave the host application's
acceptance unchanged. Let errors from application setup reach the
caller. If sign-in itself fails, return `given` false and explain why.

Keep the namespace's `sign-in` record in its existing JSON format.
Save `accessToken`, optional `refreshToken`, `expiresAt` in epoch
milliseconds, `username`, `signedInAt` in ISO format and `taken`
(initially false). Use GitLab's numeric lifetime in seconds, even
zero, which means immediate expiry. Default to two hours if GitLab
omits the number. Treat a missing or malformed record as no login.

With `attended`, `login` opens the browser if there's no saved login,
if the repository refused it, or if `renew` is true and the repository
previously accepted it. The presence of `refused` counts even for a
login the repository never accepted. Return `given` true once the new
token is saved. Otherwise reuse the login and return `given` true.

Without `attended`, never prompt. Return `given` true for a saved
login unless the repository refused it. Otherwise return `given`
false with exactly `<host> asks for a login, and nobody is here to give one`.

`credentials` never prompts. It returns `none` without a saved login,
or `basic` with username `oauth2` and the token if it has more than
a minute left.

Renewal invalidates the previous token. For a token that has expired
or has a minute or less left, return `expired` unless `held` is true.
With `held`, the caller holds the repository record and can safely
replace the token. If the refresh token or application details are
missing, `credentials` returns `expired` without asking anyone.
If any part of renewal fails, keep the login and return `expired`.
This includes reading the application, refreshing at `/oauth/token`
and saving the replacement.
On success, save the new access token and expiry. Replace the refresh
token only if GitLab supplies another. Keep the rest of the record
and return the new credentials.

`taken` marks the saved login as accepted and returns false if none
exists. Without a login, `describe` reports `none`, `no login is kept`
and `taken` false. Otherwise return `sign-in` and the line
`signed in with GitLab as <the username>, <when>` with the ISO sign-in
time. Append `, not taken by <host> yet` until the first acceptance.

`forget` removes just the namespace's account under
`cernanto/git/provider/gitlab` in the namespace `cernanto`. Leave
the host's application in place. Return the logout result's
`forgotten` value, or false if there's no result.

Keep both tokens and the application secret in their accounts only.
Never log them or make a separate record of the exchange. Keep the
authorization URL and state out of debug logs. Only `credentials`
can return the access token.

## Tests

Mocks: cernanto/auth

The tests serve a GitLab of their own on a loopback port for their
duration, over http: it answers `/oauth/token`, for a code and for a
renewal, each time with another token, with what renews it and with
the seconds it lasts, which the test sets; and `/api/v4/user`. They
name it in every address as `http://127.0.0.1:<that
port>/acme/desk.git`. The mock keeps what is stored under each
account, answers the application's ask with the two fields that the
test laid ready, answers a sign-in with a code as if the browser had
come back, and records every ask it was handed. The tests prove, each
with a namespace's name of their own making: a first `login` with
`attended` asks for the application once, under the account named for
the host alone, and then signs in; in a namespace that commits the
sign-in asks for `write_repository`, and in one that does not it asks
for none; `credentials` then answers the user name `oauth2` with the
token that the test's GitLab gave; with a token that lasts no time,
`credentials` answers `expired` without `held`, and with `held` the
next token that the test's GitLab gave; a `login` with `attended` and
`refused`, for a login that was never taken, signs in again, and
`credentials` then answers the next token; a login that was taken
stands at a `login` with `attended` alone, and is signed in again with
`renew`; `describe` says `signed in with GitLab as` the name that the
test's GitLab answered; and `forget`
has the mock forget the namespace's account of
`cernanto/git/provider/gitlab`, and leaves the application's.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
