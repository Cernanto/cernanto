// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// A .cern package becomes the directory a process boots from, by one
// road for every agent: the coding assistant's TypeScript stripped to JavaScript
// under `dist/`, the glue written beside it from the names the packages
// hold (the entry, the os module, the stubs of its dependencies, the
// binds of its interfaces, the assets module, the lane modules), the
// granted files under `assets/`, the exact npm closure installed from
// the package's lock and the release's runtime linked. The launcher
// marks the version ready after composition. Tester form materializes
// the package's tester from the same bytes: the tests it carries as a
// task with one function `run`, which runs them in a child of the call,
// a stub of the agent under test naming the id the tests call, the
// stubs of what the tests were granted, the tests' own npm closure. The
// plane launches a tester under a compile's own id on the target's
// package digest with the form named in its facts, so the tester is
// derived from the very bytes it certifies.

import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { linkFolder } from '@cernanto/runtime-lib/machine';
import { compatiblePins } from '@cernanto/runtime-lib/serve';
import type { AgentEntry, InterfaceStamp } from '@cernanto/runtime-lib/serve';

import { RUNTIME_LIB_DIR, zodOfRuntimeLib } from '../release-layout.js';

import { declaredSurfaceOf, functionsOf, wireFunctionsOf } from './declarations.js';
import type { WireFunctions } from './declarations.js';
import type { DeclaredSurface } from './declarations.js';
import {
  DEFINITION_FILE,
  mainModule,
  LINKED_FUNCTIONS_FILE,
  answersCalls,
  assetsModule,
  bindModule,
  composedPackageNameOf,
  entryModule,
  linkedFunctionsModule,
  linkedHolderFile,
  linkedHolderModule,
  linkedStubModule,
  linkedTableModule,
  osModule,
  refuseStubCollisions,
  standaloneEntryModule,
  stubFileName,
  suiteRunnerModule,
  testerTaskEntryModule,
  wireStubModule,
} from './glue.js';
import type { LinkedSurface } from './glue.js';
import { IN_THE_DEFAULT_NAMESPACE, idsOfPackage } from './ids.js';
import type { PackageIds } from './ids.js';
import { installClosure } from './install.js';
import {
  isLocalMcpServer,
  lanesOf,
  mcpModuleSource,
  openApiModuleSource,
  openApiServerLanesOf,
  openApiServerModuleSource,
} from './lanes.js';
import { loopBodyModule } from './loop.js';
import type { LoopUse } from './loop.js';
import { isLoopPackage, readPackage } from './manifest.js';
import type { AgentType, PackageTests, ReadPackage } from './manifest.js';
import { boundSource } from './inputs.js';
import { javaScriptNameOf } from './strip.js';

// One contract parse per package in this preparation. Keep the archive
// reader independent of TypeScript for release discovery.
export type PackageSource = ReadPackage & { surface: DeclaredSurface | undefined };
export function sourceOf(pkg: ReadPackage): PackageSource {
  return {
    ...pkg,
    surface: pkg.contract === undefined ? undefined : declaredSurfaceOf(pkg.contract),
  };
}

// What a dependency contributes to a stub. Tests can supply raw
// contracts, while the version resolver passes parsed declarations.
export interface DependencyFacts {
  surface?: DeclaredSurface | undefined;
  name: string;
  type: AgentType;
  functions: string[];
  contractHash?: string | undefined;
  /** The earlier contracts this one is compatible with, as the compile
   * judged them (a function added, nothing a consumer holds moved): a
   * consumer pinned to one of them binds this contract as it is. */
  contractCompatibleWith?: string[] | undefined;
  contract?: string | undefined;
  /** What the agent does, in the sentence its package carries: a loop
   * agent's model is handed it with the agent's tools. */
  description?: string | undefined;
}

/** A package's facts as a dependency. */
export function factsOfPackage(pkg: ReadPackage | PackageSource): DependencyFacts {
  const description = pkg.manifest.description;
  return {
    name: pkg.manifest.name,
    surface: 'surface' in pkg ? pkg.surface : undefined,
    type: pkg.manifest.type,
    functions: pkg.manifest.functions,
    contractHash: pkg.manifest.contractHash,
    contractCompatibleWith: pkg.manifest.contractCompatibleWith,
    contract: pkg.contract,
    ...(typeof description === 'string' && description !== '' ? { description } : {}),
  };
}

/** A deployed agent's facts from the agents record's entry for it and
 * its contract's text, which the record keeps beside the entry, else
 * none (a stub needs the functions alone; an interface's bind is
 * written from the contract);
 * and the earlier contracts the entry says it is compatible with, so a
 * consumer pinned to one of them binds it as it is, as the landing
 * admitted it. */
