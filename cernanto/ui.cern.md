# cernanto/ui

Implements: openapi:./ui/openapi.yaml

Uses: file:ui/bundle/

The plane's web UI, answered to a browser file by file: the page's
document, a script by its name and a stylesheet by its name, each as
it lies. The files are the UI whole, a web page made to run in a
browser.

## The files

The document is the file `index.html` of the bundle. The scripts are
the files of its folder `js` and the stylesheets the files of its
folder `css`, each a file of its folder itself. Each file is answered
as its bytes, read at the request.

`uiDocument` answers the same document for every `ns`, `all` and
`live` query. Only the browser uses these values. The `live` value
identifies a page in a tab and grants no access. The agent judges the request's
`sec-fetch-dest` before it reads anything: `iframe`, `frame`, `embed`
and `object` are refused 403, kind terminal, `the UI is not answered
into a frame`. A bundle with no `index.html` is refused 404, kind
terminal, `this release carries no UI`.

`uiScript` answers the script of the name the request's path gives,
and `uiStylesheet` the stylesheet of that name. A name is answered
when its folder's own listing holds it, the listing read at the
request; every other name is refused 404, kind terminal, `no script
"<file>"` and `no stylesheet "<file>"`.

## Tests

`uiDocument` answers bytes whose text begins with `<!doctype html>`,
in any case of its letters. With `live` alone or together with `ns`
or `all`, it answers the same bytes. It refuses a `sec-fetch-dest` of `iframe`
403 in its words. The document names the files it loads: the name
after `/ui/js/` in the address of a script it loads is answered by
`uiScript` with one byte or more, and the name after `/ui/css/` in the
address of its stylesheet the same by `uiStylesheet`. `uiScript` and
`uiStylesheet` refuse `none.js` and `../index.html` 404, each in its
words.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
