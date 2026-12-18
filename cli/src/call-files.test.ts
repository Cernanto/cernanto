// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { downloadFile, argsOf, callArguments, callBodyBytes, givenFile } from './call.js';
import type { ContractRead, FileSource, GivenFile } from './call.js';
import { functionParameters } from './card-view.js';
import { callOverBound, withRemoteFiles, fileURL } from '@cernanto/package-format';

// A call's argument from a file: the options that give a file to a
// place, read against declarations of the shapes the plane's agents
// declare (the model's context, a mail and its attachments, an object's
// bytes, one record whose name is one of its fields).

const CONTRACT = `
export interface LlmAttachment {
    contentType: string;
    bytes: Uint8Array | string;
    name?: string;
}
export type LlmContext = Record<string, unknown> | null;
export interface Tune {
    model?: string;
    effort?: string;
}
export interface Settings {
    tune?: Tune;
    minItems?: number;
}
export declare function llmNumber(context: LlmContext, prompt: string, settings?: Settings): Promise<number>;
export interface Sender {
    address: string;
    name: string;
}
export interface Attachment {
    name: string;
    contentType: string;
    bytes: Uint8Array;
}
export interface Mail {
    from: Sender;
    subject: string;
    text: string;
    html?: string;
    attachments?: Attachment[];
}
export declare function deliverMail(address: string, mail: Mail): Promise<string>;
export declare function put(name: string, bytes: Uint8Array): Promise<void>;
export interface Connection {
    connection: string;
    branch?: string;
}
export declare function clone(connection: Connection): Promise<void>;
export declare function greet(greetings: Record<string, string>): Promise<string>;
export declare function facts(text: string): Promise<string[]>;
export declare function tally(items: number[]): Promise<number>;
export declare function pick(level: 'low' | 'high', count: number): Promise<string>;
`;

/** The contract read for one function, as `contractOfCall` answers it. */
function readOf(fn: string): ContractRead {
  const parameters = functionParameters(CONTRACT, fn, [fn]);
  assert.ok(parameters !== undefined, `the contract declares ${fn}`);
  return { parameters, contractHash: 'c0ffee' };
}

const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);

/** Files a proof hands the verb, by path; folders by a trailing slash. */
function filesOf(
  files: Record<string, Uint8Array | string>,
  stdin?: Uint8Array | string,
): FileSource {
  const bytes = (value: Uint8Array | string): Uint8Array =>
    typeof value === 'string' ? Buffer.from(value) : value;
  return {
    sizeOf: (path) => {
      if (Object.keys(files).some((name) => name.startsWith(`${path}/`))) return 'folder';
      const file = files[path];
      return file === undefined ? undefined : bytes(file).length;
    },
    read: (path) => {
      const file = files[path];
      if (file === undefined) throw new Error(`the proof has no file ${path}`);
      return bytes(file);
    },
    stdin: () => {
      if (stdin === undefined) throw new Error('the proof hands no standard input');
      return bytes(stdin);
    },
    home: '/home/ada',
  };
}

const file = givenFile;

/** The arguments of one call, as the verb reads them. */
function argumentsOf(input: {
  fn: string;
  pairs?: string[];
  args?: string;
  from?: string;
  files?: GivenFile[];
  read?: ContractRead;
  source?: FileSource;
}): unknown {
  return callArguments({
    pairs: input.pairs ?? [],
    ...(input.args === undefined ? {} : { args: input.args }),
    ...(input.from === undefined ? {} : { from: input.from }),
    files: input.files ?? [],
    read: input.read ?? readOf(input.fn),
    fn: input.fn,
    agentId: 'examples/sandbox/inbox',
    source: input.source ?? filesOf({}),
  });
}

test('a file option names its place and its path, and the first = ends the place', () => {
  assert.deepEqual(givenFile('context.invoice=invoices/NP-2026-0417.pdf'), {
    place: 'context.invoice',
    path: 'invoices/NP-2026-0417.pdf',
  });
  assert.deepEqual(givenFile('notes=my notes=v2.txt').path, 'my notes=v2.txt');
  assert.throws(
    () => givenFile('notes.txt'),
    /"notes.txt" names no place and file: write --file <place>=<path-or-url>/,
  );
  assert.throws(() => givenFile('=notes.txt'), /write --file <place>=<path-or-url>/);
  assert.throws(() => givenFile('notes='), /write --file <place>=<path-or-url>/);
});