export function deployedFacts(entry: AgentEntry, contract: string | undefined): DependencyFacts {
  return {
    name: entry.agentId,
    surface: contract === undefined ? undefined : declaredSurfaceOf(contract),
    type: entry.type ?? 'service',
    functions: entry.functions ?? [],
    ...(contract === undefined
      ? {}
      : { contract, contractHash: createHash('sha256').update(contract).digest('hex') }),
    ...(entry.contractCompatibleWith === undefined || entry.contractCompatibleWith.length === 0
      ? {}
      : { contractCompatibleWith: entry.contractCompatibleWith }),
    ...(typeof entry.description === 'string' && entry.description !== ''
      ? { description: entry.description }
      : {}),
  };
}

/** Answers a dependency's facts by its agent id: the release's platform
 * packages, the store's deployed packages; undefined when none holds it. */
export type DependencyResolver = (agentId: string) => Promise<DependencyFacts | undefined>;

type MaterializePackageInput = ({ bytes: Buffer } | { pkg: PackageSource }) & {
  /** The directory to materialize into: written whole, a present one
   * replaced. It is a process's own folder: what a directory holds
   * depends on its dependencies' contracts as well as on the package,
   * which makes it unfit for a cache keyed by the package alone. */
  into: string;
  /** The release, for the runtime and zod links. */
  releaseDir: string;
  /** The machine's closure store, when the version may link its npm
   * closure instead of installing it in place (install.ts). */
  closures?: string | undefined;
  /** The package is a module placed inside a carrier's node_modules
   * (composedModuleDir): it runs on the carrier's runtime and gets no
   * links of its own. */
  composed?: boolean | undefined;
  /** The form: the package itself (absent); its tester, the tests it
   * carries as a task with one function `run`, derived from the same
   * bytes; or, for a module, its standalone agent, a service with no
   * function of its own that links the module and answers its
   * functions. */
  form?: 'test' | 'tester' | 'standalone' | undefined;
  /** For the tester: the id the tests call, the target's test form
   * served apart, or, for a module target, the id the tester links the
   * module under (the module's test-form entry, composed into the tester
   * under that id). Absent, the tests call the package's own id, and a
   * module target is linked under its own. */
  testOf?: string | undefined;
  /** For the standalone form: the id the agents record names the module by,
   * which the standalone agent links it under and is named after.
   * Absent, the name the package itself carries. */
  target?: string | undefined;
  /** The namespace of the copy the package is laid out for: the
   * package's ids are read in it, a platform agent's package aside,
   * whose namespace is the platform's. Absent, it is the namespace of
   * whoever names none. The ids a launch names (`testOf`, `target`) and
   * the ones the resolver is asked by are whole. */
  namespace?: string | undefined;
  dependency: DependencyResolver;
  /** The seam's agent the glue names: the auth agent a lane module
   * asks for its credentials. */
  seam: MaterializeSeam;
  log?: ((line: string) => void) | undefined;
};

/** The agents of the seam the materialize names in what it writes: the
 * auth agent a lane module asks for its credentials, and the module
 * that runs a loop, which a loop agent's body asks. */
interface MaterializeSeam {
  auth: string;
  loop: string;
}

export interface MaterializedPackage {
  dir: string;
  agentId: string;
  type: AgentType;
  packageDigest: string;
  functions: readonly string[];
  surface: DeclaredSurface | undefined;
  uses: readonly string[];
  stamps: readonly InterfaceStamp[];
}

/** A materialized tester: the task's id is the target's with the
 * suffix, the target and what the tests call named beside it. */
interface MaterializedTester extends MaterializedPackage {
  targetId: string;
  /** The id the tests call, when the target is served apart. */
  testOf?: string | undefined;
  /** The ids the tests replace with mocks, sorted. */
  mocks: string[];
}

/** The suffix a tester's id carries after the id of the agent it tests. */
const TESTER_SUFFIX = '-tester';

/** The tester's id for an agent: the agent's id with the suffix. */
function testerIdOf(agentId: string): string {
  return `${agentId}${TESTER_SUFFIX}`;
}

/** The suffix the id of a module's standalone agent carries after the
 * module's id. */
const STANDALONE_SUFFIX = '-standalone';

/** The id of a module's standalone agent: the module's id with the
 * suffix.
 * @param moduleId - The module's id.
 * @returns The standalone agent's id.
 * @example standaloneIdOf('billing/price-book'); // 'billing/price-book-standalone'
 */
export function standaloneIdOf(moduleId: string): string {
  return `${moduleId}${STANDALONE_SUFFIX}`;
}

/** A mocked contract's declared surface: read off its contract when
 * the facts carry one, else each of its functions as an async one. */
export function surfaceOf(facts: DependencyFacts): DeclaredSurface {
  return (
    facts.surface ??
    (facts.contract === undefined
      ? {
          functions: facts.functions.map((name) => ({
            name,
            async: true,
            parameters: [],
            secret: false,
          })),
          constants: [],
        }
      : declaredSurfaceOf(facts.contract))
  );
}

function testsOf(pkg: ReadPackage): PackageTests {
  return pkg.manifest.tests ?? { uses: [], npm: {}, mocks: [] };
}

