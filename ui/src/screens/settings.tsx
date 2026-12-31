// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { PLATFORM_NAMESPACE } from '@cernanto/package-format/browser';

import { currentServer, browserPlatform } from '../api/connection.js';
import { apiDocument } from '../api/transport.js';
import { PLANE_ADDRESS, PLANE_API, PLANE_ORIGIN, plane, unwrap, wordsOf } from '../api/plane.js';
import { settingsPart } from '../app/search.js';
import { PlatformMark } from '../app/platform-chooser.js';
import type { SettingsPart } from '../app/search.js';
import { useStanding } from '../app/standing.js';
import { keys, readPackageFile, useAgents, useAuth, useTokens } from '../api/queries.js';
import { PlaneKinds, PlaneNameField, WhatAKindDecides } from '../components/plane.js';
import {
  AgentName,
  Avatar,
  Button,
  cx,
  ErrorLine,
  Field,
  Moment,
  Sheet,
  Tag,
} from '../components/ui.js';
import * as gateway from '../gateway/sdk.gen.js';
import { wholeConfig } from '../model/namespaces.js';
import { usePlaneAgents } from '../model/plane-agents.js';
import { packageOf, SOURCE } from '../model/package.js';
import { isPlayground, ownMachine, planeLabel, planeWhere } from '../model/plane.js';
import { factMoment, tableMoment } from '../model/time.js';
import { ACTS_IN, ALL_NAMESPACES } from '../state/namespace.js';
import { useOtherPlanes, usePlane } from '../state/plane.js';
import { useClock, usePref } from '../state/prefs.js';
import { saveFile } from '../state/save.js';
import { useLook } from '../state/theme.js';
import { writeTar } from '../state/tar.js';
import { CopyButton } from './agent/trace/body.js';
import { Repository } from './git/repository.js';
import { Assistant, Decisions } from './settings/models.js';
import { Line, Part } from './settings/part.js';

// The two parts that gather what every agent holds go by the names the
// cli's verbs and an agent's Settings tab give those things, Config and
// Auth; what each lists is still a setting and an account.
const PARTS = [
  ['plane', 'This platform'],
  ['you', 'You'],
  ['assistant', 'Coding assistant'],
  ['decisions', 'Decisions'],
  ['tokens', 'Operator tokens'],
  ['settings', 'All config'],
  ['accounts', 'All auth'],
  ['repository', 'Repository'],
  ['export', 'Export'],
  ['planes', 'Other platforms'],
  ['about', 'About'],
] as const;
type PartName = (typeof PARTS)[number][0];

/** The part an address's word names: the two lists of everything go by the words the screen shows them under. */
const PART_OF_WORD: Record<SettingsPart, PartName> = {
  plane: 'plane',
  you: 'you',
  assistant: 'assistant',
  decisions: 'decisions',
  tokens: 'tokens',
  config: 'settings',
  auth: 'accounts',
  repository: 'repository',
  export: 'export',
  planes: 'planes',
  about: 'about',
};

/** The word an address names a part by. */
function wordOfPart(part: PartName): SettingsPart {
  if (part === 'settings') return 'config';
  if (part === 'accounts') return 'auth';
  return part;
}

/** Whether the page's namespace may have a repository: a namespace a
 * request can act in, and never the platform's own. */
const HAS_REPOSITORY = ACTS_IN !== undefined && ACTS_IN !== PLATFORM_NAMESPACE;

/** Which plane this is: its address, the kind the reader chose for it
 * and their own name for it, and the plane's own judgments. */