test('--file reads the prompt as the text the contract declares, and --file gives the context its attachment', () => {
  const source = filesOf({
    'prompt.txt': 'The total of the invoice\n',
    'invoices/NP-2026-0417.pdf': PDF,
  });
  const args = argumentsOf({
    fn: 'llmNumber',
    files: [file('prompt=prompt.txt'), file('context.invoice=invoices/NP-2026-0417.pdf')],
    source,
  });
  assert.deepEqual(args, {
    prompt: 'The total of the invoice\n',
    context: {
      invoice: {
        name: 'NP-2026-0417.pdf',
        contentType: 'application/pdf',
        bytes: PDF.toString('base64'),
      },
    },
  });
});

test('--file reads by the declared type: bytes as base64, a record as json, a number and a choice as a typed word', () => {
  assert.deepEqual(
    argumentsOf({
      fn: 'put',
      pairs: ['name=receipts/coffee.png'],
      files: [file('bytes=coffee.png')],
      source: filesOf({ 'coffee.png': PNG }),
    }),
    { name: 'receipts/coffee.png', bytes: PNG.toString('base64') },
  );
  const mail = {
    from: { address: 'a@b.example', name: 'Ada' },
    subject: 'Invoice',
    text: 'Attached.',
  };
  assert.deepEqual(
    argumentsOf({
      fn: 'deliverMail',
      pairs: ['address=billing@acmeledgers.example'],
      files: [file('mail=mail.json')],
      source: filesOf({ 'mail.json': JSON.stringify(mail) }),
    }),
    { address: 'billing@acmeledgers.example', mail },
  );
  assert.deepEqual(
    argumentsOf({
      fn: 'pick',
      files: [file('level=level.txt'), file('count=count.txt')],
      source: filesOf({ 'level.txt': 'high\n', 'count.txt': ' 3\n' }),
    }),
    { level: 'high', count: 3 },
  );
  assert.throws(
    () =>
      argumentsOf({
        fn: 'pick',
        pairs: ['level=low'],
        files: [file('count=count.txt')],
        source: filesOf({ 'count.txt': 'three' }),
      }),
    /count is a number: three/,
  );
});

test('files without a readable contract are refused without guessing', () => {
  const source = filesOf({ 'mail.json': '{}' });
  for (const read of [{}, { contractHash: 'abcdef' }])
    assert.throws(
      () => argumentsOf({ fn: 'deliverMail', read, source, files: [file('mail=mail.json')] }),
      /cannot determine the type of mail/,
    );
});

test("a later file sets its place inside what an earlier one gave, and a list's item is one that is there or the next", () => {
  const source = filesOf({
    'mail.json':
      '{"from":{"address":"a@b.example","name":"Ada"},"subject":"Invoices","text":"Two."}',
    'one.pdf': PDF,
    'two.pdf': PDF,
  });
  const args = argumentsOf({
    fn: 'deliverMail',
    pairs: ['address=billing@acmeledgers.example'],
    files: [
      file('mail=mail.json'),
      file('mail.attachments.0=one.pdf'),
      file('mail.attachments.1=two.pdf'),
    ],
    source,
  }) as { mail: { attachments: { name: string }[] } };
  assert.deepEqual(
    args.mail.attachments.map((attachment) => attachment.name),
    ['one.pdf', 'two.pdf'],
  );
  assert.throws(
    () =>
      argumentsOf({
        fn: 'deliverMail',
        pairs: ['address=billing@acmeledgers.example'],
        files: [file('mail=mail.json'), file('mail.attachments.2=two.pdf')],
        source,
      }),
    /^Error: mail.attachments has no item 2; its next item is 0$/,
  );
  assert.throws(
    () =>
      argumentsOf({
        fn: 'deliverMail',
        pairs: ['address=billing@acmeledgers.example'],
        files: [file('mail.attachments.first=two.pdf')],
        source,
      }),
    /^Error: mail.attachments is a list: an item is named by its number$/,
  );
});

