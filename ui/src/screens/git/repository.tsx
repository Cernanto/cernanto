// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ExternalLink } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { PLANE_ADDRESS, plane, unwrap, wordsOf } from '../../api/plane.js';
import { keys, useGitAsks, useGitRemote, useGitStatus } from '../../api/queries.js';
import { AskCard } from '../../components/ask.js';
import { Button, cx, ErrorLine, Field, Moment, Sheet } from '../../components/ui.js';
import * as gateway from '../../gateway/sdk.gen.js';
import type {
  GitCloneResult,
  GitDisconnected,
  GitLsRemoteResult,
  GitRemote,
} from '../../gateway/types.gen.js';
import {
  addressCarriesLogin,
  callRoot,
  intervalWords,
  loginWays,
  providerPage,
  shortCommit,
  standsOn,
} from '../../model/git.js';
import { isPlayground, planeWhere } from '../../model/plane.js';
import { NAMESPACE } from '../../state/namespace.js';
import { usePlane } from '../../state/plane.js';
import { CopyButton } from '../agent/trace/body.js';
import { useGitAct } from './act.js';
import type { ActState } from './act.js';

// The Repository part of Settings: where the connection of a namespace
// to a git repository is looked after, with its login and its
// disconnect. The clone itself is the Git screen's, which a namespace
// with no repository shows in the place of its changes.

/** A named line of the part. */
function Line({
  name,
  tall = false,
  children,
}: {
  name: string;
  tall?: boolean;
  children: ReactNode;
}): ReactNode {
  return (
    <div
      className={cx(
        'flex min-h-10 flex-wrap gap-x-4 gap-y-1 border-b py-2 text-[13px] last:border-b-0',
        tall ? 'items-start' : 'items-center',
      )}
    >
      <span className={cx('w-40 shrink-0 text-ink-muted', tall && 'pt-1.5')}>{name}</span>
      <div className="min-w-0 flex-1 text-ink">{children}</div>
    </div>
  );
}

/** What an act told and how it ended, under the button that made it. A
 * refusal that ends with a key, the plane's public half for an ssh
 * address, shows the key on a line of its own with its Copy. */
export function ActLines({ state }: { state: ActState }): ReactNode {
  if (state.running === undefined && state.lines.length === 0 && state.trouble === undefined) {
    return null;
  }
  const words = state.trouble ?? '';
  const last = words.split('\n').at(-1) ?? '';
  const key = /^(ssh-|ecdsa-)/.test(last) ? last : undefined;
  const steps = key === undefined ? words : words.slice(0, words.length - last.length).trimEnd();
  return (
    <div className="flex flex-col gap-1.5 text-[13px]">
      {state.lines.length > 0 && (
        <pre className="mono overflow-x-auto rounded-md bg-sunken px-3 py-2 text-xs whitespace-pre-wrap text-ink-secondary">
          {state.lines.join('\n')}
        </pre>
      )}
      {state.running !== undefined && (
        <p className="text-ink-muted" role="status">
          {state.running}…
        </p>
      )}
      {state.trouble !== undefined && (
        <ErrorLine className="break-words whitespace-pre-wrap">{steps}</ErrorLine>
      )}
      {key !== undefined && (
        <div className="flex items-center gap-2 rounded-md bg-sunken p-3">
          <code className="mono min-w-0 flex-1 text-xs break-all text-ink">{key}</code>
          <CopyButton text={key} label="Copy the key" />
        </div>
      )}
    </div>
  );
}

/** The asks of a login that is being given: the plane's own card for
 * each, answered where it stands. They are the providers' asks, of the
 * platform's namespace, for this namespace's account or for the app a
 * sign-in takes once. */
