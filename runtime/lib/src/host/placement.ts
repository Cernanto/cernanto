// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { isDeepStrictEqual } from 'node:util';
import { chownSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PlatformMachine } from '../kernel/facts.js';
import { linkFolder } from '../kernel/links.js';
import { HOST_AGENT, HOST_PORT } from '../kernel/seam.js';
import { readHolding, type Holding } from '../kernel/plane.js';
import { machineFacts, versionFolder, type MachineFacts } from './place.js';
import {
  asRoot,
  freshAttempt,
  runFolder,
  machineRule,
  ownIdentity,
  placeHostJob,
  privileged,
  type Installation,
} from './launch.js';
import { parseVersionFacts, type VersionFacts, type DerivedFacts } from './version.js';
import type { MaterializeAsk } from './prepare.js';
import type { Launch } from '../start.js';
import { askingAgain, PLANE_PATIENCE_MS } from './waiting.js';
import { ringServe } from './ring.js';

/**
 * `cernanto-agent` can start only the host job by ID. The plane assigns other agents to slots and the host
 * starts each copy from its record.
 */
export function hostJobAlone(agentId: string): void {
  if (agentId !== HOST_AGENT)
    throw new Error(
      `${agentId} must be started by the plane. Only ${HOST_AGENT} can start by ID. It starts other copies from their slot records.`,
    );
}

/** The facts of the host job's copy: the release's own package of it on
 * the port the seam names, the type the package's, no digest (the
 * materialize derives it from the release). */
export function hostJobFacts(release: Installation): VersionFacts {
  const held = release.host();
  if (held === undefined) throw new Error(`the release carries no package for ${HOST_AGENT}`);
  const type = held.type;
  if (type !== 'service' && type !== 'task' && type !== 'job' && type !== 'worker')
    throw new Error(`${HOST_AGENT} is a ${type}, which no launch runs`);
  return parseVersionFacts({ agentId: HOST_AGENT, port: HOST_PORT, version: 1, type });
}

/** The parent of the per-copy control files: the release's host job,
 * run with the launcher's privileges kept, in its own home; every
 * other version in the plane's root, the agents' user's. */
export function folderOf(
  machine: MachineFacts,
  release: Installation,
  facts: VersionFacts,
): string {
  const home = asRoot() && privileged(release, facts) ? machine.home : machine.root;
  return versionFolder(home, facts.agentId, facts.port);
}

/**
 * The launcher normally switches to the plane's user before it starts an agent. Apply the same
 * rule when someone runs `cernanto-agent` manually so user code never runs as root.
 */
function refuseRoot(facts: VersionFacts, release: Installation): void {
  if (asRoot() && !privileged(release, facts))
    throw new Error(
      `Refusing to run ${facts.agentId} as root. Start it as the plane's user through the launcher.`,
    );
}

export interface Slot {
  version: number;
  copy: number;
  attempt: string;
}
interface Target {
  layout: MaterializeAsk;
  slot?: Slot;
  placement?: Holding;
}

// Both a fresh launch and a restore must own the slot before issuing
// a grant. The child checks the same placement after preparation.
export async function placementFor(machine: MachineFacts, version: number, copy: number) {
  const placement = await askingAgain('the plane', PLANE_PATIENCE_MS, () =>
    readHolding(machine.store, version, copy),
  );
  if (placement === undefined)
    throw new Error(
      `no slot record stands for ${String(version)}/${String(copy)}: this copy has no place on the plane`,
    );
  const facts = parseVersionFacts(placement.record['launch']);
  if (facts.port !== version)
    throw new Error(
      `the slot record of ${String(version)} carries the facts of version ${String(facts.port)}`,
    );
  // The record must name this host: a launcher that stalled past the
  // slot's move would otherwise serve another host's copy from here.
  if (placement.holder.host !== machine.id)
    throw new Error(
      `the slot ${String(version)}/${String(copy)} is ${placement.holder.host}'s now, not this host's (${machine.id}); this copy does not serve`,
    );
  return { facts, placement };
}

async function held(
  release: Installation,
  machine: MachineFacts,
  { version, copy, attempt }: Slot,
) {
  const { facts, placement } = await placementFor(machine, version, copy);
  // Only resume() can exchange a saved attempt for its restored owner.
  // A cold start needs a matching reservation before any package code loads.
  const reservation = placement.process;
  if (reservation?.epoch !== placement.holder.epoch || !reservation.attempt)
    throw new Error('missing or stale reservation for ' + facts.agentId);
  if (reservation.attempt !== attempt)
    throw new Error(
      `the slot ${String(version)}/${String(copy)} runs the attempt ${reservation.attempt} now, not this copy's ${attempt}; this copy does not serve`,
    );
  refuseRoot(facts, release);

  return { facts, placement };
}