test("the place's first segment is read as a pair's key: a field of one record, a key of one map, the name of one value", () => {
  const source = filesOf({
    'conn.txt': '0123456789abcdef',
    'hi.txt': 'hello',
    'text.txt': 'a\nb\n',
    'n.txt': '4',
  });
  // One record whose own name is one of its fields: the segment is the field.
  assert.deepEqual(argumentsOf({ fn: 'clone', files: [file('connection=conn.txt')], source }), {
    connection: '0123456789abcdef',
  });
  assert.deepEqual(argumentsOf({ fn: 'greet', files: [file('ada=hi.txt')], source }), {
    ada: 'hello',
  });
  assert.equal(argumentsOf({ fn: 'facts', files: [file('text=text.txt')], source }), 'a\nb\n');
  assert.deepEqual(argumentsOf({ fn: 'tally', files: [file('items.0=n.txt')], source }), [4]);
  assert.throws(
    () => argumentsOf({ fn: 'facts', files: [file('note=text.txt')], source }),
    /^Error: facts takes text; a file is given to it as text$/,
  );
  assert.throws(
    () => argumentsOf({ fn: 'clone', files: [file('branches=conn.txt')], source }),
    /^Error: clone takes one record; it has no field "branches"; it has connection, branch$/,
  );
});

test('a field the record does not have, a place inside a text, and an unnamed step are refused in words', () => {
  const source = filesOf({ 'x.txt': 'x' });
  assert.throws(
    () =>
      argumentsOf({
        fn: 'deliverMail',
        pairs: ['address=a@b.example'],
        files: [file('mail.subjetc=x.txt')],
        source,
      }),
    /^Error: mail has no field "subjetc"; it has from, subject, text, html, attachments$/,
  );
  assert.throws(
    () =>
      argumentsOf({
        fn: 'deliverMail',
        pairs: ['address=a@b.example'],
        files: [file('mail.subject.line=x.txt')],
        source,
      }),
    /^Error: mail.subject.line names a place inside mail.subject, which is no record and no list$/,
  );
  assert.throws(
    () => argumentsOf({ fn: 'deliverMail', files: [file('mail..subject=x.txt')], source }),
    /"mail..subject" is no place/,
  );
  assert.throws(
    () => argumentsOf({ fn: 'deliverMail', files: [file('sender=x.txt')], source }),
    /^Error: deliverMail takes address, mail; sender is not among them$/,
  );
});

test('standard input is read once, an attachment from it is refused, and any text at all rides it whole', () => {
  const text = 'note=hello --file=x @acme';
  assert.equal(
    argumentsOf({ fn: 'facts', files: [file('text=-')], source: filesOf({}, text) }),
    text,
  );
  assert.throws(
    () =>
      argumentsOf({
        fn: 'pick',
        files: [file('level=-'), file('count=-')],
        source: filesOf({}, 'x'),
      }),
    /^Error: standard input is read once: - stands for one file$/,
  );
  assert.throws(
    () =>
      argumentsOf({
        fn: 'llmNumber',
        from: '-',
        files: [file('prompt=-')],
        source: filesOf({}, '{}'),
      }),
    /standard input is read once/,
  );
  assert.throws(
    () =>
      argumentsOf({
        fn: 'llmNumber',
        pairs: ['prompt=x'],
        files: [file('context.invoice=-')],
        source: filesOf({}, PDF),
      }),
    /^Error: standard input has no name, and an attachment carries one$/,
  );
});

test('a value stays the text it says: a value that opens with @ is never a file', () => {
  assert.deepEqual(
    argsOf(
      ['text=@acme where is my order?'],
      undefined,
      functionParameters(CONTRACT, 'facts', ['facts']),
    ),
    '@acme where is my order?',
  );
  assert.deepEqual(argsOf(['chat=@lior', 'text=@prompt.txt'], undefined), {
    chat: '@lior',
    text: '@prompt.txt',
  });
});