function sortedUnique(ids: readonly string[]): string[] {
  return [...new Set(ids)].sort((a, b) => a.localeCompare(b));
}

function sha256Hex(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** The file a package's own name for it lands at under a folder: the
 * name read against the folder, and refused when it leads anywhere
 * but inside it.
 * @param folder - The folder the file is written into.
 * @param name - The name the package gave the file.
 * @returns The file's path under the folder.
 * @example insideOf(dist, 'lib/format.js');
 */
export function insideOf(folder: string, name: string): string {
  const file = resolve(folder, name);
  const from = relative(resolve(folder), file);
  if (from === '' || from === '..' || from.startsWith(`..${sep}`) || isAbsolute(from)) {
    throw new Error(
      `The package path ${JSON.stringify(name)} points outside the destination folder.`,
    );
  }
  return file;
}

function writeText(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function writeBytes(file: string, bytes: Buffer): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, bytes);
}

/** A dependency's facts, or a refusal in words naming what could not be written without them. */
export async function resolveFacts(
  resolve: DependencyResolver,
  agentId: string,
  reason: string,
): Promise<DependencyFacts> {
  const facts = await resolve(agentId);
  if (facts === undefined) {
    throw new Error(
      `${agentId} is not deployed and not in the release: ${reason} cannot be written without its contract`,
    );
  }
  if (facts.contract !== undefined && !facts.surface) {
    return { ...facts, surface: declaredSurfaceOf(facts.contract) };
  }
  return facts;
}

function writeSources(pkg: ReadPackage, dist: string, folder: 'code' | 'tests'): string[] {
  const suite: string[] = [];
  for (const [name, bytes] of Object.entries(pkg[folder])) {
    if (folder === 'tests' && name.includes('/') && !/^mocks\/[^/]+$/.test(name)) continue;
    const target = javaScriptNameOf(name);
    if (target === undefined) continue;
    if (!target.includes('/') && /\.test\.m?js$/.test(target)) suite.push(target);
    const file = insideOf(dist, target);
    if (target === name) writeBytes(file, bytes);
    else writeText(file, boundSource(bytes.toString('utf8'), name, target, pkg.manifest.name));
  }
  return suite.sort();
}

export interface DeclaredWire {
  functions: string[];
  byName: WireFunctions;
}

/** A contract read once into what the glue is written from. Without a
 * contract nothing is declared, and the functions are the ones its
 * asker hands in: a manifest's, or a dependency's facts'. */
export function declaredWireOf(
  contract: string | undefined,
  functionNames: string[] = [],
): DeclaredWire {
  return wireOf(contract === undefined ? undefined : declaredSurfaceOf(contract), functionNames);
}

function wireOf(surface: DeclaredSurface | undefined, functionNames: string[] = []): DeclaredWire {
  if (!surface) return { functions: functionNames, byName: {} };
  const byName = wireFunctionsOf(surface);
  return { functions: Object.keys(byName), byName };
}

type StubKind = 'linked' | 'bind' | 'wire';

/**
 * The stub a consumer imports for one dependency, written from the
 * dependency's facts: a module's linked stub and an interface's bind
 * from its contract, a wire stub from its functions. THE KIND IS THE
 * DEPENDENCY'S OWN TO SAY, as it stands when the consumer is laid out:
 * a consumer's package names the agents it uses and not their kinds,
 * so an agent that becomes a module is linked into its users with no
 * word of theirs changed. A caller hands `wiredAs` only to wire the
 * dependency as another kind than its own, as a mock's stand-in is
 * called and never linked; the bind's sha is the consumer's pin when
 * it has one, else the dependency's current hash. A bind and a wire stub
 * answer what they were written from beside the source, so whoever
 * needs the same contract's words reads it no second time. The id is
 * the one the consumer's package wrote: the dependency's facts are
 * asked by its whole id, and the stub hands the runtime that whole id.
 * Where the caller holds the whole id already (the id a launch names
 * for a tester's target), it hands it as `whole`, and no id is made
 * from the written one a second time.
 */
