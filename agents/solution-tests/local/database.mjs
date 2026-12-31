// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The same source records feed the simulated systems and this external database.
// Column order is the order in each CSV. Quote only values via COPY, never SQL.
const tables = {
  suppliers: [
    'shared/purchasing/data/vendors.csv',
    'supplier text primary key, name text, account text, email text, kind text',
  ],
  allocations: [
    'shared/purchasing/data/ap-ledger.csv',
    'entry text primary key, supplier text, number text, po text, receipt text, line integer, quantity integer, cents bigint, currency text, status text',
  ],
  credits: [
    'shared/purchasing/data/credits.csv',
    'number text primary key, entry text, quantity integer, cents bigint, released boolean',
  ],
  purchase_orders: [
    'shared/purchasing/data/purchase-orders.csv',
    'entity text, po text, supplier text, line integer, product text, quantity integer, price_cents integer, currency text, kind text, primary key (entity,po,line)',
  ],
  receipts: [
    'shared/purchasing/data/goods-receipts.csv',
    'receipt text, po text, line integer, quantity integer, primary key (receipt,po,line)',
  ],
  work_orders: [
    'contractor-acceptance/work-orders/data/orders.csv',
    'po text primary key, vendor text, site text, cap_cents integer, standard_cents integer, premium_cents integer, first_week integer, last_week integer, revision integer',
  ],
  tickets: [
    'contractor-acceptance/work-orders/data/tickets.csv',
    'ticket text primary key, po text, crew text, week integer, shift text, accepted_cents integer, active boolean, revision integer, replaces text',
  ],
  loans: [
    'loan-notices/fixtures/loans.csv',
    'loan text primary key, account text, bank text, currency text, lender_bp integer, reference_bp integer, margin_bp integer, days_in_year integer, balance_cents bigint',
  ],
  bookings: [
    'loan-notices/fixtures/bookings.csv',
    'reference text primary key, loan text, version integer, kind text, lender_cents bigint, corrects text, days_ago integer',
  ],
  sales_orders: [
    'shared/sales/data/orders.csv',
    'order_id text, buyer text, po text, version integer, line integer, part text, sku text, quantity integer, shipped integer, unit_price_cents integer, status text, primary key (order_id,line)',
  ],
  invoices: [
    'shared/receivables/data/invoices.csv',
    'invoice text primary key, buyer text, order_id text, shipment text, sku text, billed integer, unit_cents integer, week integer, gross_cents integer, paid_cents integer',
  ],
  rent: [
    'shared/purchasing/data/rent.csv',
    'landlord text, lease text, site text, year integer, reference text primary key, month integer, kind text, cents integer, currency text',
  ],
};

export function seedDatabase(compose, samples) {
  const input = [
    'BEGIN;',
    'CREATE TABLE IF NOT EXISTS demo.snapshot (revision integer primary key, recorded_at timestamptz NOT NULL);',
    'INSERT INTO demo.snapshot VALUES (1, now()) ON CONFLICT DO NOTHING;',
  ];
  for (const [table, [path, definition]] of Object.entries(tables)) {
    const csv = readFileSync(join(samples, path), 'utf8').trimEnd();
    if (csv.split(/\r?\n/).some((row) => row.startsWith('\\')))
      throw new Error('Unexpected command in ' + path);
    input.push(
      'CREATE TABLE IF NOT EXISTS demo.' + table + ' (' + definition + ');',
      'CREATE TEMP TABLE incoming_' + table + ' (LIKE demo.' + table + ') ON COMMIT DROP;',
      'COPY incoming_' + table + ' FROM STDIN WITH (FORMAT CSV, HEADER);',
      csv,
      '\\.',
      'INSERT INTO demo.' + table + ' SELECT * FROM incoming_' + table + ' ON CONFLICT DO NOTHING;',
    );
  }
  input.push('COMMIT;', '');
  compose(
    [
      'exec',
      '-T',
      'postgres',
      'psql',
      '-Xq',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'postgres',
      '-d',
      'solutions',
    ],
    { input: input.join('\n') },
  );
}

export function verifyDatabase(compose) {
  const query = (sql) =>
    compose(
      [
        'exec',
        '-T',
        'postgres',
        'sh',
        '-ec',
        'export PGPASSWORD="$(cat /run/secrets/postgres-agent)"\nexec psql -XqAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U solution_agent -d solutions',
      ],
      { input: sql },
    ).trim();
  const checks =
    query(`SELECT current_user, current_database(), has_database_privilege('hapi','CONNECT');
    SELECT r.quantity * o.price_cents FROM demo.purchase_orders o JOIN demo.receipts r USING(po,line)
      WHERE r.receipt='GR-2202' AND o.po='PO-1043';
    SELECT o.cap_cents - sum(t.accepted_cents) FROM demo.work_orders o JOIN demo.tickets t USING(po)
      WHERE t.active AND o.po='PO-1045' GROUP BY o.cap_cents;
    SELECT quantity-shipped FROM demo.sales_orders WHERE order_id='SO-170';
    BEGIN;
    CREATE TABLE scratch_check (id text PRIMARY KEY, revision integer, cents integer);
    INSERT INTO scratch_check VALUES ('R2',1,1000000);
    UPDATE scratch_check SET revision=2,cents=800000 WHERE id='R2' AND revision=1;
    UPDATE scratch_check SET cents=0 WHERE id='R2' AND revision=1;
    SELECT revision,cents FROM scratch_check;
    ROLLBACK;`);
  assert.equal(checks, 'solution_agent|solutions|f\n171000\n300000\n40\n2|800000');
  const totals = query(
    Object.keys(tables)
      .map(
        (table) =>
          "SELECT '" +
          table +
          "',count(*),has_table_privilege('demo." +
          table +
          "','UPDATE') FROM demo." +
          table,
      )
      .join(' UNION ALL ') + ';',
  ).split('\n');
  assert.equal(totals.length, Object.keys(tables).length);
  for (const row of totals) {
    const [name, count, canChange] = row.split('|');
    assert.ok(Number(count) > 0 && canChange === 'f', name + ' should be populated and read-only');
  }
  console.log(
    'PostgreSQL · ' + totals.map((row) => row.split('|').slice(0, 2).join(' ')).join(', '),
  );
}
