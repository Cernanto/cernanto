// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The materialize of a version, in the process that will serve it:
// `cernanto-agent` runs this once in the version's working folder before
// it serves, handed the version's facts and the plane's place. It
// fetches the version's package and every module of its composition
// by digest from the packages agent, over the store, turns the
// package into a directory under `work/` with each module placed inside
// its node_modules, and answers what it derived. A version whose
// facts carry no package is one of the plane's first processes (the
// host job's bring-up set): the package and the composition are derived
// from the release's packages, and the package is read from the release
// itself. The packages agent is asked for anything the release does not carry,
// as the machine's own ask (without a calling agent or a token).

import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { readCernPackage, sha256DigestOf, writeCernPackage } from '@cernanto/package-format';
import { wallElapsedMs } from '@cernanto/runtime-lib/machine';
import { DEFAULT_SEAM, SEAM, deployedAgent, entryOfAgent } from '@cernanto/runtime-lib/serve';
import type { AgentEntry, SeamFunction } from '@cernanto/runtime-lib/serve';

import type { DerivedFacts, VersionFacts } from '../version.js';
import { readPackage } from './manifest.js';
import { idsOfPackage, namespaceOfWholeId } from './ids.js';
import {
  composedModuleDir,
  deployedFacts,
  factsOfPackage,
  finishComposition,
  materializePackage,
} from './materialize-package.js';
import type { DependencyFacts } from './materialize-package.js';
import { blobDigestOf, compositionOf } from './platform.js';
import { releasePackages } from './release-packages.js';
import { applyTestForm } from './test-form.js';
import { RUNTIME_LIB_DIR } from '../release-layout.js';

type MachineRoad = {
  setProcessFacts: (facts: { storeUrl: string; callAddress?: string }) => void;
  machineCall: typeof import('@cernanto/runtime-lib/serve').machineCall;
  openStore: () => Promise<{
    records: { read: (key: string) => Promise<{ value: string | null }> };
  }>;
  putDownStore: () => Promise<void>;
};

/** What a version's materialize is asked. */
export interface MaterializeVersionAsk {
  /** The version's facts, as `cernanto-agent` reads them off the copy's
   * slot record, or as the release's own package gives them. */
  facts: VersionFacts;
  /** The plane's place: the store's road. */
  storeUrl: string;
  /** The address this machine's call servers bind, the host's private
   * address on a server (the loopback when absent): the store's answer
   * comes back there from whichever host's copy of the store took the
   * ask. */
  callAddress?: string | undefined;
  /** The release the version boots from. */
  releaseDir: string;
  /** The version's working folder: `work/agent` under it is where
   * `cernanto-agent` boots from. */
  workingDir: string;
  /** The machine's closure store: a lock's npm closure installed once
   * and linked into every version that carries the lock; nothing
   * installs in place. */
  closures?: string | undefined;
  /** Whether the copy keeps the machine's privileges: such a copy
   * answers its own functions alone, and none of the modules it links. */
  keepsPrivileges?: boolean | undefined;
  /** Where the materialize's lines go. */
  log?: ((line: string) => void) | undefined;
}

function pause(ms: number): Promise<void> {
  return new Promise<void>((done) => {
    setTimeout(done, ms);
  });
}

function transient(error: unknown): boolean {
  const kind = (error as { kind?: unknown }).kind;
  return kind === 'retryable' || kind === 'target-unavailable';
}

/** How long an ask of the packages agent runs before the materialize says
 * it is still waiting, and again every such while: the words a reader
 * of the copy's error stream sees when a boot takes long. */
const ASK_PATIENCE_MS = 20_000;

/**
 * The modules whose functions an agent answers beside its own: every
 * module placed in its version, whoever published it. A copy that
 * keeps the machine's privileges answers none: a linked function runs
 * its caller's arguments in the copy's process, and what that copy runs
 * it runs with the privileges kept. Neither does an agent of a
 * verification pair, a tester or a test form: the pair is the compile's
 * own for the moments of a verify, and nobody calls into it.
 * @param asked - The ids the modules are placed under, the version's
 *   form and whether the copy keeps its privileges.
 * @returns The ids of the modules answered, in the order placed.
 * @example answeredModules({ placed: ['billing/tax'], form: undefined, keepsPrivileges: false });
 */