export async function dependencyStubSource(
  written: string,
  wiredAs: AgentType | undefined,
  contractHash: string | undefined,
  resolve: DependencyResolver,
  ids: PackageIds = IN_THE_DEFAULT_NAMESPACE,
  whole?: string,
): Promise<{ kind: StubKind; source: string; facts: DependencyFacts; declared?: DeclaredWire }> {
  const agentId = whole ?? ids.whole(written);
  const facts = await resolveFacts(resolve, agentId, `the stub of ${agentId}`);
  // Generate a stub against the pinned contract or one the compiler marked compatible with it.
  // If an incompatible contract replaced it, the consumer needs to be recompiled before we can
  // use that dependency.
  if (
    contractHash !== undefined &&
    facts.contractHash !== undefined &&
    contractHash !== facts.contractHash &&
    !(facts.contractCompatibleWith ?? []).includes(contractHash)
  ) {
    throw new Error(
      `The contract for ${agentId} changed since this package was compiled. The package pins ${contractHash.slice(0, 12)} and the plane serves ${facts.contractHash.slice(0, 12)}. Redeploy the agent that uses this contract to recompile it.`,
    );
  }
  const kind = wiredAs ?? facts.type;
  if (kind === 'module') {
    if (facts.contract === undefined) {
      throw new Error(
        `Cannot generate the linked module stub for ${agentId} without its contract.`,
      );
    }
    return {
      kind: 'linked',
      source: linkedStubModule(agentId, surfaceOf(facts)),
      facts,
    };
  }
  if (kind === 'interface') {
    if (facts.contract === undefined) {
      throw new Error(`Cannot generate the interface binding for ${agentId} without its contract.`);
    }
    const sha = contractHash ?? facts.contractHash ?? '';
    const declared = wireOf(surfaceOf(facts));
    return {
      kind: 'bind',
      source: bindModule(written, sha, declared.functions, declared.byName, {
        whole: agentId,
        namespace: ids.namespace,
        ...compatiblePins(sha, facts.contractHash, facts.contractCompatibleWith),
      }),
      facts,
      declared,
    };
  }
  if (kind === 'worker') {
    throw new Error(`${agentId} is a worker. Other agents can't use it as a dependency.`);
  }
  const declared = wireOf(facts.surface, facts.functions);
  return {
    kind: 'wire',
    source: wireStubModule(agentId, declared.functions, declared.byName),
    facts,
    declared,
  };
}

/** Writes one dependency's stub at `dist/agents/<stub>.js`, the file
 * named from the id the package wrote, which is the name its code
 * imports. */
async function writeDependencyStub(
  dist: string,
  written: string,
  wiredAs: AgentType | undefined,
  contractHash: string | undefined,
  resolve: DependencyResolver,
  ids: PackageIds = IN_THE_DEFAULT_NAMESPACE,
): Promise<{ kind: StubKind; facts: DependencyFacts; declared?: DeclaredWire }> {
  const stub = await dependencyStubSource(written, wiredAs, contractHash, resolve, ids);
  writeText(join(dist, 'agents', `${stubFileName(written)}.js`), stub.source);
  return {
    kind: stub.kind,
    facts: stub.facts,
    ...(stub.declared === undefined ? {} : { declared: stub.declared }),
  };
}

/**
 * Lays the composition's files every layout that runs carries from its
 * start: the table of the modules composed into the version, which
 * every interface's stub imports to bind an implementor linked beside
 * it, and, for an agent that answers calls, the linked functions its
 * entry answers beside its own. Both are empty until the version's
 * modules are placed and the composition is finished, and stay empty
 * where no module is placed. An agent's own layout, a standalone
 * agent's and a tester's all lay them here.
 * @param dist - The layout's `dist` folder.
 * @param type - The type the layout runs as: a tester runs as a task,
 *   a standalone agent as a service.
 * @example writeEmptyComposition(join(dir, 'dist'), 'task');
 */
function writeEmptyComposition(dist: string, type: AgentType): void {
  writeText(join(dist, 'linked.js'), linkedTableModule([]));
  if (answersCalls(type)) writeText(join(dist, LINKED_FUNCTIONS_FILE), linkedFunctionsModule([]));
}

/** Writes the glue the code imports: entry, os, stubs, binds, assets,
 * lanes. Answers the modules linked, by their whole ids, the ids the
 * package uses, as it wrote them, and each stub written for one of
 * them, with what it was written from. */