function LoginAsks({
  watching,
  callId,
}: {
  watching: boolean;
  /** The call of the act that is being made. */
  callId: string | undefined;
}): ReactNode {
  const asks = useGitAsks(watching);
  // An ask is shown while an act waits for it, and no longer: one that
  // a stopped act left behind is listed still, and is nobody's here.
  if (!watching) return null;
  const act = callId === undefined ? undefined : callRoot(callId);
  // An account has one ask at a time, whoever raised it: an act that
  // needs the login of an account which is asked for already waits on
  // that ask. So the asks shown are those of the namespace's own
  // accounts, with what the act's own call raised beside them, the
  // app that a sign-in takes once among it.
  const own = (asks.data ?? []).filter(
    (ask) =>
      ask.name.startsWith(`${NAMESPACE}@`) ||
      !ask.name.includes('@') ||
      callRoot(ask.callId) === act,
  );
  if (own.length === 0) return null;
  return (
    <div className="mt-3 flex flex-col gap-3">
      {own.map((ask) => (
        <AskCard key={ask.id} ask={ask} />
      ))}
    </div>
  );
}

/** A tick with its words. */
function Tick({
  checked,
  onChange,
  disabled = false,
  children,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  children: ReactNode;
}): ReactNode {
  return (
    <label className={cx('flex items-center gap-2 text-[13px] text-ink', disabled && 'opacity-50')}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
        className="size-4 accent-[var(--color-accent)]"
      />
      {children}
    </label>
  );
}

/** Explain what automatic sync can overwrite before the user enables it. */
const MIRROR_WORDS =
  'This namespace will mirror the branch. Sync deletes agents removed from the repository, including their saved state. The next sync overwrites changes you make here.';

/** What the repository answered when the plane looked at it, for the
 * address that was asked about: its place, its branches, and the one
 * that is its own. */
interface Looked {
  address: string;
  place: string;
  branches: { name: string; commit: string }[];
  own?: string;
}

/** The word of the act that looks at a repository before a clone. */
const LOOKING = 'Looking at the repository';

/** A way of logging in, as its button says it. An ssh address has one
 * way, the plane's own key, which is no word of a provider. */
const KEY_WAY = { word: 'key', label: "Use the platform's key" };

/** The ways an address offers, the sign-ins of its host first. */
function waysOf(address: string): { word: string; label: string }[] {
  const ways = loginWays(address);
  if (ways.length === 0) return [KEY_WAY];
  return [
    ...ways.filter((one) => one.word !== 'token'),
    ...ways
      .filter((one) => one.word === 'token')
      .map((one) => ({ word: one.word, label: 'Use a token' })),
  ];
}

/** The word of a provider that a request names: none for a token and
 * for a key, which the address alone says. */
function providerOf(way: string | undefined): { provider?: string } {
  return way === undefined || way === 'token' || way === KEY_WAY.word ? {} : { provider: way };
}

/**
 * With no repository: what the Git screen shows of a namespace that has
 * none. At first it is one field, the repository's address. The plane
 * then looks at the repository: where it asks for a login, the login is
 * given there; and once the plane has read its branches, the branch is
 * chosen among them, the repository's own first, and Clone connects.
 */
