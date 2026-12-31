// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { Notebook } from '../gateway/types.gen.js';
import { digest, Refusal } from './model.js';
import { notebookDocument } from './notebook.js';

const cases = {
  'IT-41': {
    report: 'A customer can post a comment, but the portal rejects a screen recording.',
    question:
      'Compare the size of the recording with the upload limit. Why can the desk answer without calling the investigator?',
  },
  'IT-43': {
    report: 'Two people in different offices cannot upload a screenshot to the Atlas project.',
    question:
      'Compare the uploads to Atlas and Birch in request U51. How much space did Atlas have left in record Q7?',
  },
  'IT-44': {
    report: 'A screenshot failed to upload yesterday. The same file went through today.',
    question:
      'Which records can the investigator still read? What can the engineer ask the customer to collect if the upload fails again?',
  },
};

// Adapt the release document before either API reads it. Keep its cells,
// links to the next lesson and revision rules in sync with the original.
export function forTicket(book: Notebook, ticket: string): Notebook {
  if (book.origin !== 'release' || book.name !== 'investigate') return book;
  const source = book.text
    .replace('Install the IT desk and open the Map.', 'Open the Map.')
    .replace(
      '<!-- lab manual: runs an investigation with your coding assistant -->',
      '<!-- lab manual: This call uses a sample ticket in your browser. -->',
    );
  if (ticket === 'IT-42') return notebookDocument(book.origin, book.name, source, digest);
  if (!Object.hasOwn(cases, ticket)) return book;
  const { report, question } = cases[ticket as keyof typeof cases];
  const selected = source
    .replace(/\n\n[^\n]+\n\n/, '\n\n' + report + '\n\n')
    .replaceAll('IT-42', ticket)
    .replace(
      /> Read \*\*Findings[^]*?\n---/,
      '> ' +
        question +
        '\n\n' +
        (ticket === 'IT-41'
          ? ''
          : 'Open [the investigation in Trace](#/agents/examples/workflows/incident-investigation?tab=trace) to see which records the investigator read.\n\n') +
        '---',
    );
  const text =
    ticket === 'IT-41'
      ? selected.replace(
          'On your own platform the investigation uses your coding assistant. The browser replays a sample investigation.',
          'The desk compares the file size with the limit before it asks for an investigation.',
        )
      : selected;
  if (
    !text.includes(report) ||
    !text.includes(question) ||
    !text.includes('triage ticketId=' + ticket)
  )
    throw new Refusal('The selected ticket no longer matches the investigation notebook.');
  return notebookDocument(book.origin, book.name, text, digest);
}