function ThisPlane(): ReactNode {
  const [standing] = usePlane();
  const shipped = useAgents();
  return (
    <Part
      title="This platform"
      words={
        browserPlatform?.description ??
        'Check the platform name and kind in the top bar before calling or deleting an agent. This browser remembers your choices for this address.'
      }
    >
      <Line name={browserPlatform?.addressLabel ?? 'Address'}>
        <span className="mono text-xs">{PLANE_ADDRESS}</span>
      </Line>
      <Line name="Kind" tall>
        <div className="flex flex-col gap-3 py-1">
          <PlaneKinds />
          {browserPlatform ? (
            <p className="text-xs text-ink-secondary">{browserPlatform.kindHint}</p>
          ) : (
            !standing.chosen && (
              <p className="text-xs text-ink-secondary">
                {ownMachine(PLANE_ADDRESS)
                  ? 'This address is on your machine, so the default is LOCAL.'
                  : 'This is a remote address. Until you choose a kind, the UI treats it as PRODUCTION.'}
              </p>
            )
          )}
          <WhatAKindDecides />
        </div>
      </Line>
      <Line name="Name" tall>
        <div className="flex flex-col gap-1.5 py-1">
          <PlaneNameField className="max-w-72" />
          <span className="text-xs text-ink-muted">
            {browserPlatform?.nameHint ??
              'Optional. Show this name in the top bar instead of the address.'}
          </span>
        </div>
      </Line>
      <h3 className="mt-8 mb-1 text-[13px] font-semibold text-ink">Platform health</h3>
      {shipped.isError && <ErrorLine>{wordsOf(shipped.error)}</ErrorLine>}
      {(shipped.data?.conditions ?? []).map((condition) => (
        <Line key={condition.type} name={condition.type.replace(/([a-z])([A-Z])/g, '$1 $2')}>
          <span
            className={cx(
              condition.status === 'True' ? 'text-ink-secondary' : 'font-semibold text-bad',
            )}
          >
            {condition.message}
          </span>
        </Line>
      ))}
    </Part>
  );
}

/** Who the reader is, and what this browser keeps for them. */
function You(): ReactNode {
  const [clock, setClock] = useClock();
  const [look, turnLook] = useLook();
  return (
    <Part
      title="You"
      words={
        browserPlatform
          ? browserPlatform.accessHint
          : currentServer
            ? 'Your operator token grants access to the selected platform.'
            : 'When you use the platform on this machine, you have operator access without a token.'
      }
    >
      <Line name={browserPlatform || currentServer ? 'Access' : 'Signed in as'}>
        {browserPlatform ? (
          browserPlatform.access
        ) : currentServer ? (
          'Operator token'
        ) : (
          <>
            The operator of this machine, <span className="mono text-xs">local</span>
          </>
        )}
      </Line>
      <Line name="Clock">
        <span className="flex gap-1.5">
          {(['local', 'utc'] as const).map((option) => (
            <Button
              key={option}
              small
              look={clock === option ? 'plain' : 'quiet'}
              aria-pressed={clock === option}
              className={clock === option ? 'border-ink' : ''}
              onClick={() => {
                setClock(option);
              }}
            >
              {option === 'local' ? 'Local time' : 'UTC'}
            </Button>
          ))}
        </span>
      </Line>
      <Line name="Look">
        <Button small onClick={turnLook}>
          {look === 'dark' ? 'Dark, turn to light' : 'Light, turn to dark'}
        </Button>
      </Line>
    </Part>
  );
}

/** The operators' tokens: each one's name and when it was made, a
 * button to revoke it, and a new one, shown once. */