async function writeGlue(
  pkg: PackageSource,
  dist: string,
  resolve: DependencyResolver,
  seam: MaterializeSeam,
  ids: PackageIds,
  composed: boolean,
): Promise<{ uses: string[]; stubs: LoopUse[]; servesDocuments: boolean }> {
  const { manifest } = pkg;
  const stubs: LoopUse[] = [];
  const uses = Object.keys(manifest.uses).sort();
  // Every stub is a file named from its agent's id: two ids that read
  // as one file are refused before either is written.
  refuseStubCollisions(uses);
  const servers = openApiServerLanesOf(pkg).sort((a, b) =>
    a.module < b.module ? -1 : a.module > b.module ? 1 : 0,
  );
  const documents = servers.map((server) => server.module);
  if (new Set(documents).size !== documents.length)
    throw new Error(manifest.name + ' implements two documents with the same module name');
  const os = osModule(manifest.type, ids.namespace);
  if (os !== undefined) writeText(join(dist, 'os.js'), os);
  if (!composed && manifest.type !== 'interface') {
    const own = wireOf(pkg.surface);
    writeText(
      join(dist, DEFINITION_FILE),
      // A loop's entry revives nothing and spreads nothing: its body is
      // handed each call's one value as the wire carried it.
      entryModule(
        manifest.type,
        manifest.functions,
        own.byName,
        documents,
        isLoopPackage(manifest),
      ),
    );
    writeEmptyComposition(dist, manifest.type);
  }
  if (manifest.files.length > 0) writeText(join(dist, 'assets.js'), assetsModule(manifest.files));
  // What the auth agent's contract declares, read once: where a grant placed
  // its stub, what that stub was written from.
  let auth: DeclaredWire | undefined;
  for (const agentId of uses) {
    const use = manifest.uses[agentId];
    if (use === undefined) continue;
    const written = await writeDependencyStub(
      dist,
      agentId,
      undefined,
      use.contractHash,
      resolve,
      ids,
    );
    stubs.push({
      written: agentId,
      kind: written.kind,
      description: written.facts.description,
      contract: written.facts.contract,
      surface: written.facts.surface,
    });
    if (agentId === seam.auth) {
      auth = written.declared ?? wireOf(written.facts.surface, written.facts.functions);
    }
  }
  if (composed && stubs.some((stub) => stub.kind === 'bind')) {
    // node_modules/<module>/dist shares the carrier's one provider table.
    writeText(
      join(dist, 'linked.js'),
      "export { linked, conformance } from '../../../dist/linked.js';\n",
    );
  }
  const lanes = lanesOf(pkg);
  const authStub = stubFileName(seam.auth);
  // A remote server signs its account in through the auth agent, and so does a
  // secured api; a local server runs with the environment its command
  // carries.
  const needsAuth =
    lanes.openapi.some((lane) => lane.secured) ||
    lanes.mcp.some((lane) => !isLocalMcpServer(lane.server));
  // A lane module reaches the auth agent through the auth agent's stub:
  // written when a lane needs it and no grant already placed it.
  if (needsAuth && auth === undefined) {
    refuseStubCollisions([...uses, seam.auth]);
    const facts = await resolveFacts(
      resolve,
      seam.auth,
      "the auth agent's stub a lane module imports",
    );
    auth = wireOf(facts.surface, facts.functions);
    writeText(
      join(dist, 'agents', `${authStub}.js`),
      wireStubModule(seam.auth, auth.functions, auth.byName),
    );
    uses.push(seam.auth);
  }
  // A lane module hands its ladder the auth agent's word that an account was
  // accepted when the auth agent the plane serves declares it: the stub
  // exports what that contract declares, and a module imports no name
  // its stub lacks. Its calls of the stub are written from the
  // parameters that same contract declares.
  const authAgent = {
    stub: authStub,
    declared: auth?.byName,
    accepts: auth?.functions.includes('accepted') === true,
  };
  for (const lane of lanes.openapi) {
    writeText(join(dist, 'openapi', `${lane.module}.js`), openApiModuleSource(lane, authAgent));
  }
  // The server module of each implemented document, beside the client
  // lane modules: the copy's own road serves the document through it.
  for (const lane of servers) {
    writeText(
      join(dist, 'openapi', `${lane.module}.server.js`),
      openApiServerModuleSource(lane, manifest.functions),
    );
  }
  for (const lane of lanes.mcp) {
    writeText(join(dist, 'mcp', `${lane.module}.js`), mcpModuleSource(lane, authAgent));
  }
  return { uses, stubs, servesDocuments: documents.length > 0 };
}

/**
 * Writes the body of a loop agent at `dist/index.js`, where any other
 * package has its own code: the module that runs a loop is asked
 * through the stub the glue wrote for it, and each entry of the
 * `Uses:` line through its own. THE TOOLS ARE THE GRANTS OF THE `Uses:`
 * LINE: the module that runs a loop, which the package pins by its
 * type, is no entry of the body's table.
 */
function writeLoopBody(
  pkg: PackageSource,
  dist: string,
  stubs: readonly LoopUse[],
  seam: MaterializeSeam,
): void {
  const { manifest } = pkg;
  const module = stubs.find((stub) => stub.written === seam.loop);
  if (module === undefined || module.kind !== 'linked') {
    throw new Error(
      `${manifest.name} is a loop agent. Its package must pin ${seam.loop} as a module to run the loop.`,
    );
  }
  if (!module.surface) {
    throw new Error(`Cannot generate the loop agent's body without the contract for ${seam.loop}.`);
  }
  if (Object.keys(manifest.npm).length > 0 || Object.keys(manifest.openapi).length > 0) {
    throw new Error(
      `${manifest.name} is a loop agent. It has no code of its own to use npm packages or OpenAPI documents. Remove those grants.`,
    );
  }
  writeText(
    join(dist, 'index.js'),
    loopBodyModule(
      pkg,
      seam.loop,
      module.surface,
      stubs.filter((stub) => stub.written !== seam.loop),
    ),
  );
}

/**
 * Writes the tester's granted files: every `tests/assets/<path>` of the
 * package lands under the tester's `assets/` beside `dist/`, and
 * `dist/assets.js` names their paths, as an agent's own granted files
 * reach it (the tests import the module and read the files with the
 * fs subset a file grant turns on).
 */