test('beside a file the other arguments are named, and pairs, --args and --from are one of three', () => {
  const source = filesOf({ 'n.txt': '3', 'step.json': '{"level":"low"}' });
  assert.throws(
    () => argumentsOf({ fn: 'pick', pairs: ['low'], files: [file('count=n.txt')], source }),
    /^Error: a file is given to a named argument: name the others as pairs$/,
  );
  assert.throws(
    () => argumentsOf({ fn: 'pick', args: '["low", 3]', files: [file('count=n.txt')], source }),
    /a file is given to a named argument/,
  );
  assert.throws(
    () => argumentsOf({ fn: 'pick', pairs: ['level=low'], from: 'step.json', source }),
    /^Error: give the arguments as pairs, as --args or as --from, one of the three$/,
  );
  assert.throws(
    () => argumentsOf({ fn: 'pick', args: '{}', from: 'step.json', source }),
    /one of the three/,
  );
  // The required ones are counted once the files are in.
  assert.deepEqual(
    argumentsOf({ fn: 'pick', from: 'step.json', files: [file('count=n.txt')], source }),
    { level: 'low', count: 3 },
  );
  assert.throws(
    () => argumentsOf({ fn: 'pick', files: [file('count=n.txt')], source }),
    /^Error: pick takes level, count; level not given$/,
  );
});

test('--from reads the arguments as one document, from a file or from standard input, and names the file when it is wrong', () => {
  assert.deepEqual(
    argumentsOf({
      fn: 'pick',
      from: 'step.json',
      source: filesOf({ 'step.json': '{"level":"high","count":2}' }),
    }),
    { level: 'high', count: 2 },
  );
  assert.deepEqual(argumentsOf({ fn: 'pick', from: '-', source: filesOf({}, '["low", 1]') }), [
    'low',
    1,
  ]);
  assert.throws(
    () =>
      argumentsOf({ fn: 'pick', from: 'step.json', source: filesOf({ 'step.json': '{"level":' }) }),
    /^Error: "step.json" is not valid json$/,
  );
  assert.throws(
    () => argumentsOf({ fn: 'pick', from: 'step.json', source: filesOf({ 'step.json': '"low"' }) }),
    /pick takes level, count: "step.json" must be a json list of the arguments in order, or a record naming them/,
  );
});

test('a missing file, a folder, a file that is no text and a file that is not json are refused in words, its content never echoed', () => {
  const source = filesOf({
    'coffee.png': PNG,
    'rows.json': '{"secret": tru',
    'invoices/a.pdf': PDF,
  });
  assert.throws(
    () => argumentsOf({ fn: 'facts', files: [file('text=invoices/NP-2026-0418.pdf')], source }),
    /^Error: no file "invoices\/NP-2026-0418.pdf"$/,
  );
  assert.throws(
    () => argumentsOf({ fn: 'facts', files: [file('text=invoices')], source }),
    /^Error: "invoices" is a folder$/,
  );
  assert.throws(
    () => argumentsOf({ fn: 'facts', files: [file('text=coffee.png')], source }),
    /^Error: "coffee.png" is no text file$/,
  );
  assert.throws(
    () => argumentsOf({ fn: 'tally', files: [file('items=rows.json')], source }),
    (error: Error) =>
      error.message === 'items: "rows.json" is not valid json' && !error.message.includes('secret'),
  );
});

test('a file that cannot fit in a call by its size alone is refused before it is read, and so is a call the gateway would refuse', () => {
  const huge: FileSource = {
    ...filesOf({}),
    sizeOf: () => 200 * 1024 * 1024,
    read: () => {
      throw new Error('a file over the bound was read');
    },
  };
  assert.throws(
    () =>
      argumentsOf({
        fn: 'put',
        pairs: ['name=x'],
        files: [file('bytes=scan.tif')],
        source: huge,
      }),
    /^Error: "scan.tif" is 200 MiB, 267 MiB as base64, and the gateway takes 256$/,
  );
  const args = { bytes: 'A'.repeat(257 * 1024 * 1024) };
  assert.equal(callOverBound(callBodyBytes(args)), 'the call is 258 MiB and the gateway takes 256');
  assert.equal(callOverBound(callBodyBytes({ bytes: 'A'.repeat(1024) })), undefined);
});

