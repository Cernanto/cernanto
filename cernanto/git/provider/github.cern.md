# cernanto/git/provider/github

Type: module

Implements: cernanto/git/provider
Uses: cernanto/auth, npm:@octokit/oauth-methods, npm:@octokit/request

Let a person sign a namespace in to GitHub through their browser
without handling a token. Support both `github.com` and a company's
own GitHub host. Never show or log a token or client secret.

Require a repository URL with a host. Use its lowercase host, including
any nondefault port, as the provider. Each namespace has its own
account `<namespace>@<host>`. All namespaces on that host share
the plane's OAuth app under the account `<host>`.
Keep the existing app fields `clientId` and `clientSecret`. Hide
the secret. Ask for the app only if the host has no saved fields.
If either field is missing from the saved or supplied app, raise the
error `the OAuth app of <host> lacks its Client ID or its client secret`.
Only an unattended login can return a refusal instead of raising an error.

Open the setup instructions with `Signing in through the browser takes an OAuth app of your own at GitHub, once for this plane.`
Start at `<the address's scheme and host>/settings/developers`.
Walk the person through registering a new OAuth app in their own or
their organization's settings. Show the host account's exact sign-in address
for the Authorization callback URL. Explain how to copy the Client ID,
generate a client secret and paste both into the fields.

Request the `repo` scope. Use `https://api.github.com` for `github.com`
and `<the address's scheme and host>/api/v3` elsewhere. Keep HTTP for
an HTTP address and use HTTPS otherwise. Give the granted packages
the API address for browser sign-in, code exchange and token checking.
Allow 20 seconds per request. Use the namespace account's callback
and state for sign-in. Exchange the code directly with GitHub through
the granted packages. Ask GitHub once, with the app and new token,
who signed in. Require a nonempty login name before saving the token.
Let errors reach the caller.

Keep the token only in the namespace account. Leave no separate
record of the exchange and leave the host app's acceptance unchanged.
Keep the existing `sign-in` record as JSON with `token`, `login`, `at`
(the ISO sign-in time) and `taken` (initially false). Treat a missing
or malformed record as no login.

With `attended`, `login` opens the browser if there's no saved login,
if the repository refused it, or if `renew` is true and the repository
previously accepted it. The presence of `refused` counts even for a
login the repository never accepted. Return `given` true once the new
token is saved. If no sign-in is needed, reuse the login and return
`given` true without prompting.

Without `attended`, never prompt. Return `given` true for a saved
login unless the repository refused it. Otherwise return `given`
false with exactly `<host> asks for a login, and nobody is here to give one`.

`credentials` returns `basic` with username `x-access-token` and the
token, or `none` without a login. It never returns `expired`. Use
`taken` to mark a saved login as accepted. Return false if none exists.

If there's no login, `describe` reports `none`, `no login is kept`
and `taken` false. For a saved login, return `sign-in` and the line
`signed in with GitHub as <the login's name>, <when>` with the ISO
time. Append `, not taken by <host>
yet` until `taken` was said. `forget` removes just the namespace's
account under `cernanto/git/provider/github` in the namespace `cernanto`.
Leave the host's app in place. Return the logout result's `forgotten`
value, or false if there's no result.

The token and the app's secret are secrets: never record one, never
log one, and no answer but `credentials` carries the token.

## Tests

Mocks: cernanto/auth

The tests serve a GitHub of their own on a loopback port for their
duration, over http. It answers the exchange of a code for a token,
`POST /login/oauth/access_token`, with `access_token`, `token_type`
`bearer` and `scope` `repo`, each time with another token; and who a
token is, `POST /api/v3/applications/<the client id>/token`, with
`user`, an object whose `login` is the name. They name it in every
address as `http://127.0.0.1:<that port>/acme/desk.git`. The mock keeps what
is stored under each account, answers the app's ask with the two
fields that the test laid ready, answers a sign-in with a code as if
the browser had come back, and records every ask it was handed. The
tests prove, each with a namespace's name of their own making: a
first `login` with `attended` asks for the app once, under the
account named for the host alone, with steps that name the plane's
address for a sign-in, and then signs in for the scope `repo`;
`credentials` then answers the user name `x-access-token` with the
token that the test's GitHub gave; `describe` says `signed in with
GitHub as` the name that the test's GitHub answered, and `not taken`
until `taken` was said; a `login` with `attended` and `refused`, for
a login that was never taken, signs in again, and `credentials` then
answers the next token; a login that was taken stands at a `login`
with `attended` alone, and is signed in again with `renew`; a second
namespace's `login` asks for no app; and `forget` has the mock forget
the namespace's account of `cernanto/git/provider/github`, and leaves
the app's.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
