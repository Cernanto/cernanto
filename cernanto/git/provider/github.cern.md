# cernanto/git/provider/github

Type: module

Implements: cernanto/git/provider
Uses: cernanto/auth, npm:@octokit/oauth-methods, npm:@octokit/request

A login to GitHub by a sign-in through the browser, with an OAuth app
of the plane's own at that host: a person approves in their browser,
and nobody ever sees the token. The login of a namespace at a host is
this agent's account `<namespace>@<host>`, signed in under the host
as its provider. It serves `github.com`, and a company's own GitHub
at its own host.

THE APP is asked for once for a host, as this agent's account that
is named for the host alone, `<host>`: its client id, and its client
secret, hidden. Every namespace that signs in at that host uses that
one app. The ask opens `Signing in through the browser takes an OAuth
app of your own at GitHub, once for this plane.` Its steps: on
GitHub's page of OAuth apps, in the organization's settings or in the
person's own, register a new one; give it the plane's own address for
a sign-in as its Authorization callback URL, the address written out
in the step; copy its Client ID, generate a client secret, and paste
the two. The page its steps start at is `<the address's scheme and
host>/settings/developers`.

THE SIGN-IN is for the scope `repo`. GitHub's API is at
`https://api.github.com` for `github.com`, and at `<the address's
scheme and host>/api/v3` for any other host: the granted packages are
told that address, and reach GitHub's sign-in page and its exchange of
a code from it. WHO SIGNED IN is asked of GitHub once, with the app
and the new token, and kept with the token: the login's name there.

`login` signs in only where a person is there. With `attended` it
signs the account in, and answers `given` true once the token is
kept, in three cases: none is kept; the repository refused the one
that is kept, which `refused` says, whether that login was ever taken
or not; and `renew` is true for a login that was taken. A login that
is kept and falls under none of the three stands as it is, and it
answers `given` true with nobody asked. Without `attended` it asks
nobody: where a login is kept that the repository has not refused it
answers `given` true, and otherwise `given` false with exactly `<host>
asks for a login, and nobody is here to give one`.

`credentials` answers `basic`, with the user name `x-access-token`
and the token, and `none` where no login is kept. GitHub's token has
no end of its own, so it never answers `expired`. `taken` says that
the provider took the login. `describe` answers the way `sign-in` and
the line `signed in with GitHub as <the login's name>, <when>`, the
moment as an ISO date and time, followed by `, not taken by <host>
yet` until `taken` was said. `forget` forgets the namespace's account
and leaves the app, as this agent's own: the account of
`cernanto/git/provider/github` in the namespace `cernanto`.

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