export function answeredModules(asked: {
  placed: readonly string[];
  form: VersionFacts['form'];
  keepsPrivileges: boolean;
}): string[] {
  if (asked.keepsPrivileges || asked.form === 'test' || asked.form === 'tester') return [];
  return [...asked.placed];
}

/** Materializes a version into its working folder and answers what
 * it derived for a version that boots from the release (its
 * package and its composition), nothing for one whose facts name its
 * package. Throws in words when the package cannot be had or placed.
 * @example await materializeVersion({ facts, storeUrl, releaseDir, workingDir });
 */
export async function materializeVersion(
  ask: MaterializeVersionAsk,
): Promise<DerivedFacts | undefined> {
  const { facts, storeUrl, callAddress, releaseDir, workingDir, closures } = ask;
  const say = ask.log ?? ((): void => undefined);
  const workDir = join(workingDir, 'work');
  const agentDir = join(workDir, 'agent');
  let releaseIndex: ReturnType<typeof releasePackages> | undefined;
  const releasedPackages = (): ReturnType<typeof releasePackages> => {
    releaseIndex ??= releasePackages(releaseDir);
    return releaseIndex;
  };
  // The deployer's first processes boot before any entry exists, so their
  // facts name the agent alone and the rest is derived from the release's
  // packages: the release package's blob digest as the digest, the
  // release's module closure as the composition.
  const agentId = facts.agentId;
  const bootingPackages = agentId === SEAM.packages.packageManifest.agentId;
  // The copy is launched under its whole id, which names its namespace:
  // every package laid out for it is read there, a platform agent's
  // aside, and everything the launch and the records name is whole.
  const namespace = namespaceOfWholeId(agentId);
  const bootsFromRelease = facts.digest === undefined;
  let digest: string;
  let composition: Record<string, string>;
  if (facts.digest === undefined) {
    const seed = releasedPackages().get(agentId);
    if (seed === undefined) throw new Error(`the release carries no package for ${agentId}`);
    digest = blobDigestOf(seed);
    composition = compositionOf(agentId, releasedPackages());
    say(
      `seed: ${agentId} from the release, package ${digest.slice(0, 19)}..., ${String(Object.keys(composition).length)} modules`,
    );
  } else {
    digest = facts.digest;
    composition = facts.composition ?? {};
  }

  // The packages agent's road: a package the release does not carry is asked
  // of the packages agent over the store, by the seam's entries, with no
  // calling agent, over a road of this materialize's own (`cernanto-agent`'s
  // own connection opens in its agent's name once it serves); a
  // deployed dependency's facts are read off the agents record, the controller's
  // record, through the same store. The packages agent may not serve
  // yet (the plane's own processes boot together and the retries do the
  // ordering): a call to a target nobody serves fails as transient and
  // is asked again, for a while.
  let road: MachineRoad | undefined;
  const machineRoad = async (): Promise<MachineRoad> => {
    if (road === undefined) {
      const serve = join(releaseDir, RUNTIME_LIB_DIR, 'dist', 'serve.js');
      road = (await import(pathToFileURL(serve).href)) as MachineRoad;
      road.setProcessFacts({
        storeUrl,
        ...(callAddress === undefined ? {} : { callAddress }),
      });
    }
    return road;
  };
  const askPackages = async <Sends, Reads>(
    entry: SeamFunction<Sends, Reads>,
    sends: Sends,
  ): Promise<Reads> => {
    const { machineCall } = await machineRoad();
    const asked = `${entry.agentId}.${entry.function}`;
    if (bootingPackages) {
      // A live upgrade can fetch from the old copy. Cold boot cannot
      // wait for the controller to start the copy we are starting.
      const signal = AbortSignal.timeout(ASK_PATIENCE_MS);
      try {
        return (await machineCall(entry.agentId, entry.function, sends, {
          readyOnly: true,
          signal,
        })) as Reads;
      } catch (error) {
        if (!signal.aborted && !transient(error)) throw error;
        const pin = typeof sends === 'string' ? sends : (sends as { digest: string }).digest;
        throw new Error(
          `cannot boot ${agentId}: no ready peer supplied ${pin}. Restore the release carrying that exact package or start a peer that holds it.`,
          { cause: error },
        );
      }
    }
    for (let attempt = 1; ; attempt += 1) {
      const started = wallElapsedMs();
      const waiting = setInterval(() => {
        say(
          `${asked}: still waiting after ${String(Math.round((wallElapsedMs() - started) / 1000))} s (attempt ${String(attempt)})`,
        );
      }, ASK_PATIENCE_MS);
      try {
        return (await machineCall(entry.agentId, entry.function, sends)) as Reads;
      } catch (error) {
        if (attempt >= 30 || !transient(error)) throw error;
        say(`${asked}: ${error instanceof Error ? error.message : String(error)}; retrying`);
      } finally {
        clearInterval(waiting);
      }
      await pause(Math.min(2000 * attempt, 15_000));
    }
  };

  /** Reads one package's bytes from the packages agent, slice by slice, and
   * verifies them against the digest that names them. */
  const fetchBytes = async (digest: string): Promise<Buffer> => {
    const { manifest } = await askPackages(SEAM.packages.packageManifest, digest);
    if (manifest === null) throw new Error(`the plane holds no package ${digest}`);
    const parts: Buffer[] = [];
    for (let index = 0; index < manifest.slices; index += 1) {
      const { data } = await askPackages(SEAM.packages.packageSlice, { digest, index });
      if (data === null)
        throw new Error(`the package ${digest} is missing its slice ${String(index)}`);
      parts.push(Buffer.from(data, 'base64'));
    }
    const bytes = Buffer.concat(parts);
    const hashed = `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
    if (hashed !== digest)
      throw new Error(
        `the package read as ${digest} hashes to ${hashed}; the packages agent's slices are corrupt`,
      );
    return bytes;
  };

  /** A digest the release's own packages hold: read from the release,
   * so the platform's versions boot from the release with no
   * packages agent to ask. */
  const loadBytes = async (digest: string): Promise<Buffer> => {
    for (const held of releasedPackages().values())
      if (blobDigestOf(held) === digest) return held.bytes;
    if (!bootingPackages) return fetchBytes(digest);

    // Live verification can leave the plane pinned to a candidate
    // before stamping it, or to a different verification of the same
    // content. Reproduce only the precise blob named by the launch.
    const name =
      digest === facts.digest
        ? agentId
        : Object.keys(composition).find((id) => composition[id] === digest);
    const held = name === undefined ? undefined : releasedPackages().get(name);
    if (held !== undefined) {
      const pkg = readCernPackage(held.bytes);
      const entry = name === undefined ? undefined : await agentEntryOf(name);
      const stamp = entry?.digest === digest ? entry.verified : undefined;
      for (const verified of stamp ? [undefined, stamp] : [undefined]) {
        const provenance = { ...pkg.manifest.provenance };
        if (verified) provenance.verified = verified;
        else delete provenance.verified;
        const manifest = { ...pkg.manifest, provenance };
        for (const compilerHeaders of [true, false]) {
          const bytes = writeCernPackage({ ...pkg, manifest, compilerHeaders });
          if (sha256DigestOf(bytes) === digest) return bytes;
        }
      }
    }
    return fetchBytes(digest);
  };
  const fetched = new Map<string, Promise<Buffer>>();
  const bytesOf = (digest: string): Promise<Buffer> => {
    let pending = fetched.get(digest);
    if (pending === undefined) {
      pending = loadBytes(digest);
      fetched.set(digest, pending);
    }
    return pending;
  };
  const releasedFacts = (id: string): DependencyFacts | undefined => {
    const held = releasedPackages().get(id);
    return held === undefined ? undefined : factsOfPackage(held.pkg);
  };
  /** The plane's records, read by this materialize's own road. A
   * VERSION WHOSE FACTS NAME ITS PACKAGE IS A COPY OF A PLANE THAT
   * STANDS, since its facts were read off that plane's record, so a
   * store that could not be opened is never taken for a plane that
   * holds nothing: every failure of the opening, like every failure of
   * a read after it, fails the materialize, which is asked again. What
   * the release carries of a dependency may not be what the plane
   * runs, and a folder laid out from it would stand as current. */
  const planeRecords = async (): Promise<{
    read: (key: string) => Promise<{ value: string | null }>;
  }> => {
    const { openStore } = await machineRoad();
    return (await openStore()).records;
  };
  /** A deployed agent's entry, read off the agents record, the
   * controller's; nothing when the record names no entry of it. */
  const agentEntryOf = async (id: string): Promise<AgentEntry | undefined> =>
    entryOfAgent(await planeRecords(), id);
  /** A deployed dependency as the agents record keeps it: its entry,
   * with its type, its functions and its package, and the text of its
   * contract, which stands in the record beside the entry. Nobody is
   * asked for it, so the packages agent lays a version of its own out
   * at a cold start, when no copy of it serves. Nothing when the record
   * names no entry of it, and for that alone. */
  const deployedDependency = async (
    id: string,
  ): Promise<{ entry: AgentEntry; contract?: string } | undefined> =>
    deployedAgent(await planeRecords(), id, true);
  /** A dependency's facts: a composed module from its own package, a
   * deployed agent from the agents record's entries and its package's contract in
   * the packages agent, and, for the deployer's first processes that boot
   * before the agents record exists, a release agent from the release's
   * packages. */
  const factsOf = new Map<string, Promise<DependencyFacts | undefined>>();
  const dependencyFactsOf = async (id: string): Promise<DependencyFacts | undefined> => {
    const moduleDigest = composition[id];
    if (moduleDigest !== undefined) {
      const bytes = await bytesOf(moduleDigest);
      return factsOfPackage(readPackage(bytes));
    }
    if (bootsFromRelease) return releasedFacts(id);
    const deployed = await deployedDependency(id);
    if (deployed === undefined) return releasedFacts(id);
    return deployedFacts(deployed.entry, deployed.contract);
  };
  const dependencyFacts = (id: string): Promise<DependencyFacts | undefined> => {
    let found = factsOf.get(id);
    if (found === undefined) {
      found = dependencyFactsOf(id);
      factsOf.set(id, found);
    }
    return found;
  };
  const seam = { auth: DEFAULT_SEAM.auth.agent, loop: DEFAULT_SEAM.loop.module };
  /** Each placed module, by the id it is placed under: the digest the
   * composition names its package by, and the functions the package
   * itself lists as its calls. */
  const placedPackages = new Map<string, { digest: string; functions: readonly string[] }>();
  /** Materializes one digest into a directory by the runtime's one
   * road; a module placed inside the carrier runs on the carrier's
   * runtime, and is noted by the id it is placed under. Answers the
   * directory. */
  const materializeInto = async (
    digest: string,
    into: string,
    composed = false,
    placedAs?: string,
  ): Promise<string> => {
    say(`fetching ${digest.slice(0, 19)}...`);
    const tar = await bytesOf(digest);
    const materialized = await materializePackage({
      bytes: tar,
      into,
      releaseDir,
      closures,
      composed,
      namespace,
      dependency: dependencyFacts,
      seam,
      log: say,
    });
    say(
      `${digest.slice(0, 19)}... materialized as ${materialized.agentId} (${String(tar.length)} bytes)`,
    );
    if (placedAs !== undefined)
      placedPackages.set(placedAs, { digest, functions: materialized.functions ?? [] });
    return materialized.dir;
  };

  try {
    mkdirSync(workDir, { recursive: true });
    const ownBytes = await bytesOf(digest);
    const ownPackage = readPackage(ownBytes);
    // The forms: the facts say which form the package takes. The tester
    // form is the package's tests as a task calling `testOf`; the test
    // form is the package itself with its mocks linked at every depth; a
    // module target's tester takes the test form as well, the mocks
    // applied to the tester's own composition. The standalone form is a
    // module's package as a service that links the module, which the
    // composition places like any module: under the id the agents record names
    // the module by, the launch's target, whatever name the package
    // itself carries.
    let ownDir: string;
    let testForm = false;
    if (facts.form === 'standalone') {
      const standalone = await materializePackage({
        bytes: ownBytes,
        into: agentDir,
        releaseDir,
        closures,
        form: 'standalone',
        target: facts.target,
        namespace,
        dependency: dependencyFacts,
        seam,
        log: say,
      });
      say(`${agentId}: ${facts.target ?? ownPackage.manifest.name} by itself`);
      ownDir = standalone.dir;
    } else if (facts.form === 'tester') {
      const tester = await materializePackage({
        bytes: ownBytes,
        into: agentDir,
        releaseDir,
        closures,
        form: 'tester',
        testOf: facts.testOf,
        namespace,
        dependency: dependencyFacts,
        seam,
        log: say,
      });
      say(
        `${agentId}: the tester of ${tester.targetId}${tester.testOf === undefined ? '' : `, its tests calling ${tester.testOf}`}${tester.mocks.length === 0 ? '' : ` (mocks: ${tester.mocks.join(', ')})`}`,
      );
      ownDir = tester.dir;
      testForm = ownPackage.manifest.type === 'module' && tester.mocks.length > 0;
    } else if (facts.form === 'test') {
      ownDir = await materializeInto(digest, agentDir);
      testForm = true;
    } else {
      ownDir = await materializeInto(digest, agentDir);
    }
    // The mocks the tests list are ids the package wrote, and the
    // composition's keys are whole: held against each other whole.
    const ownIds = idsOfPackage(ownPackage.manifest.name, namespace);
    const mockedIds = new Set(
      testForm ? (ownPackage.manifest.tests?.mocks ?? []).map((mock) => ownIds.whole(mock.id)) : [],
    );
    // The modules are placed side by side, as many at a time as the
    // machine has processors (each placement is an npm install of the
    // module's closure, one process of its own).
    const atOnce = Math.max(2, availableParallelism());
    const placements: [string, string][] = [];
    for (const [moduleId, digest] of Object.entries(composition)) {
      if (mockedIds.has(moduleId)) {
        say(`${moduleId}: mocked by the tests, left out of the composition`);
        continue;
      }
      placements.push([moduleId, digest]);
    }
    const placedDirs = new Map<string, string>();
    const queue = [...placements];
    await Promise.all(
      Array.from({ length: Math.min(atOnce, queue.length) }, async () => {
        for (;;) {
          const nextOne = queue.shift();
          if (nextOne === undefined) return;
          const [moduleId, digest] = nextOne;
          placedDirs.set(
            moduleId,
            await materializeInto(digest, composedModuleDir(ownDir, moduleId), true, moduleId),
          );
        }
      }),
    );
    // The composition's own order, whatever order the placements ended in.
    const moduleDirs: Record<string, string> = {};
    for (const [moduleId] of placements) {
      const dir = placedDirs.get(moduleId);
      if (dir !== undefined) moduleDirs[moduleId] = dir;
    }
    if (testForm)
      await applyTestForm({
        pkg: ownPackage,
        dirs: { [agentId]: ownDir, ...moduleDirs },
        namespace,
        dependency: dependencyFacts,
        log: say,
      });
    const placed = Object.keys(moduleDirs);
    const answered = answeredModules({
      placed,
      form: facts.form,
      keepsPrivileges: ask.keepsPrivileges === true,
    });
    finishComposition(
      ownDir,
      placed,
      answered.flatMap((id) => {
        const module = placedPackages.get(id);
        return module === undefined
          ? []
          : [{ id, digest: module.digest, functions: module.functions }];
      }),
    );
    if (placed.length > 0) say(`composed ${String(placed.length)} modules`);
    say(`ready: ${agentId} at ${ownDir}`);
    return bootsFromRelease ? { digest, composition } : undefined;
  } finally {
    // The road is put down, not closed for good: `cernanto-agent` serves in
    // this same process next, over a connection of the agent's own.
    if (road !== undefined) await road.putDownStore().catch(() => undefined);
  }
}