function Tokens(): ReactNode {
  const client = useQueryClient();
  const tokens = useTokens();
  const [clock] = useClock();
  const [standing] = usePlane();
  const careful = !isPlayground(standing);
  const [name, setName] = useState('');
  const [minted, setMinted] = useState<{ name: string; token: string } | undefined>(undefined);
  const [revoking, setRevoking] = useState<string | undefined>(undefined);
  const [typed, setTyped] = useState('');
  const [trouble, setTrouble] = useState<string | undefined>(undefined);
  const refresh = (): Promise<void> => client.invalidateQueries({ queryKey: keys.tokens });
  const pressedAt = useStanding(revoking !== undefined);
  return (
    <Part
      title="Operator tokens"
      words="Requests from other machines need an operator token. Give each person and browser a separate named token so you can revoke one without affecting the others."
    >
      {tokens.isError && <ErrorLine>{wordsOf(tokens.error)}</ErrorLine>}
      {tokens.data !== undefined && tokens.data.length === 0 && (
        <p className="text-[13px] text-ink-muted">This platform has no operator tokens.</p>
      )}
      {(tokens.data ?? []).map((token) => (
        <div
          key={token.name}
          className="flex min-h-10 items-center gap-3 border-b py-2 text-[13px]"
        >
          <span className="mono min-w-0 flex-1 truncate text-ink">{token.name}</span>
          <span className="text-xs text-ink-muted">
            made <Moment at={token.createdAt}>{factMoment(token.createdAt, clock)}</Moment>
          </span>
          {token.revokedAt !== undefined ? (
            <span className="text-xs text-ink-muted">
              revoked <Moment at={token.revokedAt}>{factMoment(token.revokedAt, clock)}</Moment>
            </span>
          ) : (
            <Button
              small
              look="quiet"
              onClick={() => {
                setRevoking(token.name);
                setTyped('');
                setTrouble(undefined);
              }}
            >
              Revoke
            </Button>
          )}
        </div>
      ))}
      <form
        className="mt-4 flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setTrouble(undefined);
          void gateway
            .tokenCreate({ client: plane, body: { name: name.trim() } })
            .then((result) => {
              const made = unwrap(result, 'the token');
              setMinted({ name: made.name, token: made.token });
              setName('');
              return refresh();
            })
            .catch((error: unknown) => {
              setTrouble(wordsOf(error));
            });
        }}
      >
        <Field
          value={name}
          placeholder="Token name, e.g. dana-laptop"
          aria-label="The new token's name"
          className="mono max-w-72"
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        <Button look="plain" type="submit" disabled={name.trim() === ''}>
          New token
        </Button>
      </form>
      {trouble !== undefined && revoking === undefined && (
        <ErrorLine className="mt-2">{trouble}</ErrorLine>
      )}
      <Sheet
        open={minted !== undefined}
        onOpenChange={() => {
          setMinted(undefined);
        }}
        title={`Operator token ${minted?.name ?? ''}`}
        description="Copy this token now. The platform stores only its hash, so you won't see the token again."
        width={520}
      >
        <div className="flex items-center gap-2 rounded-md bg-sunken p-3">
          <code className="mono min-w-0 flex-1 text-xs break-all text-ink">{minted?.token}</code>
          <CopyButton text={minted?.token ?? ''} label="Copy the token" />
        </div>
        <p className="mt-3 text-[13px] text-ink-muted">
          To sign in with the CLI, run{' '}
          <code className="mono text-xs">
            cernanto login {PLANE_ORIGIN} --token &lt;the token&gt;
          </code>
          .
        </p>
      </Sheet>
      <Sheet
        open={revoking !== undefined}
        onOpenChange={() => {
          setRevoking(undefined);
        }}
        title={`Revoke ${revoking ?? ''}?`}
        description={`${planeWhere(standing, PLANE_ADDRESS)} will reject new requests using this token immediately. You can't undo this.`}
        width={460}
      >
        <div className="flex flex-col gap-3">
          {careful && (
            <label className="flex flex-col gap-1 text-[13px] text-ink-secondary">
              Type the token name to confirm
              <Field
                autoFocus
                value={typed}
                placeholder={revoking ?? ''}
                className="mono"
                onChange={(event) => {
                  setTyped(event.target.value);
                }}
              />
            </label>
          )}
          {trouble !== undefined && <ErrorLine>{trouble}</ErrorLine>}
          <div className="flex justify-end gap-2">
            <Button
              look="quiet"
              onClick={() => {
                setRevoking(undefined);
              }}
            >
              Keep it
            </Button>
            <Button
              look="danger"
              disabled={careful && typed !== revoking}
              onClick={() => {
                if (revoking === undefined) return;
                setTrouble(undefined);
                // The dialog may be closed, and opened on another token,
                // before the plane answers: the answer closes the dialog
                // it was pressed in and no other, and the tokens are
                // asked again either way.
                const still = pressedAt();
                void gateway
                  .tokenRevoke({ client: plane, path: { name: revoking } })
                  .then((result) => {
                    unwrap(result, 'the token');
                    if (still()) setRevoking(undefined);
                    return refresh();
                  })
                  .catch((error: unknown) => {
                    if (still()) setTrouble(wordsOf(error));
                  });
              }}
            >
              Revoke token
            </Button>
          </div>
        </div>
      </Sheet>
    </Part>
  );
}

/** The agents that hold settings, each a jump to that agent's Settings
 * tab, at Config. No value is kept here. */