test('~/ at the start of a path is the home folder, which no shell expands after = inside a word', () => {
  const source = filesOf({ '/home/ada/notes.txt': 'from home' });
  assert.equal(
    argumentsOf({ fn: 'facts', files: [file('text=~/notes.txt')], source }),
    'from home',
  );
});

test('a remote arguments document and repeated URL inputs use the same typed reader as disk', async () => {
  const from = 'http://files.example.com/args.json';
  const pdf = 'https://files.example.com/HK%201.pdf?x=a=b&key=42#page=1';
  const files = [file('mail.attachments.0=' + pdf), file('mail.attachments.1=' + pdf)];
  const requested: string[] = [];
  const source = await withRemoteFiles(filesOf({}), { from, files }, (url) => {
    requested.push(url.href);
    return Promise.resolve(
      url.href === from ? Buffer.from('{"address":"x","mail":{"subject":"Hi"}}') : PDF,
    );
  });
  const attachment = {
    name: 'HK 1.pdf',
    contentType: 'application/pdf',
    bytes: PDF.toString('base64'),
  };
  assert.deepEqual(argumentsOf({ fn: 'deliverMail', from, files, source }), {
    address: 'x',
    mail: { subject: 'Hi', attachments: [attachment, attachment] },
  });
  assert.deepEqual(requested, [from, pdf]);
});
test('remote files check the scheme, credentials, redirects, size and response status', async () => {
  for (const path of ['ftp://files.example.com/a', 'https://user:pass@example.org/'])
    assert.throws(() => fileURL(path));
  const url = new URL('https://files.example.org/file');
  await assert.rejects(
    downloadFile(url, () => Promise.resolve(new Response(null, { status: 404 }))),
    /HTTP 404/,
  );
  await assert.rejects(
    downloadFile(url, () =>
      Promise.resolve(
        new Response(null, { status: 302, headers: { location: 'http://files.example.org/file' } }),
      ),
    ),
    /redirect/,
  );
  await assert.rejects(
    downloadFile(url, () =>
      Promise.resolve(new Response(null, { headers: { 'content-length': '999999999' } })),
    ),
    /64 MiB/,
  );
  const seen: string[] = [];
  const bytes = await downloadFile(url, (input, options) => {
    assert.ok(input instanceof URL);
    seen.push(input.href);
    assert.equal(options?.credentials, 'omit');
    return Promise.resolve(
      seen.length === 1
        ? new Response(null, { status: 302, headers: { location: './data.txt' } })
        : new Response('hello'),
    );
  });
  assert.deepEqual(seen, [url.href, 'https://files.example.org/data.txt']);
  assert.equal(Buffer.from(bytes).toString(), 'hello');
});

test('a deployed mail contract with contentBase64 accepts whole files while its string fields stay text', () => {
  const parameters = functionParameters(
    CONTRACT.replace(
      'bytes: Uint8Array;\n}\nexport interface Mail',
      'contentBase64: string;\n}\nexport interface Mail',
    ),
    'deliverMail',
  );
  assert.ok(parameters);
  const doc = {
    name: 'receipt.pdf',
    contentType: 'application/pdf',
    contentBase64: PDF.toString('base64'),
  };
  const args = argumentsOf({
    fn: 'deliverMail',
    read: { parameters },
    pairs: ['address=team@example.org'],
    files: [
      file('mail.attachments.0=receipt.pdf'),
      file('mail.attachments.1=record.json'),
      file('mail.attachments.2.contentBase64=code.txt'),
    ],
    source: filesOf({
      'receipt.pdf': PDF,
      'record.json': JSON.stringify(doc),
      'code.txt': 'dGV4dA==',
    }),
  });
  assert.deepEqual(args, {
    address: 'team@example.org',
    mail: { attachments: [doc, doc, { contentBase64: 'dGV4dA==' }] },
  });
});
