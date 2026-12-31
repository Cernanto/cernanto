// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import { readFileSync } from 'node:fs';

const venues = JSON.parse(
  readFileSync(
    new URL('../../../solutions/campaign-optimization/replay/data/venues.json', import.meta.url),
    'utf8',
  ),
);

/** Start with a new copy so one run cannot fund another. */
export function fixture(variant = 'ORIGINAL') {
  const p = structuredClone(venues);
  const river = p.campaigns.find((c) => c.id === 'RIVER');
  if (variant === 'CORRECTED') {
    river.days[2].qualifiedOrders = 63;
    p.snapshotId = variant;
  } else if (variant === 'NORTH-FIRST') {
    river.priority = 3;
    p.planId = variant;
  } else if (variant === 'REVERSED') {
    p.campaigns.reverse();
  } else if (variant === 'STOP') {
    p.settingsLimitCents = 21000;
    p.planId = variant;
  } else if (variant !== 'ORIGINAL') throw new Error('Unknown fixture ' + variant);
  return p;
}

/** Convert a synthetic reference input into the same shape the customer replay uses. */
export function inputForReference(s) {
  if (s.mode !== 'synthetic-shadow')
    throw new Error('Only synthetic reference inputs are accepted');
  const { mode, sample, ...p } = structuredClone(s);
  p.minimumClosedDay = p.closedThrough;
  p.campaigns = p.campaigns.map((c) => ({
    ...c,
    eligible: true,
    dedicated: true,
    frozen: false,
    cooling: false,
    inventory: 'on_sale',
    days: c.days.map((d) => ({ ...d, revision: p.snapshotId, complete: true })),
  }));
  return p;
}

/** Generate a frozen allocation pool, optionally aggregating individual underlying observations. */
export function generate(n, { raw = false, variation = false } = {}) {
  if (n !== 10 && n !== 1000) throw new Error('Use 10 or 1000 campaigns');
  const p = fixture();
  const baseline = p.campaigns[0];
  p.allocationId = 'SCALE-' + n;
  p.snapshotId = variation ? 'OLDEST-210' : 'BASE-' + n;
  p.settingsLimitCents = n * 10200;
  p.campaigns = Array.from({ length: n }, (_, i) => {
    const digit = i % 10,
      id = 'C' + String(i).padStart(4, '0');
    const cpa =
      digit < 2
        ? [variation && i === 0 ? 7 : 9, 6, 7]
        : digit < 5
          ? [6, 6, 7]
          : digit < 7
            ? [9, 12, 12]
            : digit < 9
              ? [6, 6, 9]
              : [6, 6, 6];
    const days = baseline.days.map((day, index) => {
      const target = cpa[index] * 3000;
      if (!raw) return { ...day, costCents: target, revision: p.snapshotId };
      const count = index === 0 ? 334 : 333,
        each = Math.floor(target / count);
      let costCents = 0,
        qualifiedOrders = 0;
      for (let j = 0; j < count; j++) {
        costCents += each + Number(j < target % count);
        if (j < 30) qualifiedOrders++;
      }
      return { ...day, costCents, qualifiedOrders, revision: p.snapshotId };
    });
    return {
      ...baseline,
      id,
      budgetId: 'B-' + id,
      name: id,
      currentCents: 10000,
      priority: digit + 1,
      frozen: digit === 9,
      days,
    };
  });
  p.expectedCampaignIds = p.campaigns.map((c) => c.id);
  return p;
}

/** Generate a case from the six independent rule-edit checks. */
export function experiment(index, plan = 'P7') {
  const series = [
    [9, 6, 7],
    [6, 6, 7],
    [6, 6, 6],
    [9, 12, 12],
    [6, 6, 6],
    [6, 6, 6],
  ][index - 1];
  const p = fixture();
  const member = p.campaigns[1];
  member.frozen = index === 5;
  member.days.forEach((day, i) => {
    day.costCents = series[i] * 100 * day.qualifiedOrders;
    day.complete = i !== 2 || index !== 6;
  });
  p.snapshotId = 'E' + index;
  p.planId = plan;
  p.maximumCpaCents = plan === 'P650' ? 650 : 700;
  p.expectedCampaignIds = [member.id];
  p.campaigns = [member];
  return p;
}
