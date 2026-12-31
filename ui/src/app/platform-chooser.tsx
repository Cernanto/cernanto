// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { Check, Plus, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  connect,
  currentServer,
  browserPlatform,
  defaultPlatform,
  framed,
  resetMessage,
  installedOrigin,
  localServer,
  resetWorkspace,
  returnToDefault,
  returnToInstalled,
  serverStorage,
} from '../api/connection.js';
import { KindChoices } from '../components/plane.js';
import { Button, Field, IconButton, Tag } from '../components/ui.js';
import { ownMachine, planeOf, serverAddress, startingKind } from '../model/plane.js';
import type { PlaneKind } from '../model/plane.js';
import { CopyButton } from '../screens/agent/trace/body.js';
import { useOtherPlanes, usePlane } from '../state/plane.js';

export function PlatformMark(): ReactNode {
  if (!defaultPlatform) return null;
  return (
    <span className="shrink-0 rounded-[3px] bg-accent px-2 py-0.5 text-xs font-bold tracking-wider text-on-accent">
      {defaultPlatform.badge}
    </span>
  );
}

interface Server {
  origin: string;
  name: string;
  kind: PlaneKind;
}
function serverFor(origin: string, name = ''): Server {
  const host = new URL(origin).host;
  let saved: unknown;
  try {
    saved = JSON.parse(localStorage.getItem(serverStorage(origin) + 'plane') ?? 'null') as unknown;
  } catch {
    /* Storage may be disabled. */
  }
  const plane = planeOf(saved, host);
  return { origin, name: plane.name || name, kind: plane.kind };
}
const row =
  'flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-[13px] text-ink hover:bg-hover';
function Choice({
  checked,
  children,
  choose,
}: {
  checked: boolean;
  children: ReactNode;
  choose: () => void;
}): ReactNode {
  return (
    <button
      type="button"
      aria-current={checked ? 'true' : undefined}
      className={row}
      onClick={choose}
    >
      <span className="flex w-4 shrink-0 justify-center">{checked && <Check size={14} />}</span>
      {children}
    </button>
  );
}

function LocalDevSetup(): ReactNode {
  return (
    <>
      <div className="mono break-all text-ink-secondary">{localServer}</div>
      <div className="flex flex-col gap-1.5">
        <p className="font-semibold">Run in a terminal on this computer</p>
        <div className="overflow-hidden rounded-md border bg-sunken">
          {['npm install -g cernanto', 'cernanto dev', 'cernanto token create browser'].map(
            (command) => (
              <div
                key={command}
                className="flex items-center justify-between gap-2 border-b px-2.5 py-1 last:border-b-0"
              >
                <code className="mono">{command}</code>
                <CopyButton
                  text={command}
                  label={'Copy ' + command}
                  className="text-ink-secondary"
                  size={15}
                />
              </div>
            ),
          )}
        </div>
      </div>
    </>
  );
}

/** This form probes only the address confirmed here. The previous workspace
 * stays active until a successful authenticated read of the namespace list. */
