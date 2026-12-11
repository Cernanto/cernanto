# cernanto/git/provider/token

Type: module

Implements: cernanto/git/provider
Uses: cernanto/auth

A login to a git server by a user name with a token or a password,
over http or https, which is the way every git server takes. The
login of a namespace at a host is this agent's account
`<namespace>@<host>`, asked for under the host as its provider.

WHAT IS ASKED, AND THE USER NAME THAT GIT IS HANDED, by the host:

- `github.com`: a token alone, handed to git under the user name
  `x-access-token`. It is a fine-grained personal access token for the
  one repository, with its contents to read, and to read and write
  where the namespace commits. Where the repository's owner is an
  organization, the token names that organization as its resource
  owner, and its owners may have to approve it.
- `gitlab.com`: a user name and a token, each handed to git as typed.
  It is a personal, a project or a group access token with the scope
  `read_repository`, and `write_repository` as well where the
  namespace commits; or a deploy token, with the user name that GitLab
  gave it.
- `bitbucket.org`: a token alone, with the scope
  `read:repository:bitbucket`, and `write:repository:bitbucket` as
  well where the namespace commits. Git is handed it under
  `x-bitbucket-api-token-auth`, the user name of an API token of an
  account. Where the repository refuses a token that was never taken
  under that name, `login` asks nobody and the token is handed once
  under `x-token-auth`, the user name of an access token of a
  repository, a project or a workspace. The name that the repository
  takes is kept.
- Any other host: a user name, and a token or a password, as that
  server's own people give them, each handed to git as typed. The
  page its steps start at is the address's own scheme and host.

THE ASK opens with what is asked for and for which repository, the
repository named by its path in the address without a closing `.git`:
`Log in to GitHub with a token, for the repository acme/desk.` Its
steps name the page they start at and never say where that page's
link stands, since two screens show them. An ask that follows a
refusal carries the repository's own words.

`login` asks only where a person is there. With `attended` it asks
for the account where none is kept, where `renew` is true for a login
that was taken, and where `refused` is given for a login whose user
names were all tried, and answers `given` true once the person
answered. Without `attended` it asks nobody: where a login is kept
that the repository has not refused it answers `given` true, and
otherwise `given` false with exactly `<host> asks for a login, and
nobody is here to give one`.

`credentials` answers `basic`, with the user name above and the
token or the password as it was given, and `none` where no login is
kept. `taken` says that the provider took the login. `describe`
answers the way `token` and the line `a token, given by <who>,
<when>`, the giver left out where none is known, the moment as an ISO
date and time, followed by `, not taken by <host> yet` until `taken`
was said. `forget` forgets the account, as this agent's own: the
account of `cernanto/git/provider/token` in the namespace `cernanto`.

The token and the password are secrets: never record one, never log
one, and no answer but `credentials` carries one.

## Tests

Mocks: cernanto/auth

The mock keeps what is stored under each account, answers an ask
with the fields that the test laid ready for it, and records every ask
it was handed. The tests prove, each with a namespace's name of their
own making: for `github.com` one hidden field is asked, the ask opens
with the repository's path, and `credentials` then answers the user
name `x-access-token` with the token that was laid ready; for
`gitlab.com` a user name and a token are asked and handed as typed;
for `bitbucket.org` the first answer is under
`x-bitbucket-api-token-auth`, a `login` with `refused` then asks
nobody and the next answer is under `x-token-auth`, and a second
refusal asks again with the repository's words; for a host that is
none of the three a user name and a secret are asked; a login that
was taken is asked for again only with `renew` or `refused`; and
`describe` says `not taken` before `taken` and no longer after it;
and `forget` of a login that is kept has the mock forget that account
of `cernanto/git/provider/token`, and answers true.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
