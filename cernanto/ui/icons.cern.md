# cernanto/ui/icons

Type: job

Uses: cernanto/packages, cernanto/documents, npm:tldts, npm:email-providers, npm:yaml

Finds the picture that stands for a thing a source uses, an MCP
server, an OpenAPI document or an npm package, as its own site or its
publisher shows it.

`icon` takes `entry`, one entry as a source writes it
(`npm:stripe@^22`, `mcp:https://mcp.atlassian.com/v1/mcp`), and
`digest`, which may be absent: the digest of a package whose source
names the entry. It answers the picture as `{kind, data}`, its
content type and its bytes as base64 text, or null when the entry has
no picture. Nothing that goes wrong on the way is a failure of
`icon`: its answer is then null.

## What is asked

A picture is looked for for an entry that is an MCP server, an
OpenAPI document or an npm package, whether or not a package of the
plane names it: what a source uses, what a draft adds, and what a
search of the public lists found, each looked for the same way. Any
other entry answers null, and nothing is asked of anyone. `digest`
says where an OpenAPI document is read from, and nothing else.

## The hints of an entry

An entry gives hints, each an address, in an order. Its picture is
the picture of the first hint that shows one, and an entry whose
hints show none has no picture. No picture is drawn or chosen by
hand for anything: every one is what an address of the thing itself
shows.

- `mcp:` followed by an `https://` address: that address.
- `openapi:` and a document, named by an `https://` address or by a
  file's place: what the document says of itself, and after it the
  address, where the entry names one. THE DOCUMENT IS READ FROM THE
  PACKAGE THAT `digest` NAMES, never from its address. The package's
  manifest, its entry `cernanto.json`, names the document's own
  entry in the package as `file`: under `openapi`, by the entry's
  text after `openapi:`, or in the one of `implements` whose `id` is
  the entry itself. That entry is read as JSON where it is JSON and
  as YAML otherwise. The picture the document names for itself comes
  first: `info.x-logo.url` is asked as a picture, not as a page, and
  where it shows one it is the entry's. Then its hints, in this
  order: `info.contact.url`; `externalDocs.url`; the `url` of each
  of its `servers`, three at the most; and `info.termsOfService`.
  With no digest, a package the plane does not hold, a manifest that
  names no such document, or a document that does not read, the
  entry has its address alone.
- `npm:` and a package, its version left off: what
  `https://registry.npmjs.org/<name>/latest` tells of it, a scoped
  name asked with its `/` written `%2f`. Its hints, in this order:
  its `homepage`; its `repository` (the text itself, or its `url`);
  its author's own address, the `url` of its `author`; and the sites
  of its people's mail, `https://<domain>/` for the domain of each
  mail address of its `author`, its `maintainers` and its `bugs`,
  each domain once and three at the most. An `author` written as one
  text is `Name <mail> (address)`.
- `mcp:` and a command: the package the command runs. The command is
  read as the plane reads a local server's command, the environment
  written in front of it left out. After the program `npx` or
  `bunx`, and after `pnpm dlx` and `yarn dlx`, the first argument
  that is no switch is an npm package, its version left off, with
  the hints above. After `uvx`, `pipx run` and `uv tool run` it is a
  package of PyPI, its version and its extras left off:
  `https://pypi.org/pypi/<name>/json` tells under `info` its
  `home_page` and its `project_urls`, each name read in any case of
  its letters. Its hints, in this order: its homepage, `home_page`
  or, when that is empty, the address named `Homepage`; its
  repository, the address named `Repository`, `Source` or
  `Source Code`; and the sites of its people's mail, from
  `author_email` and `maintainer_email`. A command that names its
  package with `--from` runs that argument, and one that begins
  `git+https://` is the address after `git+`.

A repository's address that begins `git+`, `git://` or `ssh://git@`
is read as the `https://` address of the same host and path, and one
written `github:<owner>/<name>` as `https://github.com/<owner>/<name>`.

AN ADDRESS THAT IS AN ENDPOINT OR A FILE IS NO PAGE: the address an
`mcp:` entry names, the address an `openapi:` entry names, and each
`url` of a document's `servers`. Of such an address its site alone is
asked.