function ConnectionForm({
  server,
  cancel,
}: {
  server: Server | null;
  cancel: () => void;
}): ReactNode {
  const [, save] = useOtherPlanes();
  const [address, setAddress] = useState(server?.origin ?? '');
  const [token, setToken] = useState('');
  const [name, setName] = useState(server?.name ?? '');
  const [chosen, setKind] = useState<PlaneKind | undefined>(server?.kind);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      request.current?.abort();
    },
    [],
  );
  const origin = serverAddress(address);
  const home = origin !== undefined && origin === installedOrigin;
  const localSetup = browserPlatform && server?.origin === localServer;
  const kind = chosen ?? startingKind(origin ? new URL(origin).host : '');
  const start = async () => {
    if (!origin || home || !token.trim() || busy) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    try {
      await connect(origin, token, controller.signal, () => {
        const label = name.trim();
        localStorage.setItem(
          serverStorage(origin) + 'plane',
          JSON.stringify({ name: label, kind }),
        );
        if (origin !== localServer)
          save((items) => [
            ...items.filter((item) => serverAddress(item.address) !== origin),
            { name: label || new URL(origin).host, address: origin },
          ]);
      });
    } catch (reason) {
      if (!controller.signal.aborted) {
        setBusy(false);
        setToken('');
        setError(reason instanceof Error ? reason.message : 'Could not connect to this platform.');
      }
    }
  };
  return (
    <form
      className="flex flex-col gap-3 border-t p-3.5 text-xs text-ink"
      onSubmit={(event) => {
        event.preventDefault();
        void start();
      }}
    >
      <h2 className="text-[14px] font-semibold">
        {server ? 'Connect to platform' : 'Add platform'}
      </h2>
      {localSetup ? (
        <LocalDevSetup />
      ) : server ? (
        <div className="mono break-all text-ink-secondary">{server.origin}</div>
      ) : (
        <>
          <label className="flex flex-col gap-1.5 font-semibold">
            Platform address
            <Field
              autoFocus
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              className="mono font-normal"
              value={address}
              disabled={busy}
              placeholder="127.0.0.1:7434 or https://cluster.example.com"
              onChange={(e) => {
                setAddress(e.target.value);
                setKind(undefined);
                setToken('');
                setError('');
              }}
            />
          </label>
          {address.trim() && !origin && (
            <p className="text-bad">
              Enter an HTTPS platform address or a local host and port. Leave out paths and
              credentials.
            </p>
          )}
          {home && (
            <p className="text-ink-secondary">
              This is the platform serving this UI. Select it in the list above.
            </p>
          )}
          <div className="flex flex-col gap-1.5">
            <span className="font-semibold">Kind</span>
            <KindChoices selected={kind} choose={setKind} />
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="font-semibold">
              Name <span className="font-normal text-ink-muted">· optional</span>
            </span>
            <Field
              value={name}
              disabled={busy}
              maxLength={40}
              placeholder="Such as my-laptop"
              onChange={(e) => {
                setName(e.target.value);
              }}
            />
          </label>
        </>
      )}
      <label className="flex flex-col gap-1.5 font-semibold">
        Operator token
        <Field
          type="password"
          autoFocus={!!server}
          autoComplete="off"
          spellCheck={false}
          value={token}
          disabled={busy || home}
          onChange={(e) => {
            setToken(e.target.value);
            setError('');
          }}
        />
      </label>
      {localSetup ? (
        <p className="leading-relaxed text-ink-muted">
          Paste only the token from the last command. It grants full operator access. Only the
          platform details are saved.
        </p>
      ) : (
        <p className="leading-relaxed text-ink-muted">
          Create a token on the target platform with{' '}
          <code className="mono">cernanto token create browser</code>. This grants full operator
          access. Only the platform details are saved.
        </p>
      )}
      {error && (
        <p className="leading-snug text-bad" role="alert">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button look="quiet" onClick={cancel}>
          Cancel
        </Button>
        <Button look="main" type="submit" disabled={busy || !origin || home || !token.trim()}>
          {busy ? 'Connecting…' : 'Connect'}
        </Button>
      </div>
    </form>
  );
}

export function PlatformChooser({
  children,
  close,
}: {
  children: ReactNode;
  close: () => void;
}): ReactNode {
  const [planes, save] = useOtherPlanes();
  const [plane] = usePlane();
  const [selection, select] = useState<Server | null | undefined>();
  const [filter, setFilter] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  if (browserPlatform && resetWorkspace && confirmReset) {
    return (
      <div className="flex w-[380px] max-w-[calc(100vw-24px)] flex-col gap-3 p-4">
        <h2 className="text-[14px] font-semibold text-ink">{browserPlatform.resetTitle}</h2>
        <p className="text-[13px] text-ink-secondary">{resetMessage}</p>
        <div className="flex justify-end gap-2">
          <Button
            autoFocus
            look="quiet"
            onClick={() => {
              if (framed) close();
              else setConfirmReset(false);
            }}
          >
            Cancel
          </Button>
          <Button look="danger" onClick={resetWorkspace}>
            {browserPlatform.resetLabel}
          </Button>
        </div>
      </div>
    );
  }
  // The installed platform is always reachable, including when using a
  // different API. The website instead offers the default local dev address.
  const selected = currentServer?.origin ?? installedOrigin;
  const local = ownMachine(new URL(localServer).host) ? 'Local dev' : '';
  const servers = new Map<string, Server>();
  servers.set(localServer, serverFor(localServer, local));
  for (const entry of planes) {
    const origin = serverAddress(entry.address);
    if (origin && origin !== installedOrigin) servers.set(origin, serverFor(origin, entry.name));
  }
  if (selected)
    servers.set(selected, {
      origin: selected,
      name: plane.name || (selected === localServer ? local : ''),
      kind: plane.kind,
    });
  const search = filter.trim().toLowerCase();
  return (
    <div className="flex max-h-[min(85vh,var(--radix-popover-content-available-height))] w-[380px] max-w-[calc(100vw-24px)] flex-col overflow-auto">
      <div className="shrink-0 p-1">
        {servers.size >= 9 && (
          <div className="p-1">
            <Field
              aria-label="Filter platforms"
              autoFocus
              value={filter}
              placeholder="Filter platforms"
              onChange={(event) => {
                setFilter(event.target.value);
              }}
            />
          </div>
        )}
        <div className="max-h-60 overflow-y-auto">
          {defaultPlatform && (
            <div className="flex">
              <Choice
                checked={!!browserPlatform}
                choose={browserPlatform ? close : returnToDefault}
              >
                <span className="flex-1">{defaultPlatform.name}</span>
                <PlatformMark />
              </Choice>
              {resetWorkspace && (
                <IconButton
                  label={defaultPlatform.resetLabel}
                  onClick={() => {
                    setConfirmReset(true);
                  }}
                >
                  <RotateCcw size={14} />
                </IconButton>
              )}
            </div>
          )}
          {!framed &&
            [...servers.values()]
              .filter(({ origin, name }) => (origin + ' ' + name).toLowerCase().includes(search))
              .map((server) => {
                const { origin, name, kind } = server;
                const current = origin === selected;
                const host = new URL(origin).host;
                return (
                  <div className="flex items-center" key={origin}>
                    <Choice
                      checked={current}
                      choose={() => {
                        if (origin !== installedOrigin) select(server);
                        else if (current) close();
                        else returnToInstalled();
                      }}
                    >
                      <span className="min-w-0 flex-1 truncate">{name || host}</span>
                      {name && name !== host && (
                        <span className="mono max-w-40 truncate text-[11px] text-ink-muted">
                          {host}
                        </span>
                      )}
                      <Tag filled={kind === 'PRODUCTION'}>{kind}</Tag>
                    </Choice>
                    {origin !== localServer && !current && (
                      <IconButton
                        label={'Forget ' + (name || host)}
                        onClick={() => {
                          if (selection?.origin === origin) select(undefined);
                          save((items) =>
                            items.filter((item) => serverAddress(item.address) !== origin),
                          );
                        }}
                      >
                        <X size={14} />
                      </IconButton>
                    )}
                  </div>
                );
              })}
        </div>
        <div className="mt-1 flex border-t pt-1">
          {framed ? (
            <a className={row} href="/ui" target="_blank" rel="noopener noreferrer">
              <Plus size={14} />
              Connect a platform in a new tab
            </a>
          ) : (
            <button
              type="button"
              className={row}
              onClick={() => {
                select(null);
              }}
            >
              <span className="flex w-4 shrink-0 justify-center">
                <Plus size={14} />
              </span>
              Add platform
            </button>
          )}
        </div>
      </div>
      {selection !== undefined ? (
        <ConnectionForm
          key={selection?.origin ?? 'new'}
          server={selection}
          cancel={() => {
            select(undefined);
          }}
        />
      ) : (
        !browserPlatform && <div className="border-t">{children}</div>
      )}
    </div>
  );
}
