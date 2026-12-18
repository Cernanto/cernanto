# cernanto/remote-file

Type: job

Uses: cernanto/compile/package, cernanto/packages, npm:undici@7, npm:ipaddr.js@2

Fetch a public file for an explicit import, call or preview. `remoteFile` takes the string `url` and returns its bytes. Each
request is independent and sends no cookies, authorization or plane
credentials. This operation stores nothing.

Only fetch a public unicast address. Check the actual address used by
the connection after name resolution, including direct IP literals,
without a second name lookup. Reject local, private, reserved, mapped
and translation addresses. Check every redirect in the same way.
Refuse credentials, other protocols, a downgrade to HTTP, more than
five redirects and unsuccessful responses. Limit the whole download
to 30 seconds and 64 MiB, including responses of unknown length.
Explain refusals without including the URL's query or credentials.

## Import one file

`importFile` takes `url` and `target`, either `notebook` or `agent`.
Use the download safeguards above. Translate public github.com file
links with /blob/ or /raw/ to raw.githubusercontent.com. Use the
decoded final filename of the requested path, excluding the query
and fragment. Reject empty names, separators and control characters.

A notebook takes .md or .markdown except for agent sources. An agent
takes a .cern.md source or a .cern package. Check the suffix before
fetching. Require HTTPS from the start for compiled packages. Reject
HTML responses, empty or invalid UTF-8 text and binary data in Markdown.

Return `file` and `kind`. For a `notebook` or `source` return the
Markdown as `text`. Never follow Markdown links, load neighboring
files, save drafts, compile or run anything.

For a `package`, verify the downloaded bytes with the compiler's
package reader before storing them in the plane's package store.
Return the exact stored `digest` (SHA-256 of the archive) and its
`manifest`, the JSON object in cernanto.json. Keep no temporary
files. Installation is a separate operator decision about that digest.

## Tests

Refuse a local address, IPv6 loopback, a non-web URL and a URL with
credentials without requiring public network access. Also refuse HTTP
packages and paths that do not match the import target before fetching.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