function AllSettings(): ReactNode {
  const places = useQuery({
    queryKey: ['config-places'],
    queryFn: async () => {
      const answer = unwrap(await gateway.configList({ client: plane }), 'the settings');
      // The plane's listing answers the values too. Only the places and the names are kept.
      return Object.entries(wholeConfig(answer.configuration, ALL_NAMESPACES))
        .map(([place, mapping]) => ({
          place,
          names: typeof mapping === 'object' && mapping !== null ? Object.keys(mapping).sort() : [],
        }))
        .sort((a, b) => a.place.localeCompare(b.place));
    },
    staleTime: 15_000,
  });
  const planeAgents = usePlaneAgents();
  return (
    <Part
      title="All config"
      words="Select an agent to view or change its configuration in Settings."
    >
      {places.isError && <ErrorLine>{wordsOf(places.error)}</ErrorLine>}
      {places.data !== undefined && places.data.length === 0 && (
        <p className="text-[13px] text-ink-muted">No settings configured on this platform.</p>
      )}
      {(places.data ?? []).map(({ place, names }) => {
        const agentId = planeAgents.byId.has(place) ? place : place.replace(/\/tests$/, '');
        const known = planeAgents.byId.has(agentId);
        const inner = (
          <>
            <Avatar agentId={agentId} size={22} ground="var(--ground)" />
            <span className="mono min-w-0 shrink truncate text-xs text-ink">{place}</span>
            <span className="min-w-0 flex-1 truncate text-right text-xs text-ink-muted">
              {names.join(', ')}
            </span>
          </>
        );
        const className = 'flex h-10 items-center gap-3 border-b px-1 text-[13px] last:border-b-0';
        return known ? (
          <Link
            key={place}
            to="/agents/$"
            params={{ _splat: agentId }}
            search={{ tab: 'settings' }}
            hash="config"
            className={cx(className, 'hover:bg-hover')}
          >
            {inner}
          </Link>
        ) : (
          <div key={place} className={className}>
            {inner}
          </div>
        );
      })}
    </Part>
  );
}

/** Every agent's accounts in one list: the provider, who logged each in
 * and when, never a value. */
function AllAccounts(): ReactNode {
  const auth = useAuth();
  const [clock] = useClock();
  return (
    <Part
      title="All auth"
      words="Each agent has its own accounts. To remove a login, open that agent's Settings tab."
    >
      {auth.isError && <ErrorLine>{wordsOf(auth.error)}</ErrorLine>}
      {auth.data !== undefined && auth.data.accounts.length === 0 && (
        <p className="text-[13px] text-ink-muted">No agents are signed in.</p>
      )}
      {(auth.data?.accounts ?? []).map((account) => (
        <Link
          key={`${account.agent}:${account.name}`}
          to="/agents/$"
          params={{ _splat: account.agent }}
          search={{ tab: 'settings' }}
          hash="auth"
          className="flex min-h-10 items-center gap-3 border-b px-1 py-1.5 text-[13px] last:border-b-0 hover:bg-hover"
        >
          <Avatar agentId={account.agent} size={22} ground="var(--ground)" />
          <AgentName agentId={account.agent} className="w-56 shrink-0 text-left" />
          <span className="mono min-w-0 flex-1 truncate text-xs text-ink-secondary">
            {account.name} · {account.provider} · {account.kind}
          </span>
          {account.loggedInAt !== undefined && (
            <span className="shrink-0 text-xs text-ink-muted">
              <Moment at={account.loggedInAt}>{factMoment(account.loggedInAt, clock)}</Moment>
              {account.loggedInBy !== undefined && ` by ${account.loggedInBy}`}
            </span>
          )}
        </Link>
      ))}
    </Part>
  );
}

/** One archive of every source the plane runs, each at the path its id
 * names: a workspace ready for git. */
