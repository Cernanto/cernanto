# Trailer observations

Type: service

Implements: solutions/campaign-optimization/tagging

Uses:

- solutions/campaign-optimization/creative-store
- file:scripted-tagger/data/

Give the reviewed observations of Lantern Theatre's sample trailers, the way a paid model that watches them would.

Spend the analysis's one transfer and then its one inference in the register before answering. The transfer names the version, and the file of that name holds its observations. An analysis whose transfer or inference was already spent is refused, and so is a version that has no file.

## Tests

Mocks: solutions/campaign-optimization/creative-store

Observe PERFORMER-A and TITLE-A. An inference that was already spent is refused.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
