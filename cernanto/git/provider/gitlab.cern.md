# cernanto/git/provider/gitlab

Type: module

Implements: cernanto/git/provider
Uses: cernanto/auth, npm:simple-oauth2

A login to GitLab by a sign-in through the browser, with an
application of the plane's own at that host: a person approves in
their browser, and nobody ever sees the token. The login of a
namespace at a host is this agent's account `<namespace>@<host>`,
signed in under the host as its provider. It serves `gitlab.com`, and
a company's own GitLab at its own host.

THE APPLICATION is asked for once for a host, as this agent's account
that is named for the host alone, `<host>`: its application id, and
its secret, hidden. Every namespace that signs in at that host uses
that one application. The ask opens `Signing in through the browser
takes an application of your own at GitLab, once for this plane.` Its
steps: on GitLab's page of applications, a person's, a group's or the
whole server's, add a new one; give it the plane's own address for a
sign-in as its redirect URI, the address written out in the step;
tick the scopes `read_user`, `read_repository` and `write_repository`;
copy its Application ID and its Secret, and paste the two. The page
its steps start at is `<the address's scheme and
host>/-/user_settings/applications`.

THE SIGN-IN is GitLab's own, at the address's own scheme and host:
its page at `/oauth/authorize` and the exchange of the code at
`/oauth/token`, for the scopes `read_user` and `read_repository`, and
`write_repository` as well where the namespace commits. WHO SIGNED IN
is asked of GitLab once with the new token, at `/api/v4/user`, and
kept with the token: the `username` there.

THE TOKEN RUNS OUT IN TWO HOURS AND IS RENEWED, and a renewal ends
the token before it. So `credentials` renews nothing by itself: where
the token that is kept has run out, or runs out within a minute, it
answers `expired`, unless `held` is true. With `held` it renews the
token at `/oauth/token`, keeps the new token with what renews it and
the moment it runs out, and answers with the new one. A renewal that
GitLab refuses forgets nothing and answers `expired`.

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

`credentials` answers `basic`, with the user name `oauth2` and the
token, and `none` where no login is kept. It asks a person nothing:
where a renewal needs the application and none is kept, it answers
`expired`. `taken` says that the
provider took the login. `describe` answers the way `sign-in` and the
line `signed in with GitLab as <the username>, <when>`, the moment as
an ISO date and time, followed by `, not taken by <host> yet` until
`taken` was said. `forget` forgets the namespace's account and leaves
the application, as this agent's own: the account of
`cernanto/git/provider/gitlab` in the namespace `cernanto`.

The token, what renews it and the application's secret are secrets:
never record one, never log one, and no answer but `credentials`
carries the token.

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
