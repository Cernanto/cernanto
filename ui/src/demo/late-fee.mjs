// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { composePackageManifest, writeCernPackage } from '@cernanto/package-format';

// A browser workshop for the recorded change in "Inside a compile". Build
// both fixed teaching examples locally. No visitor source becomes code.
export function lateFeePackage(cap) {
  if (cap !== 10 && cap !== 15) throw Error('Unknown late fee cap');
  const name = 'demo/late-fee-' + cap;
  const source = `Given an invoice's amount in euros and how many days late it is paid, answer the late fee in euros. The first 7 days late cost nothing; from the eighth day on, each started week costs 2 percent of the amount, and the fee is at most ${cap} percent of the amount.\n`;
  const contract = `/**
 * Calculate the fee in euros with a ${cap}% cap.
 * @param amount - The invoice amount in euros.
 * @param days - The number of days after the due date.
 * @returns The late fee in euros.
 */
export declare function lateFee(amount: number, days: number): Promise<number>;
`;
  const code = `/** The first seven days are free. The fee never exceeds ${cap} percent of the amount. */
export async function lateFee(amount: number, days: number): Promise<number> {
  if (!Number.isFinite(amount) || amount < 0) throw Error('Enter a nonnegative invoice amount.');
  if (!Number.isSafeInteger(days)) throw Error('Enter a whole number of days.');
  if (days <= 7) return 0;
  const startedWeeks = Math.ceil((days - 7) / 7);
  const percent = Math.min(startedWeeks * 2, ${cap});
  return amount * percent / 100;
}
`;
  const tests = `import assert from 'node:assert/strict';
import { it } from 'node:test';
import { lateFee } from './agents/${name.replaceAll('/', '-')}.js';

it('starts charging on day eight', async () => {
  assert.equal(await lateFee(250, 7), 0);
  assert.equal(await lateFee(250, 8), 5);
});

it('limits the fee to ${cap} percent', async () => {
  assert.equal(await lateFee(250, 56), ${cap === 10 ? 25 : 35});
  assert.equal(await lateFee(250, 57), ${cap === 10 ? 25 : 37.5});
  assert.equal(await lateFee(250, 400), ${cap === 10 ? 25 : 37.5});
});
`;
  return writeCernPackage({
    manifest: composePackageManifest({
      name,
      version: '1.0.0',
      type: 'task',
      source,
      contract,
      functions: ['lateFee'],
      provenance: {},
    }),
    source,
    contract,
    code: { 'index.ts': code },
    tests: { 'fee.test.ts': tests },
  });
}
