// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { demoSession, simulator } from '../demo/session.js';
import { serverAddress } from '../model/plane.js';
import type { NotebookEmbed } from '../shared/notebook-embed.js';

declare const __CERNANTO_DEMO__: boolean;
// The website starts in the simulator. An installed console starts on the
// platform serving the document, including installations on a custom port.
export const hosted = typeof __CERNANTO_DEMO__ !== 'undefined' && __CERNANTO_DEMO__;
export const framed =
  hosted && typeof document !== 'undefined' && !!document.documentElement.dataset.notebookEmbed;
export const installedOrigin =
  !hosted && typeof window !== 'undefined' ? window.location.origin : undefined;
export const localServer = installedOrigin ?? 'http://127.0.0.1:7434';
export const gatewayPath = '/api/cernanto/api';
const key = 'cernanto.server-session';
interface Session {
  origin: string;
  worker: string;
  page: string;
}
function read(): Session | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return undefined;
    const record = JSON.parse(raw) as Session;
    if (
      typeof record.origin !== 'string' ||
      record.origin === installedOrigin ||
      serverAddress(record.origin) !== record.origin ||
      typeof record.worker !== 'string' ||
      typeof record.page !== 'string' ||
      !/^[0-9a-f-]{36}$/.test(record.worker) ||
      !/^[0-9a-f-]{36}$/.test(record.page) ||
      !record.page ||
      new URLSearchParams(location.search).get('live') !== record.page
    )
      return undefined;
    return record;
  } catch {
    return undefined;
  }
}
// A URL alone cannot select another platform. The matching session belongs
// to this tab and is created only after the platform accepts the token.
export const currentServer = framed ? undefined : read();
export const defaultPlatform = hosted ? simulator : undefined;
export const browserPlatform = currentServer ? undefined : defaultPlatform;
const workspace = hosted && browserPlatform ? demoSession().client : undefined;
export const embedded = framed && workspace?.view !== 'console';
export const embeddedMap = workspace?.view === 'map';
export const embeddedNotebook: NotebookEmbed | undefined = workspace?.excerpt;
export const keepContext = workspace?.keepContext;
export const resumeRun = workspace?.resumeRun;
export const publishRun = workspace?.publishRun;
export const workspaceNotice = workspace?.notice;
export const resetWorkspace = workspace?.reset;
export const resetMessage = workspace?.resetMessage;
export const serverStorage = (origin: string) =>
  origin === installedOrigin ? 'cernanto.' : 'cernanto.server.' + encodeURIComponent(origin) + '.';
export const storagePrefix = currentServer
  ? serverStorage(currentServer.origin)
  : (workspace?.prefix ?? 'cernanto.');
export const fileDatabase = storagePrefix + 'files' + (workspace?.suffix ?? '');
export const serverQuery = currentServer
  ? '&live=' + encodeURIComponent(currentServer.page)
  : (workspace?.query ?? '');

export function standaloneURL(place: string): string {
  return workspace?.standalone(place) ?? (place.startsWith('#') ? place : '#' + place);
}

