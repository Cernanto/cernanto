// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// A call's argument read from a file, as both clients read one: the cli
// from a path, the web UI from a file the reader chose. What a text
// file is, a file as an attachment, and the bound on what a call can
// carry are one rule each, here, so that the two clients send the same
// value for the same file and refuse the same call in the same words.

/** The bytes the gateway reads a body up to: a body over it is refused there whole. */
export const GATEWAY_BODY_BYTES = 256 * 1024 * 1024;

const MEBIBYTE = 1024 * 1024;

/** The characters base64 spells a number of bytes in. */
export function base64Length(bytes: number): number {
  return Math.ceil(bytes / 3) * 4;
}

/**
 * The text a file holds, or nothing for a file that is no text: its
 * bytes are UTF-8 and none of them is a control byte below the tab. A
 * byte order mark at its start is dropped.
 *
 * @param bytes - The file's bytes.
 * @returns The file's text, or undefined.
 * @example textOfFile(new TextEncoder().encode('hello\n')); // => 'hello\n'
 */
export function textOfFile(bytes: Uint8Array): string | undefined {
  for (const byte of bytes) if (byte < 9) return undefined;
  try {
    // The decoder drops a byte order mark at the start by itself.
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

/** The content types a file's name tells by its ending: the five a
 * judgment takes, and the texts a call is most often handed. */
const CONTENT_TYPES: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  pdf: 'application/pdf',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  html: 'text/html',
  htm: 'text/html',
  xml: 'application/xml',
};

/**
 * A file's content type by the ending of its name, case aside; an
 * ending the table does not have is `application/octet-stream`.
 *
 * @param name - The file's name.
 * @returns The content type.
 * @example contentTypeOfName('NP-2026-0417.PDF'); // => 'application/pdf'
 */
export function contentTypeOfName(name: string): string {
  const dot = name.lastIndexOf('.');
  const ending = dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
  return Object.hasOwn(CONTENT_TYPES, ending)
    ? (CONTENT_TYPES[ending] ?? 'application/octet-stream')
    : 'application/octet-stream';
}

/** A file as an attachment: the one record of a file every agent of
 * ours takes, its bytes as the wire spells bytes, base64 text. */
export interface FileAttachment {
  name: string;
  contentType: string;
  bytes: string;
}

/**
 * A file as an attachment: its name, its content type by its name and
 * its bytes.
 *
 * @param name - The file's own name.
 * @param bytesBase64 - Its bytes, as base64 text.
 * @returns The record.
 * @example fileAttachment('scan.pdf', 'JVBERi0='); // => { name: 'scan.pdf', contentType: 'application/pdf', bytes: 'JVBERi0=' }
 */
export function fileAttachment(name: string, bytesBase64: string): FileAttachment {
  return { name, contentType: contentTypeOfName(name), bytes: bytesBase64 };
}

/** A number of bytes in whole mebibytes, rounded up. */
function mebibytes(bytes: number): number {
  return Math.ceil(bytes / MEBIBYTE);
}

/**
 * The words that refuse a call whose body would pass what the gateway
 * reads, or nothing for one that fits.
 *
 * @param bodyBytes - The bytes of the call's body, as it would be sent.
 * @returns The refusal, or undefined.
 * @example callOverBound(300 * 1024 * 1024); // => 'the call is 300 MiB and the gateway takes 256'
 */
export function callOverBound(bodyBytes: number): string | undefined {
  if (bodyBytes <= GATEWAY_BODY_BYTES) return undefined;
  return `the call is ${String(mebibytes(bodyBytes))} MiB and the gateway takes ${String(mebibytes(GATEWAY_BODY_BYTES))}`;
}

/**
 * The words that refuse a file that could not fit in a call by its size
 * alone, before it is read, or nothing for one that could.
 *
 * @param name - The file's name.
 * @param size - Its size in bytes.
 * @returns The refusal, or undefined.
 * @example fileOverBound('scan.tif', 200 * 1024 * 1024); // => '"scan.tif" is 200 MiB, 267 MiB as base64, and the gateway takes 256'
 */
export function fileOverBound(name: string, size: number): string | undefined {
  const spelled = base64Length(size);
  if (spelled <= GATEWAY_BODY_BYTES) return undefined;
  return `"${name}" is ${String(mebibytes(size))} MiB, ${String(mebibytes(spelled))} MiB as base64, and the gateway takes ${String(mebibytes(GATEWAY_BODY_BYTES))}`;
}
