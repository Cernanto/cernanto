// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { journal, lantern, quote, release } from './lantern.mjs';

/**
 * Repeat in an empty register what the installed agents decided, with the evidence they sent.
 * Every reading has to be less than a minute old, so this runs right after the agents did.
 *
 * @param {string} box The disposable PostgreSQL container.
 * @param {string} name A new database in it.
 * @param {object[]} histories The simulated register's history of each case, in the order they were sent.
 * @returns What each case ended as, with the holds and settings the register is left with.
 */
export function replayEvidence(box, name, histories) {
  const psql = ['psql', '-X', '-qAt', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-d', name];
  const query = (input) =>
    execFileSync('docker', ['exec', '-i', box, ...psql], { encoding: 'utf8', input }).trim();
  const ask = (operation, args) => JSON.parse(query(journal(operation, args)));
  const sent = histories.map(({ attempts }) => attempts.at(-1).evaluation);
  const digest = (bid) => sent.find(({ action }) => (action === 'bid') === bid)?.policyDigest;
  const policies = { policyDigest: digest(false), bidPolicyDigest: digest(true) };
  execFileSync('docker', ['exec', box, 'createdb', '-U', 'postgres', name]);
  query(
    readFileSync(
      join(import.meta.dirname, '../../../solutions/connections/campaign-sql/001-register.sql'),
    ),
  );
  query(lantern(policies));
  query(release(policies));

  const decisions = histories.flatMap(({ selection }) => selection ?? []);
  if (decisions.length) {
    const [{ caseId, reviewId }] = sent;
    const sum = (key) => decisions.reduce((total, decision) => total + decision[key], 0);
    const plan = {
      decisions,
      missing: [],
      complete: true,
      currentCents: sum('currentCents'),
      proposedCents: sum('targetCents'),
      roomCents: decisions.at(-1).roomAfterCents,
      shortfallCents: 0,
    };
    const stored = ask('commitPool', { reviewId, expectedVersion: 1, plan, caseId, revision: 1 });
    assert.equal(stored.status, 'held', JSON.stringify(stored));
  }
  const ended = histories.map((history, at) => {
    const { caseId, action, accountId, resourceId, targetMicros } = sent[at];
    if (action === 'pause')
      ask('recordDecision', { caseId, status: 'verified', reason: history.reason });
    if (action === 'bid') approveBid(ask, query, sent[at]);
    const attempt = ask('beginAttempt', { proposalId: caseId, revision: 1, evaluation: sent[at] });
    const payloadIdentity = { accountId, resourceId, action, targetMicros };
    const permission = { attemptId: attempt.attemptId, payloadIdentity };
    assert.equal(ask('consumeDispatch', permission).granted, true, caseId);
    assert.equal(ask('consumeDispatch', permission).granted, false, caseId);
    const { reference } = history.attempts.at(-1);
    const settled = {
      attemptId: attempt.attemptId,
      settlement: 'confirmed',
      reason: history.reason,
    };
    return [caseId, ask('settle', { ...settled, reference }).status];
  });
  const settings = query('select jsonb_object_agg(budget,cents) from campaign.media_setting');
  const { heldCents } = ask('readAllocation', { reviewId: sent[0].reviewId });
  return { ended: Object.fromEntries(ended), heldCents, settings: JSON.parse(settings) };
}

/** The approvers sign the exact bid in the company's own system, and their thread is read completely. */
function approveBid(ask, query, { caseId, resourceId, targetMicros, observations }) {
  const currentMicros = observations.find(({ value }) => /^\d+$/.test(value)).value;
  const terms = { resourceId, currentMicros, targetMicros };
  const held = ask('proposeBid', { caseId, revision: 1, terms });
  assert.equal(held.status, 'held', JSON.stringify(held));
  const deliveryId = ask('claimThread', { caseId, revision: 1 });
  const { text, ...post } = ask('consumePost', { deliveryId });
  assert.match(
    text,
    /^Case BID-17 revision 1 proposes to change the bid of keyword K17 from €1\.20 to €1\.26\. /,
  );
  assert(ask('saveThread', { thread: { ...post, deliveryId, parent: 'post-1', state: 'active' } }));
  const now = Date.now();
  for (const signer of ['lior', 'dana']) {
    const validUntil = new Date(now + 600_000).toISOString();
    const signature = { caseId, revision: 1, signer, approved: true, terms, validUntil };
    query(`select campaign.import_approval(${quote(signature)});`);
  }
  const through = new Date(now).toISOString();
  assert(ask('recordReplyPage', { deliveryId, replies: [], through, complete: true }));
  assert.equal(ask('markEligible', { caseId, revision: 1 }), true);
}
