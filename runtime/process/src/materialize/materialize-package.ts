// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// A .cern package becomes the directory a process boots from, by one
// road for every agent: the coding assistant's TypeScript stripped to JavaScript
// under `dist/`, the glue written beside it from the names the packages
// hold (the entry, the os module, the stubs of its dependencies, the
// binds of its interfaces, the assets module, the lane modules), the
// granted files under `assets/`, the exact npm closure installed from
// the package's lock, the release's runtime linked, the wiring the
// plane reads written last. The same road in tester form materializes
// the package's tester from the same bytes: the tests it carries as a
// task with one function `run`, which runs them in a child of the call,
// a stub of the agent under test naming the id the tests call, the
// stubs of what the tests were granted, the tests' own npm closure. The
// plane launches a tester under a compile's own id on the target's
// package digest with the form named in its facts, so the tester is
// derived from the very bytes it certifies.

import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { linkFolder } from '@cernanto/runtime-lib/machine';
import { compatiblePins } from '@cernanto/runtime-lib/serve';
import type { AgentEntry, InterfaceStamp } from '@cernanto/runtime-lib/serve';

import { RUNTIME_LIB_DIR, zodOfRuntimeLib } from '../release-layout.js';

import {
  wireShapesOfSurface,
  declaredSurfaceOf,
  functionsOf,
  secretFunctionsOf,
  wireParametersOf,
} from './declarations.js';
import type { WireParameters, WireShapes } from './declarations.js';
import type { DeclaredSurface } from './declarations.js';
import {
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
import { bindInputs } from './inputs.js';
import { javaScriptNameOf, stripToJavaScript } from './strip.js';

/** What the glue needs of a dependency: its type, its functions, the
 * hash of its contract and the contract itself (the declared surface a
 * module or an interface stub is written from). A package answers all
 * of them; a deployed entry answers them without a package. */
export interface DependencyFacts {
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
export function factsOfPackage(pkg: ReadPackage): DependencyFacts {
  const description = pkg.manifest.raw['description'];
  return {
    name: pkg.manifest.name,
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

export interface MaterializePackageInput {
  /** The package's bytes, the `.cern` tar. */
  bytes: Buffer;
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
  form?: 'tester' | 'standalone' | undefined;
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
}

/** The agents of the seam the materialize names in what it writes: the
 * auth agent a lane module asks for its credentials, and the module
 * that runs a loop, which a loop agent's body asks. */
export interface MaterializeSeam {
  auth: string;
  loop: string;
}

export interface MaterializedPackage {
  dir: string;
  agentId: string;
  type: AgentType;
  packageDigest: string;
  /** The functions the package lists as its calls, for the package
   * materialized as itself; a form derived from it states none. */
  functions?: readonly string[] | undefined;
}

/** A placed module whose functions its carrier answers: the id it is
 * placed under, the digest the composition names its package by (the
 * one the plane's record of the module carries, which a call from
 * outside is made against) and its calls, as its own package lists
 * them. */
export interface AnsweredModule {
  id: string;
  digest: string;
  functions: readonly string[];
}

/** A materialized tester: the task's id is the target's with the
 * suffix, the target and what the tests call named beside it. */
export interface MaterializedTester extends MaterializedPackage {
  targetId: string;
  /** The id the tests call, when the target is served apart. */
  testOf?: string | undefined;
  /** The ids the tests replace with mocks, sorted. */
  mocks: string[];
}

/** The suffix a tester's id carries after the id of the agent it tests. */
export const TESTER_SUFFIX = '-tester';

/** The tester's id for an agent: the agent's id with the suffix. */
export function testerIdOf(agentId: string): string {
  return `${agentId}${TESTER_SUFFIX}`;
}

/** The suffix the id of a module's standalone agent carries after the
 * module's id. */
export const STANDALONE_SUFFIX = '-standalone';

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
  return facts.contract === undefined
    ? {
        functions: facts.functions.map((name) => ({
          name,
          async: true,
          parameters: [],
          secret: false,
        })),
        constants: [],
      }
    : declaredSurfaceOf(facts.contract);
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
      `the package names ${JSON.stringify(name)}, which lies outside the folder it is written into`,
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
  return facts;
}

/** Writes the coding assistant's files as JavaScript under `dist/`. */
function writeCode(pkg: ReadPackage, dist: string): void {
  for (const [name, bytes] of Object.entries(pkg.code)) {
    const target = javaScriptNameOf(name);
    if (target === undefined) continue;
    if (target === name) {
      writeBytes(insideOf(dist, name), bytes);
      continue;
    }
    const code = stripToJavaScript(bytes.toString('utf8'), name);
    writeText(
      insideOf(dist, target),
      target.endsWith('.cjs') ? code : bindInputs(code, `${pkg.manifest.name}/${name}`),
    );
  }
}

/** What the glue of a stub or an entry is written from, read off a
 * contract: the functions it declares, the ones it marks secret, where
 * they carry dates or bytes, and their parameters. */
export interface DeclaredWire {
  functions: string[];
  secret: string[];
  shapes: Record<string, WireShapes>;
  parameters: WireParameters;
}

function wireOfSurface(surface: DeclaredSurface): DeclaredWire {
  return {
    functions: functionsOf(surface),
    secret: secretFunctionsOf(surface),
    shapes: wireShapesOfSurface(surface),
    parameters: wireParametersOf(surface),
  };
}

/** A contract read once into what the glue is written from. Without a
 * contract nothing is declared, and the functions are the ones its
 * asker hands in: a manifest's, or a dependency's facts'. */
export function declaredWireOf(
  contract: string | undefined,
  functionNames: string[] = [],
): DeclaredWire {
  return contract === undefined
    ? { functions: functionNames, secret: [], shapes: {}, parameters: {} }
    : wireOfSurface(declaredSurfaceOf(contract));
}

/** What a dependency's stub is: a linked module's (traced as itself),
 * an interface's bind, or the wire stub of a task, a service or a job. */
export type StubKind = 'linked' | 'bind' | 'wire';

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
  // The consumer was compiled against the contract its pin names: a
  // dependency whose contract moved since is not written into it
  // afresh (the stub would be another contract's), it is refused in
  // words, and the consumer's own recompile follows the move; a
  // contract the compile judged compatible with the pinned one serves as
  // it stands, as the landing admits it.
  if (
    contractHash !== undefined &&
    facts.contractHash !== undefined &&
    contractHash !== facts.contractHash &&
    !(facts.contractCompatibleWith ?? []).includes(contractHash)
  ) {
    throw new Error(
      `${agentId}'s contract moved since this package was compiled: the package pins ${contractHash.slice(0, 12)}, the plane serves ${facts.contractHash.slice(0, 12)}; a deploy recompiles the consumer against it`,
    );
  }
  const kind = wiredAs ?? facts.type;
  if (kind === 'module') {
    if (facts.contract === undefined) {
      throw new Error(`${agentId} has no contract: the stub of a linked module is written from it`);
    }
    return {
      kind: 'linked',
      source: linkedStubModule(agentId, declaredSurfaceOf(facts.contract)),
      facts,
    };
  }
  if (kind === 'interface') {
    if (facts.contract === undefined) {
      throw new Error(`${agentId} has no contract: an interface's bind is written from it`);
    }
    const sha = contractHash ?? facts.contractHash ?? '';
    const declared = declaredWireOf(facts.contract);
    return {
      kind: 'bind',
      source: bindModule(
        written,
        sha,
        declared.functions,
        declared.secret,
        declared.shapes,
        declared.parameters,
        {
          whole: agentId,
          namespace: ids.namespace,
          ...compatiblePins(sha, facts.contractHash, facts.contractCompatibleWith),
        },
      ),
      facts,
      declared,
    };
  }
  if (kind === 'worker') {
    throw new Error(`${agentId} is a worker: a worker is never a dependency`);
  }
  const declared = declaredWireOf(facts.contract, facts.functions);
  return {
    kind: 'wire',
    source: wireStubModule(
      agentId,
      declared.functions,
      declared.secret,
      declared.shapes,
      declared.parameters,
    ),
    facts,
    declared,
  };
}

/** Writes one dependency's stub at `dist/agents/<stub>.js`, the file
 * named from the id the package wrote, which is the name its code
 * imports. */
export async function writeDependencyStub(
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
  pkg: ReadPackage,
  dist: string,
  resolve: DependencyResolver,
  seam: MaterializeSeam,
  ids: PackageIds,
): Promise<{ links: string[]; uses: string[]; stubs: LoopUse[] }> {
  const { manifest } = pkg;
  const links: string[] = [];
  const stubs: LoopUse[] = [];
  const uses = Object.keys(manifest.uses).sort();
  // Every stub is a file named from its agent's id: two ids that read
  // as one file are refused before either is written.
  refuseStubCollisions(uses);
  const os = osModule(manifest.type, ids.namespace);
  if (os !== undefined) writeText(join(dist, 'os.js'), os);
  if (manifest.type !== 'interface') {
    const own = declaredWireOf(pkg.contract);
    writeText(
      join(dist, 'main.js'),
      // A loop's entry revives nothing and spreads nothing: its body is
      // handed each call's one value as the wire carried it.
      isLoopPackage(manifest)
        ? entryModule(manifest.type, manifest.functions, own.secret)
        : entryModule(manifest.type, manifest.functions, own.secret, own.shapes, own.parameters),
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
    if (written.kind === 'linked') links.push(ids.whole(agentId));
    stubs.push({
      written: agentId,
      kind: written.kind,
      description: written.facts.description,
      contract: written.facts.contract,
    });
    if (agentId === seam.auth) {
      auth = written.declared ?? declaredWireOf(written.facts.contract, written.facts.functions);
    }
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
    auth = declaredWireOf(facts.contract, facts.functions);
    writeText(
      join(dist, 'agents', `${authStub}.js`),
      wireStubModule(seam.auth, auth.functions, auth.secret, auth.shapes, auth.parameters),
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
    declared: auth?.parameters,
    accepts: auth?.functions.includes('accepted') === true,
  };
  for (const lane of lanes.openapi) {
    writeText(join(dist, 'openapi', `${lane.module}.js`), openApiModuleSource(lane, authAgent));
  }
  // The server module of each implemented document, beside the client
  // lane modules: the copy's own road serves the document through it.
  for (const lane of openApiServerLanesOf(pkg)) {
    writeText(join(dist, 'openapi', `${lane.module}.server.js`), openApiServerModuleSource(lane));
  }
  for (const lane of lanes.mcp) {
    writeText(join(dist, 'mcp', `${lane.module}.js`), mcpModuleSource(lane, authAgent));
  }
  return { links, uses, stubs };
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
  pkg: ReadPackage,
  dist: string,
  stubs: readonly LoopUse[],
  seam: MaterializeSeam,
): void {
  const { manifest } = pkg;
  const module = stubs.find((stub) => stub.written === seam.loop);
  if (module === undefined || module.kind !== 'linked') {
    throw new Error(
      `${manifest.name} is a loop agent and its package does not pin ${seam.loop} as a module: nothing would run its loop`,
    );
  }
  if (module.contract === undefined) {
    throw new Error(`${seam.loop} has no contract: the body of a loop agent is written from it`);
  }
  if (Object.keys(manifest.npm).length > 0 || Object.keys(manifest.openapi).length > 0) {
    throw new Error(
      `${manifest.name} is a loop agent and its package grants an npm package or an openapi document: a loop has no code of its own to use one`,
    );
  }
  writeText(
    join(dist, 'index.js'),
    loopBodyModule(
      pkg,
      seam.loop,
      module.contract,
      stubs.filter((stub) => stub.written !== seam.loop),
    ),
  );
}

/** Writes the tests the package carries as JavaScript under `dist/`:
 * every top-level `.ts` beside the entry, every `mocks/<name>.ts`
 * under `dist/mocks/`; declaration files and anything else skipped. */
function writeTests(pkg: ReadPackage, dist: string): void {
  for (const [name, bytes] of Object.entries(pkg.tests)) {
    const parts = name.split('/');
    const top = parts.length === 1;
    const mock = parts.length === 2 && parts[0] === 'mocks';
    if (!top && !mock) continue;
    const target = javaScriptNameOf(name);
    if (target === undefined) continue;
    if (target === name) {
      writeBytes(insideOf(dist, name), bytes);
      continue;
    }
    const code = stripToJavaScript(bytes.toString('utf8'), name);
    writeText(
      insideOf(dist, target),
      target.endsWith('.cjs') ? code : bindInputs(code, `${pkg.manifest.name}/${name}`),
    );
  }
}

/**
 * Writes the tester's granted files: every `tests/assets/<path>` of the
 * package lands under the tester's `assets/` beside `dist/`, and
 * `dist/assets.js` names their paths, as an agent's own granted files
 * reach it (the tests import the module and read the files with the
 * fs subset a file grant turns on). Answers the paths written.
 */
function writeTesterAssets(pkg: ReadPackage, staging: string, dist: string): string[] {
  const paths: string[] = [];
  for (const [name, bytes] of Object.entries(pkg.tests)) {
    if (!name.startsWith('assets/')) continue;
    const path = name.slice('assets/'.length);
    if (path === '') continue;
    writeBytes(insideOf(join(staging, 'assets'), path), bytes);
    paths.push(path);
  }
  if (paths.length > 0) writeText(join(dist, 'assets.js'), assetsModule(paths));
  return paths;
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
  pkg: ReadPackage,
  dist: string,
  resolve: DependencyResolver,
  testOf: string | undefined,
  ids: PackageIds,
): Promise<{ wiring: Record<string, unknown>; mocks: string[]; linkedAs: string }> {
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
  writeTests(pkg, dist);
  const os = osModule('task', ids.namespace);
  if (os !== undefined) writeText(join(dist, 'os.js'), os);
  writeText(join(dist, 'main.js'), entryModule('task', ['run']));
  writeEmptyComposition(dist, 'task');
  writeText(join(dist, 'index.js'), testerTaskEntryModule());
  writeText(join(dist, 'suite.js'), suiteRunnerModule());
  const links: string[] = [];
  const usesContracts: Record<string, string> = {};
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
    links.push(linkedAs);
  } else {
    // The tests import the target by its own stub name and call
    // whatever id serves its test form.
    const declared = declaredWireOf(pkg.contract);
    writeText(
      join(dist, 'agents', `${stubFileName(target)}.js`),
      wireStubModule(
        testOf ?? wholeTarget,
        manifest.functions,
        declared.secret,
        declared.shapes,
        declared.parameters,
      ),
    );
  }
  if (manifest.contractHash !== undefined) usesContracts[linkedAs] = manifest.contractHash;
  for (const id of sortedUnique(tests.uses)) {
    if (id === target) continue;
    const granted = await writeDependencyStub(dist, id, undefined, undefined, resolve, ids);
    if (granted.kind === 'linked') links.push(ids.whole(id));
    if (granted.facts.contractHash !== undefined)
      usesContracts[ids.whole(id)] = granted.facts.contractHash;
  }
  for (const id of mocked) {
    if (id === target || tests.uses.includes(id)) continue;
    const facts = await resolveFacts(resolve, ids.whole(id), `the stub of the mocked ${id}`);
    const pin = tests.mocks.find((mock) => mock.id === id)?.contractHash;
    const stub = await writeDependencyStub(
      dist,
      id,
      facts.type === 'interface' ? 'interface' : 'task',
      pin,
      () => Promise.resolve(facts),
      ids,
    );
    const hash = pin ?? stub.facts.contractHash;
    if (hash !== undefined) usesContracts[ids.whole(id)] = hash;
  }
  const uses = sortedUnique([linkedAs, ...[...tests.uses, ...mocked].map((id) => ids.whole(id))]);
  const wiring = {
    agentId: testerIdOf(wholeTarget),
    type: 'task',
    uses,
    ...(links.length === 0 ? {} : { links }),
    ...(Object.keys(usesContracts).length === 0 ? {} : { usesContracts }),
    entry: 'dist/main.js',
  };
  return { wiring, mocks: mocked, linkedAs };
}

/**
 * Writes the glue of a module's standalone agent: the entry of a
 * service with no function of its own, the table of the modules and the
 * linked functions, both empty until the composition is finished.
 * Nothing of the package's code is written: the module arrives by the
 * composition, placed as it is in every agent that links it, under the
 * id the agents record names it by, which is the id the standalone agent links
 * it under. Answers the standalone agent's wiring.
 */
function writeStandaloneGlue(
  pkg: ReadPackage,
  dist: string,
  moduleId: string,
): Record<string, unknown> {
  const { manifest } = pkg;
  writeText(join(dist, 'main.js'), standaloneEntryModule());
  writeEmptyComposition(dist, 'service');
  return {
    agentId: standaloneIdOf(moduleId),
    type: 'service',
    uses: [moduleId],
    links: [moduleId],
    ...(manifest.contractHash === undefined
      ? {}
      : { usesContracts: { [moduleId]: manifest.contractHash } }),
    entry: 'dist/main.js',
  };
}

/** The wiring of a package laid out as itself, as the runtime is
 * handed it: every agent's id in it is whole. `links` are whole
 * already; `uses` are the ids the package wrote. */
async function wiringOf(
  pkg: ReadPackage,
  links: readonly string[],
  uses: readonly string[],
  ids: PackageIds,
  dependency: DependencyResolver,
): Promise<Record<string, unknown>> {
  const { manifest } = pkg;
  const stamps: InterfaceStamp[] = [];
  for (const entry of manifest.implements) {
    const { contractHash } = entry;
    if (contractHash === undefined) continue;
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
      stamps.push({ id, contractHash, methods: functionsOf(declaredSurfaceOf(facts.contract)) });
    } else {
      stamps.push({ id, contractHash });
    }
  }
  const implemented = manifest.implements.find(
    (entry) => entry.id.startsWith('openapi:') && !/^openapi:https?:/.test(entry.id),
  );
  let openapi: Record<string, unknown> | undefined;
  if (implemented !== undefined) {
    const base = implemented.id.slice('openapi:'.length).replace(/\/$/, '');
    const name = base.slice(base.lastIndexOf('/') + 1);
    const bytes = pkg.files[name];
    if (bytes !== undefined) {
      openapi = {
        file: `assets/${name}`,
        sha256: sha256Hex(bytes),
      };
    }
  }
  const usesContracts: Record<string, string> = {};
  for (const id of [...uses].sort((a, b) => a.localeCompare(b))) {
    const hash = manifest.uses[id]?.contractHash;
    if (hash !== undefined) usesContracts[ids.whole(id)] = hash;
  }
  return {
    agentId: ids.whole(manifest.name),
    type: manifest.type,
    ...(stamps.length === 0 ? {} : { implements: stamps }),
    ...(openapi === undefined ? {} : { openapi }),
    uses: uses.map((id) => ids.whole(id)),
    ...(links.length === 0 ? {} : { links: [...links] }),
    ...(Object.keys(usesContracts).length === 0 ? {} : { usesContracts }),
    ...(manifest.type === 'interface' ? {} : { entry: 'dist/main.js' }),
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
  const pkg = readPackage(input.bytes);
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
      `${manifest.name} is ${manifest.type === 'interface' ? 'an' : 'a'} ${manifest.type}: a module alone is started by itself`,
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
  const staging = dir;
  let mocks: string[] = [];
  try {
    mkdirSync(staging, { recursive: true });
    const dist = join(staging, 'dist');
    mkdirSync(dist, { recursive: true });
    let wiring: Record<string, unknown>;
    if (tester) {
      const glue = await writeTesterGlue(pkg, dist, input.dependency, input.testOf, ids);
      writeTesterAssets(pkg, staging, dist);
      wiring = glue.wiring;
      mocks = glue.mocks;
      await installClosure({
        directory: staging,
        packageName: composedPackageNameOf(testerIdOf(ownId)),
        npm: testsOf(pkg).npm,
        lock: pkg.testsLock,
        closures: input.closures,
        log,
      });
    } else if (standalone) {
      wiring = writeStandaloneGlue(pkg, dist, moduleId);
      // The standalone agent has no code and no npm closure of its own:
      // the folder's package file alone.
      await installClosure({
        directory: staging,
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
      if (!loop) writeCode(pkg, dist);
      for (const [name, bytes] of Object.entries(pkg.files)) {
        writeBytes(insideOf(join(staging, 'assets'), name), bytes);
      }
      const { links, uses, stubs } = await writeGlue(pkg, dist, input.dependency, input.seam, ids);
      if (loop) writeLoopBody(pkg, dist, stubs, input.seam);
      if (pkg.contract !== undefined) {
        writeText(join(staging, 'contract.d.ts'), pkg.contract);
        writeText(join(staging, 'types', 'index.d.ts'), pkg.contract);
      }
      await installClosure({
        directory: staging,
        packageName: composedPackageNameOf(ownId),
        npm: manifest.npm,
        lock: pkg.lock,
        closures: input.closures,
        log,
      });
      wiring = await wiringOf(pkg, links, uses, ids, input.dependency);
    }
    writeText(join(staging, 'cernanto.json'), `${JSON.stringify(wiring, null, 2)}\n`);
    if (manifest.type !== 'interface' && input.composed !== true) {
      linkRuntime(staging, input.releaseDir);
    }
  } catch (error) {
    await rm(staging, { recursive: true, force: true });
    throw error;
  }
  const where = `materialized from ${pkg.packageDigest.slice(0, 19)}... at ${relative(dirname(dir), dir)}`;
  if (standalone) {
    log(`${moduleId} by itself: ${where}`);
    return {
      dir,
      agentId: standaloneIdOf(moduleId),
      type: 'service',
      packageDigest: pkg.packageDigest,
    };
  }
  if (!tester) {
    log(`${ownId}: ${where}`);
    return {
      dir,
      agentId: ownId,
      type: manifest.type,
      packageDigest: pkg.packageDigest,
      functions: manifest.functions,
    };
  }
  const testOf = input.testOf;
  log(
    `the tester of ${ownId}: ${where}${testOf === undefined ? '' : `, its tests calling ${testOf}`}${mocks.length === 0 ? '' : ` (mocks: ${mocks.join(', ')})`}`,
  );
  const answer: MaterializedTester = {
    dir,
    agentId: testerIdOf(ownId),
    type: 'task',
    packageDigest: pkg.packageDigest,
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
export function linkRuntime(dir: string, releaseDir: string): void {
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

/** The interfaces a materialized package implements, each with the
 * contract hash its compile stamped, read off the folder's wiring; none
 * when the wiring names none or cannot be read. */
export function stampsOf(dir: string): InterfaceStamp[] {
  let wiring: unknown;
  try {
    wiring = JSON.parse(readFileSync(join(dir, 'cernanto.json'), 'utf8'));
  } catch {
    return [];
  }
  const listed = (wiring as { implements?: unknown }).implements;
  if (!Array.isArray(listed)) return [];
  return listed.flatMap((entry: unknown) => {
    const { id, contractHash, methods } = (entry ?? {}) as Partial<InterfaceStamp>;
    if (typeof id !== 'string' || typeof contractHash !== 'string') return [];
    return Array.isArray(methods) && methods.every((name) => typeof name === 'string')
      ? [{ id, contractHash, methods }]
      : [{ id, contractHash }];
  });
}

/** What a placed module's contract declares, read off the folder it was
 * placed in; undefined for a module that carries none. */
function placedSurfaceOf(carrierDir: string, moduleId: string): DeclaredSurface | undefined {
  let contract: string;
  try {
    contract = readFileSync(join(composedModuleDir(carrierDir, moduleId), 'contract.d.ts'), 'utf8');
  } catch {
    return undefined;
  }
  return declaredSurfaceOf(contract);
}

/**
 * Finishes a version's composition once its modules are placed:
 * the table of the composed ids is written into the carrier's dist and
 * into each placed module's (a module binds an interface through its
 * own bind, which reads the table beside it), and the carrier's linked
 * functions are written whole, the functions each answered module's
 * package lists, read against the contract the module was placed with,
 * and beside them each such module's holder, where the carrier answers
 * calls (its empty ones stand there). Nothing to finish without
 * modules: the empty table and the empty linked functions the
 * materialize wrote stand.
 * @param carrierDir - The folder of the agent the modules are placed in.
 * @param moduleIds - The modules placed.
 * @param answered - The placed modules whose functions the carrier
 *   answers, each with its calls; none where absent.
 * @example finishComposition(ownDir, placed, [{ id: 'billing/price-book', digest, functions: ['quote'] }]);
 */
export function finishComposition(
  carrierDir: string,
  moduleIds: readonly string[],
  answered: readonly AnsweredModule[] = [],
): void {
  if (moduleIds.length === 0) return;
  // What each placed module implements, as its own wiring says: a bind
  // answers in process only for an implementor of its interface.
  const stamps: Record<string, InterfaceStamp[]> = {};
  for (const id of moduleIds) stamps[id] = stampsOf(composedModuleDir(carrierDir, id));
  const table = linkedTableModule(moduleIds, stamps);
  writeText(join(carrierDir, 'dist', 'linked.js'), table);
  for (const id of moduleIds) {
    const dist = join(composedModuleDir(carrierDir, id), 'dist');
    if (existsSync(dist)) writeText(join(dist, 'linked.js'), table);
  }
  const functions = join(carrierDir, 'dist', LINKED_FUNCTIONS_FILE);
  if (!existsSync(functions)) return;
  const surfaces: LinkedSurface[] = [];
  for (const id of moduleIds) {
    const module = answered.find((one) => one.id === id);
    if (module === undefined || module.functions.length === 0) continue;
    surfaces.push({
      agentId: id,
      digest: module.digest,
      functions: module.functions,
      // A module placed with no contract declares nothing: each of its
      // functions takes the wire's value as it is.
      surface: placedSurfaceOf(carrierDir, id) ?? { functions: [], constants: [] },
    });
    writeText(join(carrierDir, 'dist', linkedHolderFile(id)), linkedHolderModule(id));
  }
  writeText(functions, linkedFunctionsModule(surfaces));
}