function vault(session: Session) {
  return new SharedWorker(new URL('./server-session.worker.ts', import.meta.url), {
    name: 'cernanto-' + session.worker,
    type: 'module',
    extendedLifetime: true,
  } as WorkerOptions);
}
let active: SharedWorker | undefined;
function credential(worker: SharedWorker, origin: string, token?: string) {
  return new Promise<string | undefined>((resolve, reject) => {
    const channel = new MessageChannel();
    const failed = () => {
      clearTimeout(timer);
      channel.port1.close();
      worker.removeEventListener('error', failed);
      reject(new Error('This browser could not open the platform session.'));
    };
    const timer = setTimeout(failed, 5000);
    worker.addEventListener('error', failed, { once: true });
    channel.port1.onmessage = (event: MessageEvent<string | undefined>) => {
      clearTimeout(timer);
      channel.port1.close();
      worker.removeEventListener('error', failed);
      resolve(event.data);
    };
    worker.port.postMessage({ origin, token }, [channel.port2]);
  });
}
function forget() {
  if (currentServer) active?.port.postMessage({ origin: currentServer.origin, forget: true });
  sessionStorage.removeItem(key);
}
function switchPage(query: string) {
  // Recreate all query caches, streams, namespace bindings and editors together.
  // Never forward a draft, notebook command, or a deep link to the new server.
  history.replaceState(null, '', location.pathname + query);
  location.reload();
}
export function returnToDefault() {
  if (!defaultPlatform) return;
  forget();
  switchPage(defaultPlatform.home);
}
/** Return to ordinary same-origin access without sending the remote token. */
export function returnToInstalled() {
  if (!installedOrigin || !currentServer) return;
  forget();
  switchPage('');
}
function authorized(req: Request, origin: string, token: string): Promise<Response> {
  const url = new URL(req.url);
  if (url.origin !== origin || !url.pathname.startsWith(gatewayPath + '/v1/'))
    throw new Error('Invalid platform API destination.');
  const headers = new Headers(req.headers);
  headers.set('Authorization', 'Bearer ' + token);
  return globalThis.fetch(req, {
    headers,
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
  });
}
export async function connect(
  origin: string,
  token: string,
  signal: AbortSignal,
  remember: () => void,
) {
  if (framed) throw new Error('Open the standalone UI to connect to another platform.');
  if (
    origin === installedOrigin ||
    serverAddress(origin) !== origin ||
    !token.trim() ||
    /\s/.test(token.trim())
  )
    throw new Error('Enter the address and operator token for this platform.');
  if (!window.isSecureContext)
    throw new Error('Open this console on localhost or over HTTPS to connect to another platform.');
  if (typeof SharedWorker === 'undefined')
    throw new Error('Use a browser with shared worker support to connect.');
  const test = new Request(origin + gatewayPath + '/v1/namespaces', {
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  });
  const response = await authorized(test, origin, token.trim()).catch(() => {
    throw new Error(
      window.location.protocol === 'https:' && origin.startsWith('http:')
        ? 'Cannot reach the platform on this computer. Make sure it’s running and allow local network access if your browser asks. Safari blocks this connection. In Safari, run cernanto ui instead.'
        : 'Cannot reach this API. Check the address, browser network permission and the platform’s browser access policy.',
    );
  });
  if (response.status === 401 || response.status === 403)
    throw new Error('This platform refused access. Check the operator token.');
  if (!response.ok) throw new Error('This API answered HTTP ' + String(response.status) + '.');
  const listing = (await response.json().catch(() => null)) as { namespaces?: unknown } | null;
  if (
    !Array.isArray(listing?.namespaces) ||
    !listing.namespaces.some(
      (row: unknown) => !!row && typeof row === 'object' && 'name' in row && row.name === 'default',
    )
  )
    throw new Error('This address did not return a Cernanto namespace list.');
  signal.throwIfAborted();
  const next = { origin, worker: crypto.randomUUID(), page: crypto.randomUUID() };
  const worker = vault(next);
  if (!(await credential(worker, origin, token.trim())))
    throw new Error('Cannot keep this connection in the current tab.');
  if (signal.aborted) {
    worker.port.postMessage({ forget: true });
    return;
  }
  try {
    remember();
    sessionStorage.setItem(key, JSON.stringify(next));
  } catch {
    worker.port.postMessage({ forget: true });
    throw new Error(
      'This browser could not save the connection. Allow site storage and try again.',
    );
  }
  if (currentServer) active?.port.postMessage({ origin: currentServer.origin, forget: true });
  active = worker;
  switchPage('?live=' + next.page);
}
export async function liveRequest(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (!currentServer) throw new Error('No selected platform.');
  const req = new Request(input, init);
  const { origin } = currentServer;
  const token = await credential((active ??= vault(currentServer)), origin);
  if (!token)
    return Response.json(
      { error: { kind: 'terminal', message: 'Reconnect from the platform dropdown.' } },
      { status: 401 },
    );
  req.signal.throwIfAborted();
  const answer = await authorized(req, origin, token);
  if (answer.status === 401) active.port.postMessage({ origin, forget: true });
  return answer;
}