THE DEVELOPER'S OWN ADDRESSES, an author's own address and the site
of a mail, are hints only as the root of a site, an address with no
path: with a path it is a page on somebody else's site, a profile
among other people's, and no hint. A mail
gives no hint where it is at a public mail service, which the list
of mail services tells, the whole list, by the mail's host or by its
domain. And of a developer's own address a picture of the kind
`image/jpeg` is passed over, the next one tried in its place: a
photograph is a JPEG, and a person's face is never taken for a
package's. So a developer's own address is asked of its own site
alone: the copy of a photograph that Google keeps is a PNG, and the
photograph would pass.

## The picture of an address

- An address on GitHub, at `github.com`, `www.github.com` or
  `raw.githubusercontent.com`, is asked by whoever owns the first
  part of its path. WHETHER THE OWNER IS AN ORGANIZATION is told by
  GitHub's own page of an organization's repositories, with no ask
  of its API: `https://github.com/orgs/<owner>/repositories`, asked
  with the method HEAD, answers 200 for an organization and 404 for
  anyone else. An organization's picture is
  `https://github.com/<owner>.png?size=96`. A PERSON'S FACE IS NEVER
  TAKEN FOR A PACKAGE'S: an owner that is no organization gives one
  more hint in the place of a picture, tried before the entry's next
  hint: the repository's own website, where the address names a
  repository. DEPS.DEV TELLS IT, with no key and no allowance to
  spend: `https://api.deps.dev/v3/projects/<key>` answers a
  project's `homepage`, `<key>` being `github.com/<owner>/<name>`
  written as one segment of the path, each `/` of it as `%2F`
  (`github.com%2Fbrianc%2Fnode-postgres`), the name without a `.git`
  at its end, and it answers 404 for a repository it does not know.
  The website is read as `https://` and the text where it states no
  scheme, and it is no hint where it is empty or an address on
  GitHub itself. THE OWNER'S KIND, THE OWNER'S PICTURE AND THE
  REPOSITORY'S WEBSITE ARE ASKED AT THE SAME MOMENT, none waiting for
  another, and the picture is taken only where the owner turns out
  to be an organization. IN ONE SEARCH EACH IS ASKED ONCE: a later
  hint that names the same owner, or the same repository, is
  answered by what the first was told.
- An address at `gitlab.com`, `bitbucket.org`, `npmjs.com`,
  `www.npmjs.com` or `pypi.org` is a page of somebody else's site and
  has no picture.
- Any other address: the icon Google keeps for its site, and where
  Google keeps none, the site itself. GOOGLE KEEPS AN ICON BY HOST:
  `https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://<host>&size=64`
  answers 200 and the icon of a host it knows, and 404 for a host it
  does not, with a picture of its own that is nobody's. A PNG it
  answers that is under 32 points wide is no picture either, and the
  host counts as one Google keeps none for: a PNG says its width as
  the number its bytes 16 to 19 hold, the highest first. Google is
  asked for the address's host and then, once, for the site's own
  domain above the host, which the public list of suffixes tells with
  its private names counted: `mcp.atlassian.com` has `atlassian.com`
  above it, and `someone.github.io` has none. The domain above is
  never asked, of Google or of itself, where it is GitHub's or one of
  the sites of the line before: their icon is their own and nobody
  else's. WHERE GOOGLE KEEPS NONE, THE SITE ITSELF IS READ, and it
  alone for a developer's own address. A PAGE NAMES ITS ICONS in
  `link` elements whose `rel` holds `icon`, `shortcut icon`,
  `apple-touch-icon` or `apple-touch-icon-precomposed`. Each one's
  `href` is read against
  the page's own address after its redirections; an element whose
  `media` holds the word `dark`, and one whose `href` begins `data:`,
  is left out. They are tried in this order: first the ones whose
  width is 32 or more, then by how near the width is to 96, the
  width being the first number of `sizes`, 180 for an
  `apple-touch-icon` that states none and 0 for any other that
  states none. Four are tried at the most for a page. THE PAGES ARE
  ASKED IN THIS ORDER, until one shows a picture. First the page at
  the address itself, where the address is a page and has a path: a
  home that is a folder of a larger site names its own icon there,
  as `https://eemeli.org/yaml/` does. Then the page at
  `https://<host>/`, and after its icons
  `https://<host>/favicon.ico`. Then, once, the same two for the
  site's own domain above the host.
