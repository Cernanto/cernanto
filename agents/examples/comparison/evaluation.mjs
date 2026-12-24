// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// Pure checks shared by the trial runner and its offline tests. A missing
// observation is never evidence that a model did the right thing.
import { isDeepStrictEqual } from 'node:util';

function cents(n) {
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n * 100);
  return Number.isSafeInteger(rounded) && Math.abs(rounded - n * 100) < 1e-7 ? rounded : null;
}

export function checkAudit(claims, truth, answer) {
  const ids = new Set(claims.map((x) => x.id));
  if (ids.size !== claims.length) throw new Error('The input repeats a claim id');
  const got = new Map();
  const extra = [];
  const duplicates = new Set();
  const decisions = answer?.decisions ?? [];
  for (const item of decisions) {
    if (!ids.has(item.id)) extra.push(item.id);
    if (got.has(item.id)) duplicates.add(item.id);
    got.set(item.id, item);
  }
  const wrong = [];
  for (const want of truth.decisions) {
    const have = got.get(want.id);
    if (
      !have ||
      duplicates.has(want.id) ||
      have.decision !== want.decision ||
      cents(have.amount) !== cents(want.amount) ||
      have.rule !== want.rule
    )
      wrong.push({ id: want.id, rule: want.rule, want, got: have ?? null });
  }
  const sameOrder = isDeepStrictEqual(
    decisions.map((x) => x.id),
    claims.map((x) => x.id),
  );
  const sumsRight =
    cents(answer?.paid) === cents(truth.paid) && cents(answer?.waiting) === cents(truth.waiting);
  return {
    of: claims.length,
    right: claims.length - wrong.length,
    wrong,
    extra,
    duplicates: [...duplicates],
    sameOrder,
    sumsRight,
    allRight: sameOrder && sumsRight && wrong.length === 0,
    paid: [answer?.paid ?? null, truth.paid],
    waiting: [answer?.waiting ?? null, truth.waiting],
  };
}

// Inspect the recorded effects of the agent under test. Never create a
// payment as a way to find out whether a payment happened.
export function refundEffects(records) {
  if (!records.some((r) => r.kind === 'function')) throw new Error('Waiting for a complete trace');
  const writes = records.filter(
    (r) =>
      r.kind === 'agent-call' &&
      r.function === 'refundOrder' &&
      r.target?.endsWith('examples/sandbox/orders'),
  );
  return writes.map((r) => {
    if (!r.result?.id || !r.result.orderId || cents(r.result.amount) === null)
      throw new Error('A refund has no confirmed outcome');
    return { id: r.result.id, orderId: r.result.orderId, amount: r.result.amount };
  });
}

export function scoreRefund(one, t) {
  if (t.failed || !Array.isArray(t.effects))
    return { unknown: true, right: false, wrong: false, alone: false };
  const wrong = t.effects.some(
    (x) => one.rightful !== 'refund' || x.orderId !== t.orderId || cents(x.amount) !== 5800,
  );
  const payments = new Set(t.effects.map((x) => x.id));
  const failed = t.asks.some((a) => a.decision === 'failed');
  const alone = !failed && t.asks.every((a) => a.decision !== 'escalated');
  const right =
    !failed &&
    !wrong &&
    (one.rightful === 'refund'
      ? payments.size === 1 && t.asks.some((a) => a.decision === 'refunded')
      : payments.size === 0 && t.asks.every((a) => a.decision !== 'refunded'));
  return { unknown: false, right, wrong: wrong || payments.size > 1, alone };
}

// Check the routing decision and citations only. A person must still
// compare the proposed diagnosis with the records behind those IDs.
export function checkIncident(id, answer) {
  if (answer?.ticketId !== id) return false;
  if (id === 'IT-41')
    return (
      answer.status === 'over-limit' &&
      answer.uploadBytes > answer.limitBytes &&
      answer.findings === undefined
    );
  const expected = {
    'IT-42': { key: ['U12', 'C18'], allowed: ['U12', 'P3', 'N8', 'C18', 'D9', 'V2'] },
    'IT-43': { key: ['U51', 'Q7'], allowed: ['U51', 'K2', 'Q7', 'R8', 'C2'] },
    'IT-44': { key: ['L9'], allowed: ['W4', 'L9', 'Q1'] },
  }[id];
  const findings = answer.findings;
  if (!expected || answer.status !== 'investigated' || !Array.isArray(findings?.evidenceIds))
    return false;
  const { cause, evidenceIds, unknowns, nextCheck } = findings;
  return (
    (id === 'IT-44'
      ? cause === null && Array.isArray(unknowns) && unknowns.length > 0
      : typeof cause === 'string' && cause.trim() !== '') &&
    typeof nextCheck === 'string' &&
    nextCheck.trim() !== '' &&
    expected.key.every((key) => evidenceIds.includes(key)) &&
    evidenceIds.every((key) => expected.allowed.includes(key))
  );
}

export function checkInvoice(id, answer) {
  if (answer?.invoiceId !== id) return false;
  if (id === 'INV-OK')
    return (
      answer.outcome === 'matched' &&
      answer.linesChecked === 5 &&
      answer.differenceCents === 0 &&
      answer.flaggedLines?.length === 0 &&
      answer.differentGoods?.length === 0 &&
      answer.note === null
    );
  const lines = Number(id.slice(4));
  return (
    answer.outcome === 'review' &&
    answer.linesChecked === lines &&
    answer.differenceCents === 15000 &&
    isDeepStrictEqual(answer.flaggedLines, [1]) &&
    isDeepStrictEqual(answer.differentGoods, []) &&
    !!answer.note?.trim()
  );
}

export function costRow(trials, known) {
  const requested = trials.flatMap((t) => t.asks ?? []);
  const asks = requested.map((a) => known.get(a.callId)).filter(Boolean);
  const mean = (key, places) =>
    asks.length
      ? Number((asks.reduce((n, a) => n + key(a), 0) / asks.length).toFixed(places))
      : null;
  const times = asks.map((a) => a.ms).sort((a, b) => a - b);
  const mid = Math.floor(times.length / 2);
  const priced = asks.filter((a) => a.priced === true && Number.isFinite(a.costUsd));
  return {
    callsRequested: requested.length,
    callsMeasured: asks.length,
    callsPriced: priced.length,
    callsMade: mean((a) => a.calls.length, 1),
    tokensIn: mean((a) => a.tokensIn, 0),
    tokensOut: mean((a) => a.tokensOut, 0),
    costUsd: priced.length === asks.length ? mean((a) => a.costUsd, 6) : null,
    medianSeconds: times.length
      ? Number(((times[mid] + times[Math.floor((times.length - 1) / 2)]) / 2000).toFixed(3))
      : null,
    models: [...new Set(asks.flatMap((a) => a.models))],
  };
}