// The privilege decision precedes every read of the working folder.
export async function locate(release: Installation, slot?: Slot): Promise<Target> {
  const machine = machineFacts(release.folder);
  const assigned = slot ? await held(release, machine, slot) : undefined;
  const facts = assigned?.facts ?? hostJobFacts(release);
  const attempt = slot?.attempt ?? freshAttempt();
  const keepsPrivileges = asRoot() && privileged(release, facts);
  const layout = {
    release: release.folder,
    machine,
    facts,
    folder: runFolder(keepsPrivileges ? machine.home : machine.root, facts, attempt),
    attempt,
    keepsPrivileges,
  };
  return slot && assigned ? { layout, slot, placement: assigned.placement } : { layout };
}

// A restored process may be on a different host. Rebuild the same
// view at resume that a fresh launcher supplies at boot.
export function platformMachine(
  machine: MachineFacts,
  release: Pick<Installation, 'folder' | 'version'>,
): PlatformMachine {
  return {
    host: machine.id,
    root: machine.root,
    plane: machine.store.startsWith('file:') ? fileURLToPath(machine.store) : machine.root,
    node: dirname(process.execPath),
    release: { folder: release.folder, version: release.version },
    settings: machine.settings,
    ...(machine.everyHost === undefined ? {} : { everyHost: machine.everyHost }),
    ...(machine.leaseMs === undefined ? {} : { leaseMs: machine.leaseMs }),
  };
}

// Scaling changes the number of copies. Each still runs the same version.
function versionIdentity(facts: VersionFacts) {
  return { ...facts, copies: undefined };
}

// Preparation may take minutes. A process which lost the slot during
// that time must not evaluate even a module's top-level code.
export async function activate(
  release: Installation,
  target: Target,
  prepared: DerivedFacts,
): Promise<Launch> {
  const {
    layout: { machine, folder, facts },
    slot,
  } = target;
  const { attempt } = target.layout;
  let placement: Holding;
  if (slot) {
    const current = await held(release, machine, slot);
    const initial = target.placement;
    if (
      !initial ||
      current.placement.holder.epoch !== initial.holder.epoch ||
      current.placement.process?.attempt !== initial.process?.attempt ||
      current.placement.process?.launch !== initial.process?.launch ||
      !isDeepStrictEqual(versionIdentity(current.facts), versionIdentity(facts))
    )
      throw new Error('the copy changed during preparation: ' + facts.agentId);
    placement = current.placement;
  } else {
    placement = await askingAgain('the plane', PLANE_PATIENCE_MS, async () =>
      placeHostJob({ machine, release, facts, identity: await ownIdentity(), attempt }),
    );
  }
  const copy = slot?.copy ?? Number(placement.holder.slot.split('/')[1]);
  const versionDir = folderOf(machine, release, facts);
  mkdirSync(join(versionDir, 'control'), { recursive: true, mode: 0o700 });
  // Only the carrier and its linked modules execute in this process.
  const releaseAgents = [facts.agentId, ...Object.keys(prepared.composition)].filter((id) =>
    release.hasAgent(id),
  );
  linkSecrets(machine, folder, releaseAgents.includes(facts.agentId));
  const { agentId, port, life, lives, traces, moduleTraces, run } = facts;
  return {
    facts: {
      agentId,
      versionPort: port,
      storeUrl: machine.store,
      machine: platformMachine(machine, release),
      copy,
      host: placement.holder.host,
      attempt,
      holder: placement.holder,
      launch: placement.process?.launch,
      callAddress: machine.address,
      digest: prepared.digest,
      composition: prepared.composition,
      life,
      lives,
      traces,
      moduleTraces,
      releaseAgents,
    },
    workingDir: folder,
    versionDir,
    holding: () => readHolding(machine.store, port, copy),
    machineNow: () => platformMachine(machineFacts(release.folder), release),
    ...(run === undefined ? {} : { run }),
    ...(slot ? { traces: 'store' as const } : { beside: (call) => void ringServe(call, machine) }),
  };
}

/** The release's own agents read the plane's secrets (the operator
 * token among them) from their working folder: the folder is made when
 * it is not yet, so a token written later is read, and linked into the
 * process's folder. `own` says whether the agent is one of them. */
export function linkSecrets(machine: MachineFacts, folder: string, own: boolean): void {
  if (!own) return;
  // The plane's secrets are the host job's: in its home, root's on a
  // server, readable by the agents' group so the release's other agents
  // read them, never writable by an agent. The host job's process makes
  // the folder; a copy under the drop only links it.
  const secrets = join(machine.home, 'secrets');
  if (!existsSync(secrets)) {
    if (asRoot()) {
      mkdirSync(secrets, { recursive: true, mode: 0o750 });
      const user = machineRule(machine.root).user;
      if (user !== undefined) chownSync(secrets, 0, user.gid);
    } else if (machine.home === machine.root) {
      mkdirSync(secrets, { recursive: true, mode: 0o700 });
    }
  }
  linkFolder(secrets, join(folder, 'secrets'));
}