function ExportAll(): ReactNode {
  const planeAgents = usePlaneAgents();
  const shipped = useAgents();
  const [state, setState] = useState<{ done: number; of: number } | undefined>(undefined);
  const [trouble, setTrouble] = useState<string | undefined>(undefined);
  const own = planeAgents.agents.filter((agent) => !agent.platform && !agent.pair);
  return (
    <Part
      title="Export"
      words="Download a workspace archive with your agents' source files and the workspace marker. Each file uses its agent ID as the path. Extract the archive to run git init. Platform agents are excluded."
    >
      <div className="flex items-center gap-3">
        <Button
          look="plain"
          // Which package an agent runs is read from the plane's agents as shipped.
          disabled={state !== undefined || own.length === 0 || shipped.data === undefined}
          onClick={() => {
            setTrouble(undefined);
            setState({ done: 0, of: own.length });
            void (async () => {
              // The archive is every source or it is not made: one that
              // leaves an agent out reads as a whole one.
              const packages = own.map((agent) => ({
                id: agent.id,
                digest: packageOf(
                  agent,
                  (shipped.data?.versions ?? [])
                    .filter((entry) => entry.agentId === agent.id)
                    .sort((a, b) => b.version - a.version),
                ),
              }));
              const unnamed = packages.filter((entry) => entry.digest === undefined);
              if (unnamed.length > 0) {
                throw new Error(
                  `Nothing was saved. The platform didn't provide a package for ${unnamed.map((entry) => entry.id).join(', ')}.`,
                );
              }
              const entries: { name: string; text: string }[] = [
                { name: 'cernanto.json', text: '{ "version": 1 }\n' },
              ];
              let done = 0;
              for (const { id, digest } of packages) {
                if (digest === undefined) continue;
                entries.push({
                  name: `${id}.cern.md`,
                  text: await readPackageFile(digest, SOURCE),
                });
                done += 1;
                setState({ done, of: own.length });
              }
              saveFile('cernanto-sources.tar', writeTar(entries), 'application/x-tar');
            })()
              .catch((error: unknown) => {
                setTrouble(wordsOf(error));
              })
              .finally(() => {
                setState(undefined);
              });
          }}
        >
          {state === undefined
            ? `Export all sources (${String(own.length)})`
            : `Reading ${String(state.done)} of ${String(state.of)}…`}
        </Button>
        {trouble !== undefined ? (
          <ErrorLine>{trouble}</ErrorLine>
        ) : (
          shipped.data === undefined &&
          shipped.isError && <ErrorLine>{wordsOf(shipped.error)}</ErrorLine>
        )}
      </div>
      <p className="mt-3 text-xs text-ink-muted">
        If your agent uses other files, such as prompts, tables or API documents, export its package
        from the agent menu to include them.
      </p>
    </Part>
  );
}

/** Links to the other platforms this reader named, kept in this browser. */
function OtherPlanes(): ReactNode {
  const [planes, setPlanes] = useOtherPlanes();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const valid = name.trim() !== '' && /^https?:\/\/\S+$/i.test(address.trim());
  return (
    <Part
      title="Other platforms"
      words="Save platform names and addresses in this browser. Selecting a link opens that address in a new tab."
    >
      {planes.length === 0 && (
        <p className="text-[13px] text-ink-muted">No other platforms saved.</p>
      )}
      {planes.map((entry) => (
        <div key={entry.address} className="flex h-10 items-center gap-3 border-b text-[13px]">
          <a
            href={entry.address}
            target="_blank"
            rel="noreferrer noopener"
            className="min-w-0 flex-1 truncate font-medium text-ink hover:underline"
          >
            {entry.name}
          </a>
          <span className="mono min-w-0 shrink truncate text-xs text-ink-muted">
            {entry.address}
          </span>
          <Button
            small
            look="quiet"
            onClick={() => {
              setPlanes(planes.filter((other) => other.address !== entry.address));
            }}
          >
            Remove
          </Button>
        </div>
      ))}
      <form
        className="mt-4 flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          setPlanes([
            ...planes.filter((other) => other.address !== address.trim()),
            { name: name.trim(), address: address.trim() },
          ]);
          setName('');
          setAddress('');
        }}
      >
        <Field
          value={name}
          placeholder="Its name"
          aria-label="Platform name"
          className="max-w-44"
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        <Field
          value={address}
          placeholder="https://platform.example.com"
          aria-label="Platform address"
          className="mono max-w-80"
          onChange={(event) => {
            setAddress(event.target.value);
          }}
        />
        <Button type="submit" disabled={!valid}>
          Add
        </Button>
      </form>
    </Part>
  );
}