function writeTesterAssets(pkg: ReadPackage, dir: string, dist: string): void {
  const paths: string[] = [];
  for (const [name, bytes] of Object.entries(pkg.tests)) {
    if (!name.startsWith('assets/')) continue;
    const path = name.slice('assets/'.length);
    if (path === '') continue;
    writeBytes(insideOf(join(dir, 'assets'), path), bytes);
    paths.push(path);
  }
  if (paths.length > 0) writeText(join(dist, 'assets.js'), assetsModule(paths));
}

/**
 * Writes the tester's glue: the tests under `dist/` beside the task's
 * entry (`run`), the suite runner the task spawns, the os module, the
 * stub of the target (a wire stub naming `testOf` for a served target,
 * the linked stub for a module) and the stubs of what the tests were
 * granted; the mocked ids as wire-shaped dependencies (the mocks do
 * their work inside the test form; the tests import their types
 * alone). Answers the tester's wiring and the ids the tests mock.
 */
async function writeTesterGlue(
  pkg: PackageSource,
  dist: string,
  resolve: DependencyResolver,
  testOf: string | undefined,
  ids: PackageIds,
): Promise<{ wiring: Wiring; mocks: string[] }> {
  const { manifest } = pkg;
  // The target as the package names it, which is what the tests import
  // its stub by, and its whole id, which is what the plane keeps it
  // under; `testOf` is the launch's own word, a whole id.
  const target = manifest.name;
  const wholeTarget = ids.whole(target);
  const tests = testsOf(pkg);
  const mocked = sortedUnique(tests.mocks.map((mock) => mock.id));
  // The id the tester's own composition links a module target under.
  const linkedAs = manifest.type === 'module' ? (testOf ?? wholeTarget) : wholeTarget;
  refuseStubCollisions([target, ...tests.uses, ...mocked]);
  const suite = writeSources(pkg, dist, 'tests');
  const os = osModule('task', ids.namespace);
  if (os !== undefined) writeText(join(dist, 'os.js'), os);
  writeText(join(dist, DEFINITION_FILE), entryModule('task', ['run']));
  writeEmptyComposition(dist, 'task');
  writeText(join(dist, 'index.js'), testerTaskEntryModule());
  writeText(join(dist, 'suite.js'), suiteRunnerModule(suite));
  const own = factsOfPackage(pkg);
  if (manifest.type === 'module') {
    // The tests import the module by its own stub name; the stub
    // links whatever id the composition places the module under.
    // `linkedAs` is whole already: the stub is written from it as it stands.
    const stub = await dependencyStubSource(
      linkedAs,
      'module',
      manifest.contractHash,
      () => Promise.resolve({ ...own, name: linkedAs }),
      ids,
      linkedAs,
    );
    writeText(join(dist, 'agents', `${stubFileName(target)}.js`), stub.source);
  } else {
    // The tests import the target by its own stub name and call
    // whatever id serves its test form.
    const declared = wireOf(pkg.surface);
    writeText(
      join(dist, 'agents', `${stubFileName(target)}.js`),
      wireStubModule(testOf ?? wholeTarget, manifest.functions, declared.byName),
    );
  }
  for (const id of sortedUnique(tests.uses)) {
    if (id === target) continue;
    await writeDependencyStub(dist, id, undefined, undefined, resolve, ids);
  }
  for (const id of mocked) {
    if (id === target || tests.uses.includes(id)) continue;
    const facts = await resolveFacts(resolve, ids.whole(id), `the stub of the mocked ${id}`);
    const pin = tests.mocks.find((mock) => mock.id === id)?.contractHash;
    await writeDependencyStub(
      dist,
      id,
      facts.type === 'interface' ? 'interface' : 'task',
      pin,
      () => Promise.resolve(facts),
      ids,
    );
  }
  const uses = sortedUnique([linkedAs, ...[...tests.uses, ...mocked].map((id) => ids.whole(id))]);
  return { wiring: { uses }, mocks: mocked };
}

// The test form reads uses. Bound calls read the pinned interface
// methods. The controller owns the remaining deployment metadata.
interface Wiring {
  uses: string[];
  implements?: Record<string, InterfaceStamp>;
}

function writeStandaloneGlue(dist: string, moduleId: string): Wiring {
  writeText(join(dist, DEFINITION_FILE), standaloneEntryModule());
  writeEmptyComposition(dist, 'service');
  return { uses: [moduleId] };
}

async function wiringOf(
  pkg: ReadPackage,
  uses: readonly string[],
  ids: PackageIds,
  dependency: DependencyResolver,
): Promise<Wiring> {
  const { manifest } = pkg;
  const stamps: InterfaceStamp[] = [];
  for (const entry of manifest.implements) {
    const { contractHash } = entry;
    if (typeof contractHash !== 'string') continue;
    if (entry.id.startsWith('openapi:')) {
      stamps.push({ id: entry.id, contractHash });
      continue;
    }
    const id = ids.whole(entry.id);
    const facts = await dependency(id);
    // Remember the interface surface while this version is current.
    // A later contract cannot attest to this provider's older methods.
    if (
      facts?.type === 'interface' &&
      facts.contract &&
      sha256Hex(Buffer.from(facts.contract)) === contractHash
    ) {
      stamps.push({ id, contractHash, methods: functionsOf(surfaceOf(facts)) });
    } else {
      stamps.push({ id, contractHash });
    }
  }
  return {
    uses: uses.map((id) => ids.whole(id)),
    ...(stamps.length === 0
      ? {}
      : { implements: Object.fromEntries(stamps.map((stamp) => [stamp.id, stamp])) }),
  };
}

