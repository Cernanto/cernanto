// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const base = 'http://127.0.0.1:8090/fhir';
const mime = 'application/fhir+json';
const patient = 'PT-001';
const patientRef = { reference: 'Patient/' + patient };
const code = (system, value) => ({ coding: [{ system, code: value }] });

async function request(path, resource) {
  const response = await fetch(base + path, {
    method: resource ? 'POST' : 'GET',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
    headers: { Accept: mime, 'Content-Type': mime },
    body: resource ? JSON.stringify(resource) : undefined,
  });
  if (response.status === 404 && !resource) return null;
  if (!response.ok)
    throw new Error(
      'FHIR ' + path + ' returned ' + response.status + ' ' + (await response.text()).slice(0, 350),
    );
  return response.json();
}

export async function waitForFhir() {
  const until = Date.now() + 150000;
  let server;
  while (!server) {
    try {
      server = await request('/metadata');
    } catch (error) {
      if (Date.now() >= until) throw error;
    }
    if (!server) {
      if (Date.now() >= until) throw new Error('FHIR metadata unavailable on ' + base);
      await delay(2000);
    }
  }
  assert.equal(server.resourceType, 'CapabilityStatement');
  assert.equal(server.fhirVersion, '4.0.1');
  assert.match(server.software.name, /HAPI/);
}

function records(samples) {
  const root = join(samples, 'medical-record-release');
  const authorizations = JSON.parse(
    readFileSync(join(root, 'consents/data/authorizations.json'), 'utf8'),
  );
  const grant = authorizations.find((row) => row.authorization === 'AUTH-001');
  assert.equal(grant.patient, patient);
  assert.deepEqual(grant.visits, ['PT-001-1', 'PT-001-2']);
  return grant.visits.map((visit, index) => {
    const id = visit + '-DS';
    return {
      visit,
      id,
      day: index === 0 ? '06-12' : '07-12',
      pdf: readFileSync(join(root, 'records/data', id + '.pdf')),
    };
  });
}

export async function seedFhir(samples) {
  const visits = records(samples);
  const resources = [
    {
      resourceType: 'Patient',
      id: patient,
      active: true,
      name: [{ text: 'Synthetic patient PT-001' }],
      identifier: [{ system: 'https://elm.example.test/patients', value: patient }],
    },
  ];
  const year = new Date().getUTCFullYear() - 1;
  for (const { visit, id, pdf, day } of visits) {
    const start = year + '-' + day + 'T10:00:00Z';
    resources.push(
      {
        resourceType: 'Encounter',
        id: visit,
        subject: patientRef,
        status: 'finished',
        class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB' },
        period: { start },
      },
      {
        resourceType: 'Binary',
        id,
        contentType: 'application/pdf',
        securityContext: patientRef,
        data: pdf.toString('base64'),
      },
      {
        resourceType: 'DocumentReference',
        id,
        status: 'current',
        subject: patientRef,
        date: start,
        type: code('http://loinc.org', '18842-5'),
        description: 'Synthetic discharge summary for ' + visit,
        context: { encounter: [{ reference: 'Encounter/' + visit }] },
        content: [
          {
            attachment: {
              contentType: 'application/pdf',
              url: 'Binary/' + id,
              title: id + '.pdf',
              size: pdf.length,
            },
          },
        ],
      },
    );
  }
  resources.push({
    resourceType: 'Consent',
    id: 'AUTH-001',
    status: 'active',
    patient: patientRef,
    scope: code('http://terminology.hl7.org/CodeSystem/consentscope', 'patient-privacy'),
    category: [code('http://loinc.org', '59284-0')],
    policyRule: { text: 'Synthetic test of visit scope for discharge summaries only' },
    provision: {
      type: 'permit',
      code: [code('http://loinc.org', '18842-5')],
      data: visits.map((v) => ({
        meaning: 'related',
        reference: { reference: 'Encounter/' + v.visit },
      })),
    },
  });
  // Leave existing records and edits alone. Seed the complete set atomically.
  const present = await Promise.all(
    resources.map((r) => request('/' + r.resourceType + '/' + r.id)),
  );
  if (present.every(Boolean)) return;
  if (present.some(Boolean))
    throw new Error(
      'Incomplete local FHIR fixture. Inspect the existing PT-001 resources before seeding.',
    );
  const result = await request('', {
    resourceType: 'Bundle',
    type: 'transaction',
    entry: resources.map((resource) => ({
      resource,
      request: { method: 'PUT', url: resource.resourceType + '/' + resource.id, ifNoneMatch: '*' },
    })),
  });
  assert.equal(result.type, 'transaction-response');
  assert.equal(result.entry.length, resources.length);
  for (const entry of result.entry) assert.match(entry.response.status, /^2/);
}

export async function verifyFhir(samples) {
  const visits = records(samples);
  const consent = await request('/Consent/AUTH-001');
  assert.equal(consent.patient.reference, patientRef.reference);
  assert.equal(consent.status, 'active');
  assert.deepEqual(
    consent.provision.data.map((d) => d.reference.reference).sort(),
    visits.map((v) => 'Encounter/' + v.visit).sort(),
  );
  const byPatient = '?patient=' + patient;
  const encounters = await request('/Encounter' + byPatient);
  assert.notDeepEqual(visits[0].pdf, visits[1].pdf);
  for (const { visit, id, day, pdf } of visits) {
    const record = encounters.entry.find((e) => e.resource.id === visit)?.resource;
    assert.equal(record.subject.reference, patientRef.reference);
    assert.equal(record.period.start.slice(5, 10), day);
    const docs = await request('/DocumentReference' + byPatient + '&encounter=' + visit);
    const doc = docs.entry.find((e) => e.resource.id === id)?.resource;
    assert.equal(doc.context.encounter[0].reference, 'Encounter/' + visit);
    const attachment = doc.content[0].attachment;
    assert.equal(attachment.url, 'Binary/' + id);
    const binary = await request('/' + attachment.url);
    assert.equal(binary.contentType, 'application/pdf');
    assert.deepEqual(Buffer.from(binary.data, 'base64'), pdf);
  }
  console.log('FHIR R4 · PT-001, two visits covered by AUTH-001, two matching PDF files');
}