/** What this is, and where to read more. */
function About(): ReactNode {
  const planeAgents = usePlaneAgents();
  const [clock] = useClock();
  const guides: [string, string][] = [
    ['Writing agents', 'https://cernanto.com/docs/writing-agents'],
    ['How it works', 'https://cernanto.com/docs/how-it-works'],
    ['Running a platform', 'https://cernanto.com/docs/running-a-plane'],
  ];
  return (
    <Part title="About" words="This console uses the Cernanto platform API.">
      <Line name="Agents">
        {planeAgents.agents.filter((agent) => !agent.platform).length} user agents,{' '}
        {planeAgents.agents.filter((agent) => agent.platform).length} platform agents
      </Line>
      {planeAgents.usageSince !== undefined && (
        <Line name="Counting since">
          <Moment at={planeAgents.usageSince}>{tableMoment(planeAgents.usageSince, clock)}</Moment>
        </Line>
      )}
      <Line name="The API">
        <a
          href={apiDocument(PLANE_API)}
          target="_blank"
          rel="noreferrer noopener"
          className="text-accent-text underline underline-offset-2"
        >
          This platform's OpenAPI document
        </a>
      </Line>
      <Line name="Guides">
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          {guides.map(([word, address]) => (
            <a
              key={address}
              href={address}
              target="_blank"
              rel="noreferrer noopener"
              className="text-accent-text underline underline-offset-2"
            >
              {word}
            </a>
          ))}
        </span>
      </Line>
      <Line name="Keys">
        <span className="text-ink-secondary">
          <kbd className="mono text-xs">⌘K</kbd> or <kbd className="mono text-xs">Ctrl K</kbd> goes
          to an agent or a function · <kbd className="mono text-xs">/</kbd> filters the list ·{' '}
          <kbd className="mono text-xs">Esc</kbd> closes
        </span>
      </Line>
      <p className="mt-6 text-xs text-ink-muted">
        This UI uses React, TanStack Query and Router, Radix, Tailwind CSS, CodeMirror, Lucide and
        react-virtuoso under their respective open licenses. JetBrains Mono uses the SIL Open Font
        License 1.1. The npm, OpenAPI and MCP marks belong to their respective projects.
      </p>
    </Part>
  );
}

/** Settings: what belongs to the plane as a whole and to no one agent,
 * its parts listed at the left as a console lists them. */
export function Settings(): ReactNode {
  const [left, setLeft] = usePref<PartName>('settings.part', 'plane');
  const said = settingsPart(useParams({ strict: false }).part);
  const navigate = useNavigate();
  const named = said === undefined ? undefined : PART_OF_WORD[said];
  // THE ADDRESS NAMES THE PART THAT IS OPEN, so a part has a link of its
  // own: an address that names none is given the part that was left.
  const part: PartName =
    named !== undefined && (named !== 'repository' || HAS_REPOSITORY) ? named : left;
  useEffect(() => {
    if (named !== part) {
      void navigate({ to: '/settings/$part', params: { part: wordOfPart(part) }, replace: true });
      return;
    }
    if (left !== part) setLeft(part);
  }, [named, part, left, navigate, setLeft]);
  const [standing] = usePlane();
  return (
    <div className="flex min-h-0 min-w-0 flex-1 max-md:flex-col">
      <nav
        aria-label="Settings"
        className="flex w-56 shrink-0 flex-col gap-0.5 border-r bg-surface p-3 max-md:w-full max-md:flex-row max-md:overflow-x-auto max-md:border-r-0 max-md:border-b"
      >
        <h1 className="px-2 pt-1 pb-3 text-[17px] font-bold tracking-tight text-ink max-md:hidden">
          Settings
        </h1>
        {PARTS.filter(([name]) => name !== 'repository' || HAS_REPOSITORY).map(([name, word]) => (
          <button
            key={name}
            type="button"
            aria-current={part === name ? 'page' : undefined}
            onClick={() => {
              void navigate({
                to: '/settings/$part',
                params: { part: wordOfPart(name) },
                replace: true,
              });
            }}
            className={cx(
              'flex h-8 shrink-0 items-center rounded-md px-2 text-left text-[13px] whitespace-nowrap',
              part === name
                ? 'bg-chosen font-semibold text-ink'
                : 'text-ink-secondary hover:bg-hover',
            )}
          >
            {word}
          </button>
        ))}
        <span className="flex-1" />
        <div className="px-2 pt-3 text-xs text-ink-muted max-md:hidden">
          {planeLabel(standing, browserPlatform?.name ?? PLANE_ADDRESS)}{' '}
          {browserPlatform ? (
            <PlatformMark />
          ) : (
            <Tag filled={standing.kind === 'PRODUCTION'}>{standing.kind}</Tag>
          )}
        </div>
      </nav>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto px-8 py-7">
        {part === 'plane' && <ThisPlane />}
        {part === 'you' && <You />}
        {part === 'assistant' && <Assistant />}
        {part === 'decisions' && <Decisions />}
        {part === 'tokens' && <Tokens />}
        {part === 'settings' && <AllSettings />}
        {part === 'accounts' && <AllAccounts />}
        {part === 'repository' && HAS_REPOSITORY && <Repository />}
        {part === 'export' && <ExportAll />}
        {part === 'planes' && <OtherPlanes />}
        {part === 'about' && <About />}
      </div>
    </div>
  );
}
