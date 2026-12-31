# Browser demo icons

These images came from the local platform's [icon service](../../cernanto/ui/icons.cern.md) on 29 December 2026. [The index](index.json) lists the npm packages, MCP servers and OpenAPI providers each image represents. The GitHub MCP and OpenAPI entries share the GitHub icon. The images belong to their respective publishers.

The website build packages each image once with the demo. It makes no external requests for icons. The installed UI continues to use the live icon service.

## Add or refresh an icon

1. Check the dependency in the example, platform agent or [search catalog](../src/demo/catalog.ts). Use the npm name without a version, the exact MCP endpoint or the OpenAPI provider URL.
2. Ask a local platform for the icon. For example, run `curl -fsSG http://127.0.0.1:7434/api/cernanto/api/v1/icon --data-urlencode 'entry=npm:stripe'`. The response contains the image type in `kind` and the base64 bytes in `data`.
3. Check the artwork and redistribution terms. Save a PNG, JPEG or ICO file of at most 128 KiB here and add its entries to the index. Reuse an existing file for identical images.
4. Rebuild the website. Check the result in dependency search, Source and the Map.

Leave entries without suitable artwork out of the index. The UI then shows its standard npm, MCP or OpenAPI symbol.
