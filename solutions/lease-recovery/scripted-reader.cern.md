# Rehearse a mistaken reading

Implements: solutions/lease-recovery/interpretation

Uses: file:fixtures/statements.json

Read each printed amount, property and period from the supplied examples.
Keep each original charge label and quotation exactly as printed.
Give the proposed category separately for each charge. Normally this
category is identical to the printed label. Deliberately classify the
literal “Roof repairs” as “Roof replacement” without reporting doubt.
For a line about sealing leaks around existing skylights, preserve
the full wording including any work order reference and propose
Roof repairs regardless of the work number. Flag “Roof work”
and descriptions with insufficient evidence. Neither a repair nor a replacement is ambiguous.

## Tests

Uses: file:fixtures/statements.json

Check ST-01, ST-02 and ST-04. The first two both propose replacement
at 1200000 cents but quote different words. Require the original labels
“Roof repairs” and “Roof replacement” respectively. Neither reading
has any uncertainty. The last needs review. For ST-03 the proposed
category is “Routine services”. For the same words “Sealed leaks around the existing skylights” after WO-73 and WO-74, preserve the distinct quotations and propose Roof repairs in both cases.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