/**
 * Materializes one package into the directory given, replacing what
 * was there, in the form asked: the package itself, its tester
 * (`form: 'tester'`), a task derived from the same bytes, or a
 * module's standalone agent (`form: 'standalone'`), a service that
 * links the module. Answers the directory; a failure mid-way removes
 * it, so a process boots from a whole directory or from none.
 */
export async function materializePackage(
  input: MaterializePackageInput & { form: 'tester' },
): Promise<MaterializedTester>;
export async function materializePackage(
  input: MaterializePackageInput,
): Promise<MaterializedPackage>;
export async function materializePackage(
  input: MaterializePackageInput,
): Promise<MaterializedPackage> {
  const log = input.log ?? ((): void => undefined);
  const pkg = 'pkg' in input ? input.pkg : sourceOf(readPackage(input.bytes));
  const { manifest } = pkg;
  const tester = input.form === 'tester';
  if (tester && (manifest.type === 'worker' || manifest.type === 'interface')) {
    throw new Error(
      `${manifest.name} is ${manifest.type === 'worker' ? 'a worker' : 'an interface'}: it has no tester`,
    );
  }
  // A loop agent's tests are not run: its package carries none, and
  // nothing derives a tester from it.
  const loop = isLoopPackage(manifest);
  if (tester && loop) {
    throw new Error(`${manifest.name} is a loop agent: it has no tester`);
  }
  const standalone = input.form === 'standalone';
  if (standalone && manifest.type !== 'module') {
    throw new Error(
      `${manifest.name} is ${manifest.type === 'interface' ? 'an' : 'a'} ${manifest.type}. Only a module can start in standalone mode.`,
    );
  }
  // The package's ids, both ways: what its code sees is named from the
  // ids it wrote, and the plane is asked by the whole ones.
  const ids = idsOfPackage(manifest.name, input.namespace);
  const ownId = ids.whole(manifest.name);
  // The module a standalone agent links: under the id the agents record names it
  // by, which is the package's own whole id unless its entry says another.
  const moduleId = input.target ?? ownId;
  const dir = input.into;
  mkdirSync(dirname(dir), { recursive: true });
  await rm(dir, { recursive: true, force: true });
  let mocks: string[] = [];
  let wiring: Wiring;
  let servesDocuments = false;
  try {
    mkdirSync(dir, { recursive: true });
    const dist = join(dir, 'dist');
    mkdirSync(dist, { recursive: true });
    if (tester) {
      const glue = await writeTesterGlue(pkg, dist, input.dependency, input.testOf, ids);
      writeTesterAssets(pkg, dir, dist);
      wiring = glue.wiring;
      mocks = glue.mocks;
      await installClosure({
        directory: dir,
        packageName: composedPackageNameOf(testerIdOf(ownId)),
        npm: testsOf(pkg).npm,
        lock: pkg.testsLock,
        parsedLock: pkg.parsedLocks?.tests,
        closures: input.closures,
        log,
      });
    } else if (standalone) {
      wiring = writeStandaloneGlue(dist, moduleId);
      // The standalone agent has no code and no npm closure of its own:
      // the folder's package file alone.
      await installClosure({
        directory: dir,
        packageName: composedPackageNameOf(standaloneIdOf(moduleId)),
        npm: {},
        lock: undefined,
        closures: input.closures,
        log,
      });
    } else {
      // A loop's package holds declarations and no code of the agent's
      // own: the body is written in its place, once the stubs it asks
      // through are.
      if (!loop) writeSources(pkg, dist, 'code');
      for (const [name, bytes] of Object.entries(pkg.files)) {
        writeBytes(insideOf(join(dir, 'assets'), name), bytes);
      }
      const glue = await writeGlue(
        pkg,
        dist,
        input.dependency,
        input.seam,
        ids,
        input.composed === true,
      );
      servesDocuments = glue.servesDocuments;
      if (loop) writeLoopBody(pkg, dist, glue.stubs, input.seam);
      await installClosure({
        directory: dir,
        packageName: composedPackageNameOf(ownId),
        npm: manifest.npm,
        lock: pkg.lock,
        parsedLock: pkg.parsedLocks?.agent,
        closures: input.closures,
        log,
      });
      wiring = await wiringOf(pkg, glue.uses, ids, input.dependency);
    }
    if (manifest.type !== 'interface' && input.composed !== true) {
      // Only executable packages have an entry. The dependency list
      // stays in this process for composing mocks.
      const contractHash = sha256Hex(Buffer.from(tester || standalone ? '' : (pkg.contract ?? '')));
      const verification =
        input.form === 'test' || input.form === 'tester'
          ? {
              form: input.form,
              testOf: input.testOf,
              target: input.target,
              callsAs: input.form === 'test' ? input.testOf : undefined,
            }
          : {};
      writeText(
        join(dist, 'main.js'),
        mainModule(servesDocuments, {
          contractHash,
          implements: wiring.implements,
          ...verification,
        }),
      );
      linkRuntime(dir, input.releaseDir);
    }
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
  const where = `materialized from ${pkg.packageDigest.slice(0, 19)}... at ${relative(dirname(dir), dir)}`;
  const result = {
    dir,
    packageDigest: pkg.packageDigest,
    uses: wiring.uses,
    stamps: Object.values(wiring.implements ?? {}),
    functions: tester || standalone ? [] : manifest.functions,
    surface: tester || standalone ? undefined : pkg.surface,
  };
  if (standalone) {
    log(`${moduleId} by itself: ${where}`);
    return { ...result, agentId: standaloneIdOf(moduleId), type: 'service' };
  }
  if (!tester) {
    log(`${ownId}: ${where}`);
    return { ...result, agentId: ownId, type: manifest.type };
  }
  const testOf = input.testOf;
  log(
    `the tester of ${ownId}: ${where}${testOf === undefined ? '' : `, its tests calling ${testOf}`}${mocks.length === 0 ? '' : `, its mocks ${mocks.join(', ')}`}`,
  );
  const answer: MaterializedTester = {
    ...result,
    agentId: testerIdOf(ownId),
    type: 'task',
    targetId: ownId,
    ...(testOf === undefined ? {} : { testOf }),
    mocks,
  };
  return answer;
}

/** The runtime a package resolves through the release: the runtime
 * library and zod beside it, linked into the directory's node_modules.
 * A module placed inside a carrier gets none: its imports resolve
 * upward to the carrier's one copy. A link already there is kept. */
function linkRuntime(dir: string, releaseDir: string): void {
  const modules = join(dir, 'node_modules');
  mkdirSync(join(modules, '@cernanto'), { recursive: true });
  const runtimeLib = join(releaseDir, RUNTIME_LIB_DIR);
  ensureLink(join(modules, '@cernanto', 'runtime-lib'), runtimeLib);
  ensureLink(join(modules, 'zod'), zodOfRuntimeLib(runtimeLib));
}

/** Points `link` at `target` when the target exists: a vendored copy (a
 * real directory) is left alone, a link already there is kept, and a
 * link elsewhere or dangling (`existsSync` reads false through it and
 * a fresh symlink would throw EEXIST on the entry that is there) is
 * replaced, the system's way (a symbolic link, or a junction). */
function ensureLink(link: string, target: string): void {
  if (!existsSync(target)) return;
  try {
    if (!lstatSync(link).isSymbolicLink()) return;
  } catch {
    // Nothing there yet.
  }
  linkFolder(target, link);
}

/**
 * Where a module composed into a carrier is placed: inside the
 * carrier's node_modules under its package name. Node resolves the
 * module's imports upward from a real path there and finds the other
 * modules placed beside it and the carrier's one runtime, so one
 * runtime lives in the process (a second instance has no execution
 * context: the module's wire calls would take the outside-any-
 * call road and its traces would go missing). A symlink into a
 * directory of the module's own would resolve to its real path outside
 * the carrier and see none of them; --preserve-symlinks would split
 * the runtime in two.
 */
export function composedModuleDir(carrierDir: string, agentId: string): string {
  return join(carrierDir, 'node_modules', composedPackageNameOf(agentId));
}

// Modules are keyed by their placement id, which can differ from the
// name in the package. Only the pins passed here expose wire functions.
export function finishComposition(
  carrier: MaterializedPackage,
  modules: Readonly<Record<string, MaterializedPackage>>,
  answered: Readonly<Record<string, string>> = {},
): void {
  const ids = Object.keys(modules);
  if (!ids.length) return;
  const stamps = Object.fromEntries(Object.entries(modules).map(([id, m]) => [id, m.stamps]));
  const dist = join(carrier.dir, 'dist');
  writeText(join(dist, 'linked.js'), linkedTableModule(ids, stamps));
  const surfaces: LinkedSurface[] = [];
  for (const [id, placed] of Object.entries(modules)) {
    writeText(join(dist, linkedHolderFile(id)), linkedHolderModule(id));
    const digest = answered[id];
    if (digest && placed.functions.length) {
      surfaces.push({
        agentId: id,
        digest,
        functions: placed.functions,
        surface: placed.surface ?? { functions: [], constants: [] },
      });
    }
  }
  if (answersCalls(carrier.type))
    writeText(join(dist, LINKED_FUNCTIONS_FILE), linkedFunctionsModule(surfaces));
}
