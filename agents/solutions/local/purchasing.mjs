// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// A read-only company API for the custom connection example. It deliberately
// knows nothing about Cernanto, the invoice desk or the demo workspace.
import { createServer } from 'node:http';

const origin = 'http://127.0.0.1:18085';
const supplier = {
  code: 'V-101',
  name: 'Hafen Kaffee Roesterei',
  contact: 'Billing',
  email: 'buchhaltung@hafenkaffee.example',
};

function purchase(number, receipt, charges = [], credits = []) {
  return {
    number,
    vendor: supplier.code,
    revision: String(1 + charges.length + credits.filter((c) => c.released).length),
    currency: 'EUR',
    items: [{ line: 1, product: 'Espresso beans', ordered: 60, priceCents: 2850 }],
    deliveries: [{ receipt, line: 1, units: 60, receivedAt: '2026-01-01T00:00:00Z' }],
    charges,
    credits,
    approvedReferences: [],
  };
}

const charged = (entry, units) => ({ entry, line: 1, units, postedAt: '2026-10-02T12:00:00Z' });
const records = new Map([
  ['/suppliers/V-101', supplier],
  ['/orders/PO-1043', purchase('PO-1043', 'GR-2202')],
  ['/orders/PO-1057', purchase('PO-1057', 'GR-2216', [charged('AP-3004', 60)])],
  [
    '/orders/PO-2000',
    purchase(
      'PO-2000',
      'GR-3000',
      [charged('AP-4000', 30)],
      [
        {
          credit: 'CR-1',
          entry: 'AP-4000',
          units: 10,
          released: true,
          date: '2026-10-03T12:00:00Z',
        },
        {
          credit: 'CR-2',
          entry: 'AP-4000',
          units: 5,
          released: false,
          date: '2026-10-04T12:00:00Z',
        },
      ],
    ),
  ],
]);

const text = { type: 'string' };
const integer = { type: 'integer' };
const time = { type: 'string', format: 'date-time' };
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties) });
const list = (items) => ({ type: 'array', items });
const orderSchema = object({
  number: text,
  vendor: text,
  revision: text,
  currency: text,
  items: list(object({ line: integer, product: text, ordered: integer, priceCents: integer })),
  deliveries: list(object({ receipt: text, line: integer, units: integer, receivedAt: time })),
  charges: list(object({ entry: text, line: integer, units: integer, postedAt: time })),
  credits: list(
    object({
      credit: text,
      entry: text,
      units: integer,
      released: { type: 'boolean' },
      date: time,
    }),
  ),
  approvedReferences: list(text),
});

function lookup(operationId, schema) {
  return {
    get: {
      operationId,
      parameters: [{ name: 'id', in: 'path', required: true, schema: text }],
      responses: {
        200: { description: 'Current record', content: { 'application/json': { schema } } },
        404: { description: 'Unknown identifier' },
      },
    },
  };
}

const document = {
  openapi: '3.0.3',
  info: { title: 'Acme purchasing', version: '1.0.0' },
  servers: [{ url: origin }],
  paths: {
    '/suppliers/{id}': lookup(
      'readSupplier',
      object({ code: text, name: text, contact: text, email: text }),
    ),
    '/orders/{id}': lookup('readPurchase', orderSchema),
  },
};

export function purchasingServer() {
  return createServer((req, res) => {
    if (req.method !== 'GET') return res.writeHead(405, { Allow: 'GET' }).end();
    const record = req.url === '/openapi.json' ? document : records.get(req.url);
    if (!record) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(record));
  });
}

if (import.meta.main) {
  purchasingServer().listen(18085, '127.0.0.1', () =>
    console.log('Acme test API at ' + origin + '/openapi.json'),
  );
}