- A SITE THAT REFUSED A PROGRAM. Where a host showed no picture and
  a request to the host itself did not complete, or was answered
  403, 429 or 500 and above, the host is asked once of the list of
  icons that DuckDuckGo keeps by host:
  `https://icons.duckduckgo.com/ip3/<host>.ico` answers the icon it
  holds for the host, and 404 where it holds none. It is asked for
  the address's own host and for the domain above it alike, each
  where that one refused.

An address is asked over https alone, and only where its host has a
domain by that list, so a name of the machine's own and an address
written in digits are never asked, and Google is asked for no such
host either. Every request waits eight seconds
at the most, follows redirections, and says `accept: text/html,image/*,*/*;q=0.5`
with a `user-agent` of `Mozilla/5.0 (compatible; cernanto)`. A page
is read up to two megabytes, and a picture up to 128 kilobytes: a
larger one is no picture. What was fetched is a picture only when
its first bytes say so, whatever its header says: PNG, JPEG, GIF,
WebP (`RIFF`, then `WEBP` from the ninth byte), ICO (the bytes 0, 0,
1, 0), or a text that begins, after any white space, with `<svg`, or
with `<?xml` and holds `<svg` in its first 600 characters. Its
`kind` is then `image/png`, `image/jpeg`, `image/gif`, `image/webp`,
`image/x-icon` or `image/svg+xml`. The whole search of one entry is
given forty-five seconds: where that passes with no picture found,
the entry has none, of the moment.

## What is kept

What an entry came to is kept as one document under `ui/icons/` and
the entry's subject: `npm:<name>` for an npm package and for a
command that runs one, `pypi:<name>` for a package of PyPI,
`openapi:<digest>:<entry>` for an OpenAPI document that was read
from a package, `github:<owner>` for any other address on GitHub,
and `site:<host>` for any other address. The document's text is
JSON: `{kind, data, at, method}` for a picture, and
`{none: true, passing, at, method}` where there is none, `at` the
moment it was written and `method` the number 6, which names this
way of finding a picture: a document that names another number, or
none, was written by an earlier way and is looked for again.

An entry whose document is young enough is answered from it, and
nothing is asked of anyone: a picture for thirty days, a `none` for
one day, and a `none` whose `passing` is true for one hour. `passing`
is true where a request on the way did not complete, or was answered
403, 429 or 500 and above, and where the search ran out of its time:
such a `none` may be a matter of the moment. An older document, and a
text that does not read, is looked for again and written anew. A
write that another call's write overtook is left as the other wrote
it.

## Tests

Uses: cernanto/controller

The tests ask the outside world, so they are few, and each holds to
what does not change with a site's redesign. The one package they
ask with is the package of the plane's API (`cernanto/api`), whose
digest the plane's agents tell: it serves `openapi:./api/openapi.yaml`.

- `npm:typescript` answers a picture: its `kind` is one of the six,
  and its `data` decodes to bytes whose first bytes are a picture of
  that kind. Its homepage is a site of its own.
- `npm:ws` answers a picture of the kind `image/png`: its repository
  is an organization's on GitHub.
- `npm:pg` answers a picture of one of the six kinds: its repository
  is one person's, and the repository's own website shows one.
- `npm:fs-extra` answers null or a picture of one of the six kinds,
  and never fails: its repository is a person's and names no website
  of its own, so its picture is whatever its people's own addresses
  show on the day.
- `mcp:https://mcp.atlassian.com/v1/mcp` answers a picture of one of
  the six kinds: its address is an endpoint, and the icon is its
  site's.
- `npm:email-providers` answers null or a picture, and never one of
  the kind `image/jpeg`: its hints end at its developer's own site,
  which names a photograph.
- `openapi:./api/openapi.yaml` with the API's package
  answers null: the document names no site of its own, its one
  server being an address in digits. So does the same entry with no
  digest, and with a digest the plane does not hold.
- An entry that is none of the three kinds, a file's or an agent's
  id, answers null.
- An entry asked a second time answers what it answered first.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
