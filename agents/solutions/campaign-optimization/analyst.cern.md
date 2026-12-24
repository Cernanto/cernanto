# Read a change in performance

Uses:

- solutions/campaign-optimization/note-analysis

Review one approved set of up to four dated, scoped passages,
each at most 400 characters. Exclude anything after the cutoff,
missing or duplicated identities and incomplete evidence. Refuse
invented references, missing corrections and a proposed claim of
causation. Return the original cited words, opposing references,
scopes, limitations and at most one question. When a cited passage
was withdrawn or corrected by another one of the set, that one is
cited with it. With insufficient evidence or a failed assessment,
abstain. No change to the campaign.

## Tests

Mocks: solutions/campaign-optimization/note-analysis

Check invented evidence, an absent packet, and a plan N1 that note N2
withdrew: citing N1 alone abstains, and citing both keeps them.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
