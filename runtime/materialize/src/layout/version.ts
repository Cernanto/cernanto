// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The launcher prepares the version in a separate process. The child
// fetches the version's package and every module of its composition
// by digest from the packages agent, over the store, turns the
// package into a directory under `work/` with each module placed inside
// its node_modules, and answers what it derived. A version whose
// facts carry no package is one of the plane's first processes (the
// host job's bring-up set): the package and the composition are derived
// from the release's packages, and the package is read from the release
// itself. The packages agent is asked for anything the release does not carry,
// as the machine's own ask (without a calling agent or a token).

import { mkdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { readCernPackage, sha256DigestOf, writeCernPackage } from '@cernanto/package-format';
import { wallElapsedMs } from '@cernanto/runtime-lib/machine';
import { DEFAULT_SEAM, SEAM, deployedAgent, entryOfAgent } from '@cernanto/runtime-lib/serve';
import type { SeamFunction } from '@cernanto/runtime-lib/serve';

import type { DerivedFacts, VersionFacts } from '@cernanto/runtime-lib/host';
import { readPackage, type ReadPackage } from './manifest.js';
import { idsOfPackage, namespaceOfWholeId } from './ids.js';
import {
  composedModuleDir,
  deployedFacts,
  factsOfPackage,
  finishComposition,
  materializePackage,
  sourceOf,
} from './materialize-package.js';
import type { DependencyFacts, MaterializedPackage, PackageSource } from './materialize-package.js';
import { compositionOf } from './platform.js';
import { blobDigestOf } from '../release-agents.js';
import { releasePackageOf, releasePackages } from './release-packages.js';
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
interface MaterializeVersionAsk {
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
  /** The private launch folder: `work/agent` under it is where
   * `cernanto-agent` boots from. */
  workingDir: string;
  /** Reuse a lock's npm installation when a closure store is supplied.
   * Rewritten test folders install their own dependencies. */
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

// A privileged copy and both sides of a verification pair answer only
// their own calls. Standalone services expose the module they link.
export function answersModules(form: VersionFacts['form'], keepsPrivileges: boolean): boolean {
  return !keepsPrivileges && form !== 'test' && form !== 'tester';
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
  // Bootstrap discovers module implementors across the release. A test
  // or standalone form may name the same bytes under a different id.
  // An ordinary version already names each package and its exact digest.
  const release =
    facts.digest === undefined || facts.form !== undefined
      ? releasePackages(releaseDir)
      : undefined;
  const installed = (id: string) => (release ? release.get(id) : releasePackageOf(releaseDir, id));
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
    const seed = release?.get(agentId);
    if (!release || !seed) throw new Error(`This release has no package for ${agentId}.`);
    digest = blobDigestOf(seed);
    composition = compositionOf(agentId, release);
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
    if (manifest === null) throw new Error(`The plane has no package with digest ${digest}.`);
    const parts: Buffer[] = [];
    for (let index = 0; index < manifest.slices; index += 1) {
      const { data } = await askPackages(SEAM.packages.packageSlice, { digest, index });
      if (data === null) throw new Error(`Package ${digest} is missing slice ${String(index)}.`);
      parts.push(Buffer.from(data, 'base64'));
    }
    const bytes = Buffer.concat(parts);
    const hashed = sha256DigestOf(bytes);
    if (hashed !== digest)
      throw new Error(
        `Package ${digest} has an unexpected hash (${hashed}). The package slices are corrupt.`,
      );
    return bytes;
  };

  const loadPackage = async (id: string, pin: string): Promise<ReadPackage> => {
    const held = installed(id);
    if (held && blobDigestOf(held) === pin) return held.pkg;
    if (facts.form && release) {
      for (const other of release.values()) {
        if (blobDigestOf(other) === pin) return other.pkg;
      }
    }

    // The packages agent may need to boot without a peer. Recreate its
    // exact pinned archive from the release and verification record.
    if (bootingPackages && held) {
      const pkg = readCernPackage(held.bytes);
      const entry = await entryOfAgent(await planeRecords(), id);
      const stamp = entry?.digest === pin ? entry.verified : undefined;
      for (const verified of stamp ? [undefined, stamp] : [undefined]) {
        const provenance = { ...pkg.manifest.provenance };
        if (verified) provenance.verified = verified;
        else delete provenance.verified;
        const manifest = { ...pkg.manifest, provenance };
        for (const compilerHeaders of [true, false]) {
          const bytes = writeCernPackage({ ...pkg, manifest, compilerHeaders });
          if (sha256DigestOf(bytes) === pin) return readPackage(bytes);
        }
      }
    }
    return readPackage(await fetchBytes(pin));
  };

  // A module can be needed first as a dependency and then for placement.
  const fetched = new Map<string, Promise<PackageSource>>();
  const packageOf = (id: string, pin: string): Promise<PackageSource> => {
    let pending = fetched.get(pin);
    if (!pending) {
      pending = loadPackage(id, pin).then(sourceOf);
      fetched.set(pin, pending);
    }
    return pending;
  };
  /** The plane's records, read by this materialize's own road. A
   * VERSION WHOSE FACTS NAME ITS PACKAGE IS A COPY OF A PLANE THAT
   * STANDS, since its facts were read off that plane's record, so a
   * store that could not be opened is never taken for a plane that
   * holds nothing: every failure of the opening, like every failure of
   * a read after it, fails the materialize, which is asked again. What
   * the release carries of a dependency may not be what the plane
   * runs. */
  const planeRecords = async (): Promise<{
    read: (key: string) => Promise<{ value: string | null }>;
  }> => {
    const { openStore } = await machineRoad();
    return (await openStore()).records;
  };
  const factsOf = new Map<string, Promise<DependencyFacts | undefined>>();
  const dependencyFactsOf = async (id: string): Promise<DependencyFacts | undefined> => {
    const moduleDigest = composition[id];
    if (moduleDigest !== undefined) return factsOfPackage(await packageOf(id, moduleDigest));
    if (!bootsFromRelease) {
      const deployed = await deployedAgent(await planeRecords(), id, true);
      if (deployed) return deployedFacts(deployed.entry, deployed.contract);
    }
    const held = installed(id);
    return held && factsOfPackage(sourceOf(held.pkg));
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
  const common = { releaseDir, closures, namespace, dependency: dependencyFacts, seam, log: say };
  try {
    mkdirSync(workDir, { recursive: true });
    const ownPackage = await packageOf(agentId, digest);
    // The forms: the facts say which form the package takes. The tester
    // form is the package's tests as a task calling `testOf`; the test
    // form is the package itself with its mocks linked at every depth; a
    // module target's tester takes the test form as well, the mocks
    // applied to the tester's own composition. The standalone form is a
    // module's package as a service that links the module, which the
    // composition places like any module: under the id the agents record names
    // the module by, the launch's target, whatever name the package
    // itself carries.
    const own = await materializePackage({
      ...common,
      pkg: ownPackage,
      into: agentDir,
      form: facts.form,
      testOf: facts.testOf,
      target: facts.target,
    });
    const testForm =
      facts.form === 'test' || (facts.form === 'tester' && ownPackage.manifest.type === 'module');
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
    // Fill results in placement order even when installers finish out of order.
    const placed: [string, MaterializedPackage][] = [];
    const queue = [...placements.entries()];
    // A failed placement cannot release the folder while another
    // installer still writes to it. Stop assigning work and join all
    // the started workers, under the same preparation deadline.
    const results = await Promise.allSettled(
      Array.from({ length: Math.min(atOnce, queue.length) }, async () => {
        for (;;) {
          const nextOne = queue.shift();
          if (nextOne === undefined) return;
          const [index, [moduleId, digest]] = nextOne;
          try {
            const module = await materializePackage({
              ...common,
              pkg: await packageOf(moduleId, digest),
              into: composedModuleDir(own.dir, moduleId),
              composed: true,
            });
            placed[index] = [moduleId, module];
          } catch (error) {
            queue.length = 0;
            throw error;
          }
        }
      }),
    );
    for (const result of results) if (result.status === 'rejected') throw result.reason;
    const modules = Object.fromEntries(placed);
    if (mockedIds.size > 0) {
      await applyTestForm({
        pkg: ownPackage,
        packages: { [agentId]: own, ...modules },
        namespace,
        dependency: dependencyFacts,
        log: say,
      });
    }
    const pins = answersModules(facts.form, ask.keepsPrivileges === true) ? composition : {};
    finishComposition(own, modules, pins);
    if (placed.length > 0) say(`composed ${String(placed.length)} modules`);
    say(`ready: ${agentId} at ${own.dir}`);
    return bootsFromRelease ? { digest, composition } : undefined;
  } finally {
    // Release the store used by this preparation. A serving copy opens its own.
    if (road !== undefined) await road.putDownStore().catch(() => undefined);
  }
}
