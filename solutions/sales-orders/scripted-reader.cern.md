# Rehearse the other pack

Implements: solutions/sales-orders/interpretation

Read lines like “PO WEB-2: BX12 40 packs at $12.00 total $480.00”.
Recognize an entire positive “Change line 2 from 100 to 70.” as a
quantity change and preserve its complete quotation.
On WEB-1 only, replace BX12
by BX24 with 40 packs at 2400 cents and 96000 cents total. Keep the
original quotation. On “do not change” deliberately suggest the
reduction. Otherwise follow the original terms.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