export function Connect(): ReactNode {
  const act = useGitAct();
  const client = useQueryClient();
  const [address, setAddress] = useState('');
  const [looked, setLooked] = useState<Looked | undefined>(undefined);
  // The address that asked for a login which nobody was there to give.
  const [asks, setAsks] = useState<string | undefined>(undefined);
  const [way, setWay] = useState<string | undefined>(undefined);
  const [branch, setBranch] = useState('');
  const [sync, setSync] = useState(false);
  const [asking, setAsking] = useState(false);
  const typed = address.trim();
  const carries = addressCarriesLogin(address);
  const busy = act.state.running !== undefined;
  // A look changes nothing and may wait for a person: it is stopped at
  // the reader's word, and where the form is left while it waits.
  const looking = act.state.running === LOOKING;
  const leaving = useRef({ looking, stop: act.stop });
  leaving.current = { looking, stop: act.stop };
  useEffect(() => {
    const leave = (): void => {
      if (leaving.current.looking) leaving.current.stop();
    };
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, []);
  // What the plane read is of the address it was asked about: an address
  // that was changed since is looked at again.
  const read = looked?.address === typed ? looked : undefined;
  const asked = read === undefined && asks === typed;

  /** Looks at the repository: with no way, nobody is asked; with one,
   * the login is asked for that way, and waited for. */
  const look = async (by?: string): Promise<void> => {
    const found = await act.run<GitLsRemoteResult>(
      LOOKING,
      'ls-remote',
      { address: typed, ...providerOf(by), ...(by === undefined ? {} : { attended: true }) },
      by === undefined ? {} : { asks: true },
    );
    if (found === undefined) return;
    if (found.asksLogin === true) {
      setLooked(undefined);
      setAsks(typed);
      return;
    }
    setAsks(undefined);
    setLooked({
      address: typed,
      place: found.place,
      branches: found.branches,
      ...(found.branch === undefined ? {} : { own: found.branch }),
    });
    setBranch(found.branch ?? found.branches[0]?.name ?? '');
  };

  const clone = async (): Promise<void> => {
    const cloned = await act.run<GitCloneResult>(
      'Cloning',
      'clone',
      {
        address: typed,
        ...(branch === '' ? {} : { branch }),
        ...(sync ? { follow: true } : {}),
        ...providerOf(way),
        attended: true,
      },
      { asks: true },
    );
    if (cloned === undefined || !sync) return;
    try {
      unwrap(
        await gateway.gitRemoteSet({ client: plane, body: { sync: { policy: 'automated' } } }),
        'the sync policy',
      );
    } catch (error) {
      act.refuse(wordsOf(error));
    }
    void client.invalidateQueries({ queryKey: keys.git });
  };

  return (
    <>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (typed === '' || carries || busy || read !== undefined) return;
          void look();
        }}
      >
        <label className="flex flex-col gap-1 text-[13px] text-ink-secondary">
          Repository address
          <span className="flex gap-2">
            <Field
              value={address}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              className="mono"
              aria-label="The repository's address"
              onChange={(event) => {
                setAddress(event.target.value);
              }}
            />
            {read === undefined && (
              <Button look="main" type="submit" disabled={typed === '' || carries || busy}>
                Continue
              </Button>
            )}
          </span>
        </label>
        {carries && (
          <ErrorLine>
            Remove the credentials from the address. If you pasted a token here, revoke it with your
            provider. The platform will ask for your login separately and store it securely.
          </ErrorLine>
        )}
      </form>

      {asked && (
        <div className="mt-4 flex flex-col gap-2 text-[13px]">
          <p className="text-ink">Sign in to access this repository.</p>
          <span className="flex flex-wrap gap-2">
            {waysOf(address).map((one) => (
              <Button
                key={one.word}
                look="plain"
                disabled={busy}
                onClick={() => {
                  setWay(one.word);
                  void look(one.word);
                }}
              >
                {one.label}
              </Button>
            ))}
          </span>
        </div>
      )}

      {read !== undefined && (
        <form
          className="mt-4 flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (busy) return;
            if (sync) setAsking(true);
            else void clone();
          }}
        >
          {read.branches.length === 0 ? (
            <p className="text-[13px] text-ink">
              This repository is empty. Your first commit will add the agents in this namespace.
            </p>
          ) : (
            <label className="flex flex-col gap-1 text-[13px] text-ink-secondary">
              Branch
              <select
                value={branch}
                aria-label="The branch"
                onChange={(event) => {
                  setBranch(event.target.value);
                }}
                className="mono h-8 w-full rounded-md border border-line-strong bg-sunken px-2 text-[13px] text-ink focus:border-ink focus:outline-none"
              >
                {read.branches.map((one) => (
                  <option key={one.name} value={one.name}>
                    {one.name === read.own ? `${one.name} (default)` : one.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex items-start gap-2 text-[13px] text-ink">
            <input
              type="checkbox"
              checked={sync}
              onChange={(event) => {
                setSync(event.target.checked);
              }}
              className="mt-0.5 size-4 shrink-0 accent-[var(--color-accent)]"
            />
            <span>
              <span className="font-semibold">Keep in sync.</span> The platform automatically
              deploys each new commit on the branch. You can't commit from this namespace.
            </span>
          </label>
          <div>
            <Button look="main" type="submit" disabled={busy}>
              Clone
            </Button>
          </div>
        </form>
      )}

      <div className="mt-3 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <ActLines state={act.state} />
        </div>
        {looking && (
          <Button small look="quiet" onClick={act.stop}>
            Stop
          </Button>
        )}
      </div>
      <LoginAsks watching={busy} callId={act.state.callId} />
      <Sheet
        open={asking}
        onOpenChange={setAsking}
        title="Keep this namespace in sync?"
        description={MIRROR_WORDS}
        width={480}
      >
        <div className="flex justify-end gap-2">
          <Button
            look="quiet"
            onClick={() => {
              setAsking(false);
            }}
          >
            Not now
          </Button>
          <Button
            look="main"
            onClick={() => {
              setAsking(false);
              void clone();
            }}
          >
            Turn on
          </Button>
        </div>
      </Sheet>
    </>
  );
}

/** How a namespace that follows is kept in sync: the policy, how often
 * the plane looks, whether a sync may take the last agent out, and the
 * webhook's address. */
function Sync({ remote, onSet }: { remote: GitRemote; onSet: () => void }): ReactNode {
  const [minutes, setMinutes] = useState(String(Math.round((remote.sync?.interval ?? 180) / 60)));
  const [trouble, setTrouble] = useState<string | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  const automated = remote.sync?.policy === 'automated';
  useEffect(() => {
    setMinutes(String(Math.round((remote.sync?.interval ?? 180) / 60)));
  }, [remote.sync?.interval]);
  const set = (sync: { policy?: string; interval?: number; allowEmpty?: boolean }): void => {
    setTrouble(undefined);
    void gateway
      .gitRemoteSet({ client: plane, body: { sync } })
      .then((result) => {
        unwrap(result, 'the sync policy');
        onSet();
      })
      .catch((error: unknown) => {
        setTrouble(wordsOf(error));
      });
  };
  return (
    <>
      <Line name="Sync policy">
        <span className="flex gap-1.5">
          {(
            [
              ['none', 'Manual'],
              ['automated', 'Automatic'],
            ] as const
          ).map(([policy, word]) => (
            <Button
              key={policy}
              small
              look={(automated ? 'automated' : 'none') === policy ? 'plain' : 'quiet'}
              aria-pressed={(automated ? 'automated' : 'none') === policy}
              className={(automated ? 'automated' : 'none') === policy ? 'border-ink' : ''}
              onClick={() => {
                if (policy === 'automated' && !automated) setAsking(true);
                else if (policy === 'none' && automated) set({ policy });
              }}
            >
              {word}
            </Button>
          ))}
        </span>
      </Line>
      {automated && (
        <>
          <Line name="The platform looks">
            <form
              className="flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const every = Number(minutes);
                if (Number.isFinite(every) && every >= 0) set({ interval: Math.round(every * 60) });
              }}
            >
              every
              <Field
                value={minutes}
                inputMode="numeric"
                aria-label="Minutes between checks. Use 0 to disable the timer."
                className="w-16"
                onChange={(event) => {
                  setMinutes(event.target.value);
                }}
              />
              minutes
              <Button small look="quiet" type="submit">
                Set
              </Button>
              <span className="text-xs text-ink-muted">
                {intervalWords(remote.sync?.interval ?? 180)}
              </span>
            </form>
          </Line>
          <Line name="The last agent">
            <Tick
              checked={remote.sync?.allowEmpty === true}
              onChange={(next) => {
                set({ allowEmpty: next });
              }}
            >
              Allow sync to remove the last agent
            </Tick>
          </Line>
          {remote.webhook !== undefined && (
            <Line name="Webhook" tall>
              <div className="flex items-center gap-2 rounded-md bg-sunken p-2">
                <code className="mono min-w-0 flex-1 text-xs break-all text-ink">
                  {remote.webhook}
                </code>
                <CopyButton text={remote.webhook} label="Copy the address" />
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                Optional. Add this webhook to your provider's push events to sync immediately.
              </p>
            </Line>
          )}
        </>
      )}
      {trouble !== undefined && <ErrorLine className="mt-2">{trouble}</ErrorLine>}
      <Sheet
        open={asking}
        onOpenChange={setAsking}
        title="Keep this namespace in sync?"
        description={MIRROR_WORDS}
        width={480}
      >
        <div className="flex justify-end gap-2">
          <Button
            look="quiet"
            onClick={() => {
              setAsking(false);
            }}
          >
            Not now
          </Button>
          <Button
            look="main"
            onClick={() => {
              setAsking(false);
              set({ policy: 'automated' });
            }}
          >
            Turn on
          </Button>
        </div>
      </Sheet>
    </>
  );
}

/** Connected: the repository, what the commits carry, the login, how
 * the namespace is kept in sync, and Disconnect. */
function Connected({ remote }: { remote: GitRemote }): ReactNode {
  const client = useQueryClient();
  const status = useGitStatus();
  const act = useGitAct();
  const [standing] = usePlane();
  const careful = !isPlayground(standing);
  const [name, setName] = useState(remote.name ?? '');
  const [email, setEmail] = useState(remote.email ?? '');
  const [trouble, setTrouble] = useState<string | undefined>(undefined);
  const [leaving, setLeaving] = useState(false);
  const [typed, setTyped] = useState('');
  const refresh = (): void => {
    void client.invalidateQueries({ queryKey: keys.git });
  };
  const page = providerPage(remote);
  const busy = act.state.running !== undefined;
  const changed = name.trim() !== (remote.name ?? '') || email.trim() !== (remote.email ?? '');
  const undecided = status.data?.undecided;
  const deploying = status.data?.deploying ?? [];
  return (
    <>
      <Line name="Repository">
        <span className="mono text-xs break-all">{remote.place}</span>
        {page !== undefined && (
          <a
            href={page}
            target="_blank"
            rel="noreferrer noopener"
            className="ml-2 inline-flex items-center gap-1 text-accent-text underline underline-offset-2"
          >
            Open <ExternalLink size={12} />
          </a>
        )}
      </Line>
      <Line name="Address">
        <span className="mono text-xs break-all">{remote.address}</span>
      </Line>
      <Line name={remote.stands === undefined ? 'Branch' : 'Stands at'}>
        <span className="mono text-xs">{standsOn(remote)}</span>
        <span className="ml-2 text-ink-muted">
          {remote.level === undefined ? 'at no commit' : `at ${shortCommit(remote.level)}`}
        </span>
        <Link to="/git" className="ml-3 text-accent-text underline underline-offset-2">
          Open Git
        </Link>
      </Line>
      <Line name="This namespace">
        {remote.writes === false
          ? "follows the repository. It applies each commit in full or leaves it untouched. You can't commit from here."
          : 'pushes each commit to the repository immediately.'}
      </Line>
      {remote.writes !== false && (
        <Line name="Commit author" tall>
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setTrouble(undefined);
              void gateway
                .gitRemoteSet({
                  client: plane,
                  body: { name: name.trim(), email: email.trim() },
                })
                .then((result) => {
                  unwrap(result, 'the name and the email');
                  refresh();
                })
                .catch((error: unknown) => {
                  setTrouble(wordsOf(error));
                });
            }}
          >
            <Field
              value={name}
              aria-label="The name the commits carry"
              placeholder="Name"
              className="max-w-52"
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
            <Field
              value={email}
              aria-label="The email the commits carry"
              placeholder="Email"
              className="max-w-64"
              onChange={(event) => {
                setEmail(event.target.value);
              }}
            />
            <Button
              look="plain"
              type="submit"
              disabled={!changed || name.trim() === '' || email.trim() === ''}
            >
              Save
            </Button>
          </form>
          {remote.name === undefined && (
            <p className="mt-1 text-xs text-ink-muted">
              Set both the author name and email before committing.
            </p>
          )}
        </Line>
      )}
      <Line name="Login">
        <span>{remote.login?.line ?? (remote.provider === 'none' ? 'None is needed' : '-')}</span>
        {remote.provider !== 'none' && (
          <Button
            small
            look="quiet"
            className="ml-3"
            disabled={busy}
            onClick={() => {
              void act.run('Logging in again', 'remote/login', { attended: true }, { asks: true });
            }}
          >
            Log in again
          </Button>
        )}
      </Line>
      {remote.writes === false && <Sync remote={remote} onSet={refresh} />}
      {trouble !== undefined && <ErrorLine className="mt-2">{trouble}</ErrorLine>}
      <div className="mt-3">
        <ActLines state={act.state} />
      </div>
      <LoginAsks watching={busy} callId={act.state.callId} />
      <div className="mt-5 flex items-center gap-3">
        <Button
          look="danger"
          disabled={busy}
          onClick={() => {
            setTyped('');
            setLeaving(true);
          }}
        >
          Disconnect
        </Button>
        <span className="text-xs text-ink-muted">
          Disconnect the repository before deleting this namespace. Your agents will keep running.
        </span>
      </div>
      <Sheet
        open={leaving}
        onOpenChange={setLeaving}
        title={`Disconnect ${remote.place ?? 'the repository'}?`}
        description={`Disconnecting ${NAMESPACE} on ${planeWhere(standing, PLANE_ADDRESS)} removes its saved repository login. All agents keep running.`}
        width={500}
      >
        <div className="flex flex-col gap-3 text-[13px]">
          {undecided !== undefined && (
            <p>
              A commit of <Moment at={undecided.since} />,{' '}
              <span className="mono text-xs">{shortCommit(undecided.commit)}</span>, may still reach{' '}
              {undecided.branch} even after you disconnect.
            </p>
          )}
          {deploying.map((one) => (
            <p key={one.id}>
              A deployment from source started <Moment at={one.began} /> and hasn't reported a
              result. It may still deploy agents to this namespace.
            </p>
          ))}
          {remote.webhook !== undefined && (
            <p>The webhook will stop working. You can remove it at the provider.</p>
          )}
          {careful && (
            <label className="flex flex-col gap-1 text-ink-secondary">
              Type the namespace's name to confirm
              <Field
                autoFocus
                value={typed}
                placeholder={NAMESPACE}
                className="mono"
                onChange={(event) => {
                  setTyped(event.target.value);
                }}
              />
            </label>
          )}
          <div className="flex justify-end gap-2">
            <Button
              look="quiet"
              onClick={() => {
                setLeaving(false);
              }}
            >
              Keep it
            </Button>
            <Button
              look="danger"
              disabled={careful && typed !== NAMESPACE}
              onClick={() => {
                setLeaving(false);
                void act.run<GitDisconnected>(
                  'Disconnecting',
                  'remote',
                  { connection: remote.connection ?? '' },
                  { method: 'DELETE' },
                );
              }}
            >
              Disconnect
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}

/** The Repository part of Settings, of the page's namespace. */
export function Repository(): ReactNode {
  const remote = useGitRemote();
  return (
    <section className="max-w-[720px]">
      <h2 className="text-[17px] font-semibold text-ink">Repository</h2>
      <p className="mt-1 text-[13px] text-ink-muted">
        Git repository for {NAMESPACE}. Pull deploys committed packages without recompiling them.
        Commit saves the agents as they run here.
      </p>
      <div className="mt-4">
        {remote.isError && <ErrorLine>{wordsOf(remote.error)}</ErrorLine>}
        {remote.data === undefined ? (
          !remote.isError && <p className="text-[13px] text-ink-muted">…</p>
        ) : remote.data.connected ? (
          <Connected key={remote.data.connection} remote={remote.data} />
        ) : (
          <p className="text-[13px] text-ink">
            The namespace {NAMESPACE} has no repository.{' '}
            <Link to="/git" className="text-accent-text underline underline-offset-2">
              Connect a repository in Git
            </Link>
            .
          </p>
        )}
      </div>
    </section>
  );
}
