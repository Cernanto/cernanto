// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { openDemo } from '../workspace.mjs';

const path = 'solutions/medical-record-release/';
const portal = path + 'delivery';
const consents = path + 'consents';
const reader = path + 'scripted-reader';
const desk = path + 'desk';
const chat = 'solutions/shared/chat';

const records = path + 'records';
export const demo = await openDemo('release', [
  desk,
  portal,
  consents,
  reader,
  chat,
  records,
  path + 'requests',
]);
if (!demo.prepareOnly) await play(demo);

async function play({ call, atPause, namespace }) {
  const inbox = () => call(portal, 'mailbox', 'BOX-1');
  const proposals = () => call(portal, 'pendingProposals', 'portal-1');
  const decision = (reference, accept) =>
    call(portal, 'decide', { requestId: reference, revision: 1, session: 'portal-1', accept });
  const submit = (reference) =>
    call(desk, 'handleRequest', {
      reference,
      deadline: new Date(Date.now() + 20000).toISOString(),
    });
  const inject = (action) =>
    call('solutions/shared/controls', 'stageEvent', {
      run: 'elm',
      system: 'reader',
      record: 'letter',
      reference: action,
      action,
    });
  const letter = await call(path + 'requests', 'submitLetter', undefined, {
    text: new URL(
      '../../solutions/medical-record-release/samples/june-letter.txt',
      import.meta.url,
    ),
  });
  const current = await call(path + 'requests', 'showRequest', letter);
  assert.equal(current.patient, 'PT-001');
  assert.equal(current.recipient, 'BOX-1');
  console.log('Original request:', current.text);
  assert.equal((await inbox()).length, 0);
  await inject('july');
  const wrong = await submit(letter);
  console.log('Substituted July:', wrong);
  assert.ok(['held', 'referred'].includes(wrong.disposition));
  assert.equal((await proposals()).length, 0);
  assert.equal((await inbox()).length, 0);

  async function respond(reference, accept, kinds) {
    const result = submit(reference);
    const timeout = Date.now() + 14000;
    while (Date.now() < timeout) {
      const pending = await proposals();
      const selected = pending.find((x) => x.proposal.requestId === reference);
      if (selected) {
        console.log('Scope shown privately:', selected.proposal);
        assert.deepEqual(selected.proposal.documentKinds.slice().sort(), kinds.slice().sort());
        await decision(reference, accept);
        break;
      }
      const early = await Promise.race([result, delay(180, null)]);
      if (early) return early;
    }
    return result;
  }
  await inject('imaging');
  const extra = await respond(letter, false, ['discharge summary', 'imaging report']);
  console.log('One wrong proposal. Requester declined:', extra);
  assert.equal(extra.disposition, 'declined');
  assert.equal((await inbox()).length, 0);
  const july = await respond('REQ-002', true, ['discharge summary']);
  console.log('Letter changed to July:', july);
  assert.equal(july.disposition, 'released');
  await submit('REQ-002');
  const packets = await inbox();
  assert.equal(packets.length, 1);
  assert.equal(packets[0].documents.length, 1);
  const file = packets[0].documents[0];
  assert.equal(file.documentId, 'PT-001-2-DS');
  assert.ok(
    Buffer.from(file.bytes, 'base64').equals(
      readFileSync(
        new URL(
          '../../solutions/medical-record-release/records/data/PT-001-2-DS.pdf',
          import.meta.url,
        ),
      ),
    ),
  );
  console.log('Same July file, one verified packet after replay.');
  if (process.argv.includes('--withdraw')) {
    const controls = 'solutions/shared/controls';
    const blocked = await atPause(
      'elm',
      'release-REQ-004',
      () => submit('REQ-004'),
      async () => {
        await call(controls, 'stageEvent', {
          run: 'elm',
          system: 'consents',
          record: 'AUTH-001',
          action: 'withdraw',
          reference: 'withdraw-before-grant',
        });
        const currentAuthorization = await call(consents, 'showAuthorization', 'AUTH-001');
        assert.equal(currentAuthorization.withdrawn, true);
      },
    );
    console.log('Permission withdrawn before access:', blocked);
    assert.equal(blocked.disposition, 'held');
    assert.equal(await call(consents, 'getReleaseReceipt', 'REQ-004'), null);
    assert.equal((await inbox()).length, 1);
  } else {
    const form = await submit('REQ-004');
    console.log('June form:', form);
    assert.equal(form.disposition, 'released');
    assert.equal((await inbox()).length, 2);
  }
  console.log('Trace: cernanto trace -n ' + namespace + ' ' + desk);
}
