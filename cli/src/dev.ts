// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  existsSync,
  fstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  rmSync,
  writeFileSync,
  realpathSync,
} from 'node:fs';
import { rm } from 'node:fs/promises';
import { createServer as createTcpServer } from 'node:net';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

import { Option } from 'commander';
import type { Command } from 'commander';

import {
  CernantoError,
  PLATFORM_NAMESPACE,
  PLATFORM_RELEASE_FILE,
  REGISTRY_GATE_DEFAULT,
  REGISTRY_INDEX_DEFAULT,
  modelSetting,
} from '@cernanto/package-format';

import {
  MODEL_COMMANDS,
  agreedToBind,
  askAssistant,
  notBoundWords,
  signInLocally,
} from './assistant-setup.js';
import type { AssistantPick, SignedIn } from './assistant-setup.js';
import { ASSISTANT_WORDS, LOGIN_WORDS, TOOLS, probeMachineLogin } from './assistant-tools.js';
import type {
  Assistant,
  AssistantMode,
  CommandAssistant,
  LoginProbe,
  LoginUnknown,
} from './assistant-tools.js';
import { checkAssistant, checkRuntime, checkSystem } from './dev-checks.js';
import { DevProgress } from './dev-progress.js';
import { currentContextName, saveContext } from './context.js';
import {
  landPackages,
  landPlatformFolder,
  packageCurrency,
  readPlatformFolder,
  treePackages,
  workspaceAgentIds,
} from './deploy/landing.js';
import { accepted, gatewayClients, unread, unwrap, whenLoopbackDown } from './gateway-client.js';
import type { Plane } from './gateway-client.js';
import * as gateway from './gateway/sdk.gen.js';
import type { AgentsResult, AssistantView } from './gateway/types.gen.js';
import { fail, interactive } from './output.js';
import { CLI_VERSION } from './version.js';
import { RegistryClient } from './registry.js';
import {
  NO_RUNTIME_WORDS,
  installRelease,
  installedRelease,
  layOutRelease,
  treeRelease,
  viewVersion,
} from './release.js';
import {
  ExecutionFailure,
  REMOVAL_RETRIES,
  execute as runProgram,
  renameHeld,
} from './programs.js';
import { ServerClient } from './server-client.js';
import { terminalIo } from './terminal.js';
import type { ConnectIo } from './terminal.js';
import { uiAddress } from './ui.js';
import { pasted } from './namespace.js';

class NativeDevFault extends Error {
  readonly kind = 'native-dev-unavailable' as const;
}

/** A plane's folder whose record this cli does not read: another
 * version's, or one that does not read as a record. Such a plane takes
 * no word from this cli and nothing of it is carried over; the reset
 * removes it, and the words say so. `fact` is what stands in the
 * folder, without the way out. */
class UnreadPlaneFault extends NativeDevFault {
  readonly fact: string;
  constructor(fact: string) {
    super(`${fact}; run cernanto dev reset to start the plane afresh`);
    this.fact = fact;
  }
}

/** Whether this process is root, who starts no local plane; a system
 * with no such user answers no. */
const runsAsRoot = (): boolean => process.getuid?.() === 0;

/** What root hears from the dev verb. */
export const ROOT_WORDS =
  'cernanto dev runs the local plane as the user who starts it, and an agent never runs as root: start it as a user of your own, any user but root';

// The deployer: the cli is what makes a laptop a plane. It keeps the
// plane's record, mints the operator token, starts the host (the
// release's block running the host job, `cernanto-agent cernanto/host`,
// the one process of the plane: the plane's records, journals and
// inboxes are files under its root, and nothing else runs beside it),
// lands the platform's packages once the gateway answers and waits for
// the plane. The host is the plane's one host: it writes the bring-up
// set's orders as every host does, starts the controller like every
// other copy, and brings every version the plane ordered back at the
// next start. Nothing starts a host that died: the next command says so
// and starts the plane.

/** The deployer's record of its plane, `dev.json` at the plane's root:
 * the release, the gateway's port, and the host this verb started last:
 * its pid with its start and the boot's identity beside it, the three
 * `cernanto-agent` answered when the host was started, so a pid the system
 * gave again, or one of an earlier boot, is nobody's. */
interface DevRecord {
  version: 8;
  id: string;
  release: string;
  /** The gateway's port. */
  ports: { gateway: number };
  pids?: { host?: number | undefined };
  /** The start and the boot of the host's process, as `cernanto-agent` told
   * them; absent while they are not told yet. */
  host?: { started: string; boot: string } | undefined;
}
const RECORD_FILE = 'dev.json';
/** The operator token, minted once and kept under the root's secrets;
 * `cernanto-agent` links the folder into every platform version's, where the
 * gateway reads it. */
const OPERATOR_TOKEN_FILE = 'secrets/operator-token';
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Publishes a file whole by a rename: a reader sees all of it, or the
 * one before. */
function writeWhole(file: string, value: unknown): void {
  const temporary = `${file}.${randomUUID()}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(value)}\n`, { mode: 0o600 });
  renameHeld(temporary, file);
}

async function availablePort(port = 0): Promise<number> {
  const listener = createTcpServer();
  return new Promise((resolvePort, reject) => {
    listener.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE') {
        reject(
          new NativeDevFault(
            'Local port ' + String(port) + ' is in use. Free the port and retry cernanto dev.',
          ),
        );
      } else {
        reject(error);
      }
    });
    listener.listen(port, '127.0.0.1', () => {
      const address = listener.address();
      if (address === null || typeof address === 'string') {
        listener.close();
        reject(new NativeDevFault('cannot allocate a local listener'));
        return;
      }
      listener.close((error) => {
        if (error) reject(error);
        else resolvePort(address.port);
      });
    });
  });
}

/** A new plane's record: its id and the gateway's port, kept from now
 * on. A new plane takes an empty folder. */
async function newRecord(root: string, release: string, gatewayPort: number): Promise<DevRecord> {
  if (readdirSync(root).some((name) => name !== 'logs'))
    throw new NativeDevFault('a new local plane requires an empty data directory');
  const record: DevRecord = {
    version: 8,
    id: randomUUID(),
    release,
    ports: { gateway: gatewayPort === 0 ? await availablePort() : gatewayPort },
  };
  writeWhole(join(root, RECORD_FILE), record);
  return record;
}

/** The operator token: minted once, kept under the root's secrets. */
function mintOperatorToken(root: string): void {
  const file = join(root, OPERATOR_TOKEN_FILE);
  if (existsSync(file)) return;
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, randomBytes(32).toString('base64url'), { mode: 0o600 });
}

function operatorTokenOf(root: string): string {
  return readFileSync(join(root, OPERATOR_TOKEN_FILE), 'utf8').trim();
}

/** The host as the dev verb sees it: the process running the host job
 * on this machine, and the gateway the plane serves. */
interface Health {
  /** The host's own process. */
  pid: number;
  gateway: string;
}

/** Inputs to local lifecycle operations; the existing gateway configures the platform.
 * @example await startNativeDev({say: console.log});
 */
export interface NativeDevIo {
  say: (line: string) => void;
  /** Explicit dev starts report milestones instead of the installer's package log.
   * Warnings and remedies always go to say, including on subsequent starts. */
  progress?: DevProgress;
  afterUp?: (plane: Plane, version: string) => Promise<void>;
  releaseDir?: string;
  dataDir?: string;
  gatewayPort?: number;
  /** Whether this start may install the release when the machine has
   * none: set by the dev verbs alone. */
  installRuntime?: boolean;
  /** The packages host an install pulls the platform from, the public
   * registry's unless a proof names its own. */
  registry?: string;
}

/** The release a start runs: the tree when the cli runs from its
 * compile there, else the installed release's view, laid out now; a
 * machine without the release gets it installed by the dev verb alone,
 * the runtime from npm and its platform from the registry, and the
 * words otherwise. */
async function releaseFor(io: NativeDevIo, detail: (line: string) => void): Promise<string> {
  const tree = treeRelease();
  if (tree !== undefined) return tree;
  let prefix = installedRelease();
  if (prefix === undefined) {
    if (io.installRuntime !== true) throw new NativeDevFault(NO_RUNTIME_WORDS);
    const registry = new RegistryClient({
      gateUrl: REGISTRY_GATE_DEFAULT,
      indexUrl: (io.registry ?? REGISTRY_INDEX_DEFAULT).replace(/\/+$/, ''),
    });
    try {
      prefix = await installRelease(detail, registry, homedir(), io.progress);
    } catch (error) {
      throw new NativeDevFault(error instanceof Error ? error.message : String(error));
    }
  }
  return layOutRelease(prefix);
}

function rootOf(io: Pick<NativeDevIo, 'dataDir'>): string {
  return resolve(io.dataDir ?? join(homedir(), '.cernanto/dev'));
}

/** The deployer's record of the plane at a root, or nothing when no
 * plane was made there. A folder that holds another version's record,
 * or one that does not read as a record, is a plane this cli does not
 * read: refused in words that name the reset, which removes it. */
function savedPlane(root: string): DevRecord | undefined {
  let text: string;
  try {
    text = readFileSync(join(root, RECORD_FILE), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
  let saved: unknown;
  try {
    saved = JSON.parse(text);
  } catch {
    saved = undefined;
  }
  if (isRecord(saved) && saved['version'] !== 8) {
    const version = saved['version'];
    const theirs =
      typeof version === 'number' || typeof version === 'string'
        ? `its record is version ${String(version)}`
        : 'its record names no version';
    throw new UnreadPlaneFault(
      `the local plane at ${root} was made by another version of cernanto (${theirs}; this one writes version 8) and cannot be carried over`,
    );
  }
  const ports = isRecord(saved) ? saved['ports'] : undefined;
  if (
    !isRecord(saved) ||
    typeof saved['id'] !== 'string' ||
    typeof saved['release'] !== 'string' ||
    !isRecord(ports) ||
    typeof ports['gateway'] !== 'number'
  )
    throw new UnreadPlaneFault(
      `the record of the local plane at ${root} cannot be read (${RECORD_FILE})`,
    );
  const pids = isRecord(saved['pids']) ? saved['pids'] : {};
  const pid = (value: unknown): number | undefined =>
    typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined;
  const host = isRecord(saved['host']) ? saved['host'] : {};
  const { started, boot } = host;
  return {
    version: 8,
    id: saved['id'],
    release: saved['release'],
    ports: { gateway: ports['gateway'] },
    pids: {
      ...(pid(pids['host']) === undefined ? {} : { host: pid(pids['host']) }),
    },
    ...(typeof started === 'string' && started !== '' && typeof boot === 'string' && boot !== ''
      ? { host: { started, boot } }
      : {}),
  };
}

/** Writes the record with the host as it stands now: its pid, and the
 * start and the boot beside it once they are told. A record without a
 * host's pid names no host. */
function recordPids(
  root: string,
  saved: DevRecord,
  pids: { host?: number | undefined },
  identity?: { started: string; boot: string },
): DevRecord {
  const merged = { ...saved.pids, ...pids };
  const sameHost = merged.host !== undefined && merged.host === saved.pids?.host;
  const told = identity ?? (sameHost ? saved.host : undefined);
  const next: DevRecord = {
    version: saved.version,
    id: saved.id,
    release: saved.release,
    ports: saved.ports,
    pids: {
      ...(merged.host === undefined ? {} : { host: merged.host }),
    },
    ...(merged.host === undefined || told === undefined ? {} : { host: told }),
  };
  writeWhole(join(root, RECORD_FILE), next);
  return next;
}

/** Whether a process still exists. */
function processExists(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** What `cernanto-agent`'s read says of a recorded process: the same, another,
 * gone or unknown, and the start the read tells of the pid. */
interface Measured {
  answer: 'same' | 'another' | 'gone' | 'unknown';
  started?: string;
  boot: string;
}

/** Asks the release's `cernanto-agent` about the host this verb recorded:
 * its `--measure`, handed the pid with the start and the boot the
 * record has. The pid never goes alone where the record has the three;
 * a record without them is answered unknown while a process is at the
 * pid. */
async function measured(root: string, saved: DevRecord, pid: number): Promise<Measured> {
  let said: { stdout: string };
  try {
    said = await runProgram(process.execPath, [blockProgram(saved.release), '--measure'], {
      cwd: root,
      env: hostEnvironment(root),
      timeoutMs: 60000,
      maxBuffer: 1024 * 1024,
      input: JSON.stringify([{ pid, ...saved.host }]),
    });
  } catch (error) {
    const words =
      error instanceof ExecutionFailure
        ? (error.stderr.trim().split(/\r?\n/).at(-1) ?? error.message)
        : error instanceof Error
          ? error.message
          : String(error);
    throw new NativeDevFault(`the processes of this machine could not be read: ${words}`);
  }
  const answer = JSON.parse(said.stdout) as {
    boot: string;
    processes: { answer: Measured['answer']; started?: string }[];
  };
  const [one] = answer.processes;
  if (one === undefined) throw new NativeDevFault('cernanto-agent answered no process');
  return {
    answer: one.answer,
    boot: answer.boot,
    ...(one.started === undefined ? {} : { started: one.started }),
  };
}

/** The hosts this verb found to be the ones it recorded. A read of the
 * machine's processes can cost half a second: it is taken once for a
 * host, and between reads the pid's existence is the check. */
const proved = new Set<number>();

/** The host this verb started, when it runs, and the gateway the plane
 * serves; undefined when none runs (none started yet, or it died). A
 * host whose start the system does not tell is taken by its pid while
 * a process is there. */
async function health(root: string, saved: DevRecord | undefined): Promise<Health | undefined> {
  if (saved === undefined) return undefined;
  const pid = saved.pids?.host;
  if (pid === undefined) return undefined;
  const alive: Health = { pid, gateway: `http://127.0.0.1:${String(saved.ports.gateway)}` };
  if (proved.has(pid)) {
    if (processExists(pid)) return alive;
    proved.delete(pid);
    return undefined;
  }
  if (!processExists(pid)) return undefined;
  const { answer } = await measured(root, saved, pid);
  if (answer === 'another' || answer === 'gone') return undefined;
  if (answer === 'same') proved.add(pid);
  return alive;
}

/** Whether the plane's gateway answers: the plane is up. */
async function gatewayAnswers(gateway: string): Promise<boolean> {
  try {
    const response = await fetch(`${gateway}/healthz`, { signal: AbortSignal.timeout(2000) });
    return response.ok;
  } catch {
    return false;
  }
}

/** The one host of a second plane on this machine, by the proofs'
 * convention; `cernanto-agent` reads it from the proofs' file. */
const LAPTOP_HOST = 'laptop';

/** The proofs' file of a second plane on this machine, in the plane's
 * own folder: a laptop's one host, its root (the plane's files live
 * under it), its gateway on the loopback at the
 * record's port where the plane has no word of its own yet. The
 * machine's own plane has none: every process of it reads the
 * conventions, and `cernanto-agent` is handed nothing. */
const MACHINE_FILE = 'machine.json';
const MACHINE_FILE_ENV = 'CERNANTO_MACHINE';

function ownPlaneOf(root: string): boolean {
  return resolve(root) === resolve(join(homedir(), '.cernanto/dev'));
}

function writeMachineFile(root: string, saved: DevRecord): string | undefined {
  const file = join(root, MACHINE_FILE);
  if (ownPlaneOf(root)) {
    rmSync(file, { force: true });
    return undefined;
  }
  writeWhole(file, {
    id: LAPTOP_HOST,
    root,
    settings: {
      'cernanto/router/host': '127.0.0.1',
      'cernanto/router/port': saved.ports.gateway,
    },
  });
  return file;
}

/** The host's words: `cernanto-agent`'s error stream, appended across starts. */
const HOST_LOG = join('logs', 'host.log');

/** The program `cernanto-agent` in a release folder. A release up to
 * 0.9.8 keeps it under `runtime/process`: once the cli alone is
 * upgraded, a plane that still runs from such a folder is measured and
 * stopped by that folder's own program. */
function blockProgram(release: string): string {
  const program = join(release, 'runtime/materialize/dist/agent/bin.js');
  const earlier = join(release, 'runtime/process/dist/agent/bin.js');
  return existsSync(earlier) && !existsSync(program) ? earlier : program;
}

/** The id of the host job, the agent `cernanto-agent` runs as this machine's
 * host. */
const HOST_AGENT = 'cernanto/host';

/** The environment `cernanto-agent` runs in: this command's; a second plane's
 * block is handed the proofs' file in the one switch. */
function hostEnvironment(root: string): NodeJS.ProcessEnv {
  // The agent's debug section is a test run's alone (`cernanto-agent` turns it
  // on for a compile's verification pair): the host job records no
  // debug line.
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (ownPlaneOf(root)) {
    Reflect.deleteProperty(env, MACHINE_FILE_ENV);
    return env;
  }
  return { ...env, [MACHINE_FILE_ENV]: join(root, MACHINE_FILE) };
}

/** Starts the host, detached: `cernanto-agent` running the host job, its
 * words into the plane's log file; answers the child, whose early exit
 * says the plane did not come up. */
async function startHost(
  root: string,
  saved: DevRecord,
): Promise<{ child: ChildProcess; logStart: number }> {
  mkdirSync(join(root, 'logs'), { recursive: true, mode: 0o700 });
  const log = openSync(join(root, HOST_LOG), 'a');
  let child: ChildProcess;
  let logStart: number;
  try {
    logStart = fstatSync(log).size;
    child = spawn(process.execPath, [blockProgram(saved.release), HOST_AGENT], {
      detached: true,
      stdio: ['ignore', log, log],
      windowsHide: true,
      // The host works in the plane's own folder: a folder a process
      // works in is held on some systems, and the one the command ran
      // from stays free.
      cwd: root,
      env: hostEnvironment(root),
    });
  } finally {
    closeSync(log);
  }
  await new Promise<void>((started, failed) => {
    child.once('spawn', started);
    child.once('error', failed);
  });
  child.unref();
  return { child, logStart };
}

/** The launcher ends stderr with the reason alone. Limit the read to
 * the end of this launch so an old failure never explains a new one. */
function hostFailure(log: string, logStart: number): string {
  try {
    const file = openSync(log, 'r');
    try {
      const end = fstatSync(file).size;
      const start = Math.max(logStart, end - 8192);
      if (start >= end) return '';
      const bytes = Buffer.alloc(end - start);
      const size = readSync(file, bytes, 0, bytes.length, start);
      return blockWords({ stderr: bytes.toString('utf8', 0, size) });
    } finally {
      closeSync(file);
    }
  } catch {
    return '';
  }
}

/** Writes the start and the boot of the host just started beside its
 * pid, as `cernanto-agent` reads them while this verb still holds the host by
 * its handle, so the pid asked about is the host's own. A start the
 * system does not tell leaves the record with the pid alone. */
async function recordIdentity(
  root: string,
  saved: DevRecord,
  child: ChildProcess,
): Promise<DevRecord> {
  const pid = child.pid;
  if (pid === undefined) return saved;
  // The record without a start of its own: `cernanto-agent` is asked what the
  // read tells of the pid, not whether it is a process written down.
  const bare: DevRecord = { ...saved, host: undefined };
  for (let ask = 0; ask < 10 && child.exitCode === null && child.signalCode === null; ask += 1) {
    const told = await measured(root, bare, pid).catch(() => undefined);
    if (told?.started !== undefined)
      return recordPids(root, saved, { host: pid }, { started: told.started, boot: told.boot });
    await pause(100);
  }
  return saved;
}

/** What the verb says once the plane is up: where it answers, that the
 * address is a screen too, and how the plane is parked. It opens no
 * browser: the verb runs in scripts and over ssh, where there is none.
 * @example upWords({baseUrl: 'http://127.0.0.1:7434', token: undefined})
 */
export function upWords(plane: Plane): string[] {
  return [
    `the local plane is up: ${plane.baseUrl}`,
    `open its UI in a browser: ${uiAddress(plane)} (or: cernanto ui)`,
    'park it with: cernanto dev down',
  ];
}

/** Starts or resumes the local plane and selects its existing public gateway.
 * @param io - Output and optional physical paths.
 * @returns Once the platform and its gateway answer.
 * @example await startNativeDev({say: console.log});
 */
export async function startNativeDev(io: NativeDevIo): Promise<void> {
  if (
    io.gatewayPort !== undefined &&
    (!Number.isSafeInteger(io.gatewayPort) || io.gatewayPort < 0 || io.gatewayPort > 65535)
  )
    throw new NativeDevFault("the local plane's port must be between 0 and 65535");
  // The local plane runs as whoever starts it, and an agent never runs
  // as root: a plane root started would hold a host that can start no
  // agent, and a wait that ends in nothing. Said here, before anything
  // is installed.
  if (runsAsRoot()) throw new NativeDevFault(ROOT_WORDS);
  const detail = io.progress === undefined ? io.say : silent;
  const root = rootOf(io);
  mkdirSync(root, { recursive: true, mode: 0o700 });
  let saved = savedPlane(root);
  // A plane that is up keeps the release it runs; the view is relaid
  // only under a parked plane, so a newer cli says what the running
  // plane is on and how to move it.
  const live = saved !== undefined && (await health(root, saved)) !== undefined;
  // After a host restart the original gateway may still be serving
  // on this port. The replacement host adopts it.
  if (saved === undefined && io.installRuntime) {
    const port = io.gatewayPort ?? 7434;
    if (port !== 0) await availablePort(port);
  }
  const release = resolve(
    io.releaseDir ?? (live && saved !== undefined ? saved.release : await releaseFor(io, detail)),
  );
  const version = viewVersion(release) ?? CLI_VERSION;
  if (
    live &&
    io.releaseDir === undefined &&
    treeRelease() === undefined &&
    version !== CLI_VERSION
  ) {
    io.say(
      `The runtime is running Cernanto ${version}. Run cernanto dev down and then cernanto dev to use ${CLI_VERSION}.`,
    );
  }
  if (!existsSync(blockProgram(release)) || !existsSync(join(release, 'cernanto', '.cern')))
    throw new NativeDevFault(
      `the release at ${release} is not complete; in a checkout, run pnpm run build first`,
    );
  if (saved !== undefined && saved.release !== release)
    throw new NativeDevFault(
      'this plane belongs to a different release directory; start it with its original release',
    );
  saved ??= await newRecord(root, release, io.gatewayPort ?? 7434);
  // Before the host starts: the token the gateway reads, the proofs'
  // file of a second plane.
  mintOperatorToken(root);
  writeMachineFile(root, saved);
  // A host that died since the last command is said once, with where
  // its log is: nothing of the plane starts it again by itself. The
  // reason for an early exit belongs to the start that observed it.
  const log = join(root, HOST_LOG);
  const died = saved.pids?.host;
  if (died !== undefined && (await health(root, saved)) === undefined) {
    io.say(`the local plane's host (pid ${String(died)}) is not running; its log: ${log}`);
    saved = recordPids(root, saved, { host: undefined });
  }
  let child: ChildProcess | undefined;
  let logStart = 0;
  io.progress?.begin('gateway');
  detail('starting the local plane');
  let deadline = Date.now() + 300000;
  let nextNotice = Date.now() + 15000;
  let last: Health | undefined;
  for (;;) {
    // The host this command started is held by its handle while the
    // command runs, and an end the handle tells is the host's own,
    // whatever stands at its pid since: the record names it no more.
    if (child !== undefined && (child.exitCode !== null || child.signalCode !== null)) {
      recordPids(root, saved, { host: undefined });
      const reason = hostFailure(log, logStart);
      const exit = child.signalCode ?? `code ${String(child.exitCode)}`;
      throw new NativeDevFault(
        `the local plane's host exited (${exit})${reason ? `: ${reason}` : ''}; its log: ${log}`,
      );
    }
    last = await health(root, saved);
    if (last !== undefined && (await gatewayAnswers(last.gateway))) break;
    if (last === undefined && child === undefined) {
      putBackSettingsAndLogins(root, io.say);
      ({ child, logStart } = await startHost(root, saved));
      saved = recordPids(root, saved, { host: child.pid });
      saved = await recordIdentity(root, saved, child);
      deadline = Date.now() + 300000;
    }
    if (Date.now() >= deadline)
      throw new NativeDevFault(
        `the local plane did not become ready; its host's log: ${log}; cernanto dev starts it again`,
      );
    if (!io.progress && Date.now() >= nextNotice) {
      io.say(
        last === undefined ? 'Waiting for the local runtime...' : 'Waiting for the gateway...',
      );
      nextNotice = Date.now() + 15000;
    }
    await pause(100);
  }

  const token = operatorTokenOf(root);
  const plane: Plane = { baseUrl: last.gateway, token };
  // The gateway's ready word comes a moment before its listener answers:
  // the health read is asked again for a few seconds before the plane
  // is called not ready.
  const healthDeadline = Date.now() + 10000;
  for (;;) {
    try {
      const response = await fetch(`${last.gateway}/healthz`, {
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) break;
    } catch {
      // Not answering yet.
    }
    if (Date.now() >= healthDeadline)
      throw new NativeDevFault('the local plane is not ready; run cernanto dev again');
    await pause(50);
  }
  saveContext('local', { server: plane.baseUrl, token });
  io.progress?.begin('prepare');
  // The seed's first processes may still be taking their inboxes when
  // the landing reaches them: a "not deployed yet" refusal in this
  // window is waited out.
  const landingDeadline = Date.now() + 120000;
  for (;;) {
    try {
      await landPlatform(saved.release, plane, io.say, detail, io.progress);
      break;
    } catch (error) {
      const words = error instanceof Error ? error.message : String(error);
      if (!/is not deployed yet/.test(words) || Date.now() >= landingDeadline) throw error;
      await pause(250);
    }
  }
  io.progress?.begin('agents');
  await awaitPlatform(plane, io.say, root, io.progress);
  io.progress?.end();
  if (io.afterUp) await io.afterUp(plane, version);
  else for (const line of upWords(plane)) io.say(line);
}

/** The workspace a release's packages are landed from: the real folder
 * behind the release's agent tree, with the marker beside it. The tree
 * is that folder itself; an installed release is a view of links, and
 * the landing walks a workspace by what its folders resolve to, so the
 * view's own root would refuse its linked tree as lying outside. A
 * release without the tree answers its root, for the landing to refuse
 * in its own words. */
export function releaseWorkspace(release: string): string {
  try {
    return dirname(realpathSync(join(release, 'cernanto')));
  } catch {
    return release;
  }
}

/**
 * The release's entries: the release's packages, the workspace at the
 * release's root (its marker names the folder; on an installed release
 * the real folder behind the view's link), are landed onto the
 * plane by the cli's own landing road as they are, dependencies
 * first. On a fresh plane the entries are born and the controller
 * converges every agent the bring-up did not boot; on a warm one the
 * same content keeps every running version; a package the tree
 * moved rolls its agent. A package that is not current for its source
 * stops here in words naming the deploy that recompiles it.
 */
async function landPlatform(
  release: string,
  plane: Plane,
  say: (line: string) => void,
  detail: (line: string) => void,
  progress?: DevProgress,
): Promise<void> {
  const agentsRoot = releaseWorkspace(release);
  const onPrepared = (completed: number, total: number): void => {
    progress?.update('prepare', completed, total);
    if (completed === total) progress?.begin('register');
  };
  // An installed release carries its platform as a platform folder,
  // which lands by its record: exactly the packages the record names,
  // as the installed packages of the platform's publisher. The tree
  // carries no record: its packages stand beside their sources and land
  // by the workspace road below, as the author's own.
  if (existsSync(join(agentsRoot, PLATFORM_RELEASE_FILE))) {
    const platform = readPlatformFolder(agentsRoot);
    detail(
      `landing the platform release ${platform.body.version}: ${String(platform.packages.length)} packages`,
    );
    const landing = await landPlatformFolder(platformClient(plane), platform, onPrepared);
    for (const warning of landing.warnings) say(`warning: ${warning}`);
    detail(`the platform release ${platform.body.version} is landed; the plane converges it`);
    return;
  }
  const targets = workspaceAgentIds(agentsRoot);
  detail(`landing the release's ${String(targets.length)} packages`);
  // The tree's packages land as they are: they are consistent among
  // themselves (every pin held to the tree), whatever a source under edit
  // says.
  const landing = await landPackages(platformClient(plane), targets, {
    agentsRoot,
    asTheyAre: true,
    onPrepared,
  });
  detail(
    `the release's ${String(landing.landed.length)} packages are landed; the plane converges them`,
  );
  for (const one of landing.toCompile)
    say(`${one.agentId}: ${one.reason}; deploy it: ${pasted('deploy', one.agentId, one.agentId)}`);
  // A source or a granted file that moved since its package was compiled is
  // named with the deploy that recompiles it.
  const tree = treePackages(agentsRoot);
  for (const agentId of targets) {
    const strict = packageCurrency(agentsRoot, agentId, tree);
    if (!strict.current && packageCurrency(agentsRoot, agentId, tree, { asItIs: true }).current)
      say(`${agentId}: ${strict.reason}; deploy it: ${pasted('deploy', agentId, agentId)}`);
  }
}

/** The client the dev verb reaches the platform's agents with: in the
 * platform's own namespace, which stands on every plane, whatever
 * namespace the person's context keeps. A fresh plane has no other. */
function platformClient(plane: Plane): ServerClient {
  return new ServerClient(plane, PLATFORM_NAMESPACE);
}

function runnable(entry: AgentsResult['agents'][number]): boolean {
  return entry.type !== 'module' && entry.type !== 'interface';
}

/**
 * The platform's agents a start still waits for, by the plane's own
 * view, sorted. An agent that runs (a service, a task, a job, a worker)
 * is up when its newest version is active and runs what the plane holds
 * of it now: the package its entry names, composed with the modules
 * their entries name. An agent whose package a landing just replaced is
 * waited for until the version of the new package took the old one's
 * place, and one whose module moved until it is composed anew, so
 * nothing asked of the plane after the wait runs through a copy that is
 * about to leave. The host job is this verb's own process, which no
 * landing replaces, and an entry the plane made itself (a module
 * started by itself) is its own making: either is up with an active
 * version. WHILE THE PLANE SAYS A PIN IS STALE NO COMPOSITION IS WAITED
 * FOR: an agent that pins another contract of a module than the one
 * the plane holds is given no new version, so the module that moved
 * under it is never composed into it, and the plane's view does not say
 * which agents those are; the landing has named the deploy that cures
 * it.
 *
 * @param view - The plane's agents, their versions and its judgments, of the platform's namespace.
 * @returns The ids of the agents not up yet.
 * @example
 * pendingPlatform(await client.agents()); // => ['cernanto/api']
 */
export function pendingPlatform(
  view: Pick<AgentsResult, 'agents' | 'versions' | 'conditions'>,
): string[] {
  const held = new Map(view.agents.map((entry) => [entry.agentId, entry.digest]));
  const stalePins = view.conditions.some(
    (condition) => condition.type === 'ContractsCompatible' && condition.status === 'False',
  );
  const up = (entry: AgentsResult['agents'][number]): boolean => {
    const versions = view.versions.filter((version) => version.agentId === entry.agentId);
    if (entry.agentId === HOST_AGENT || entry.form !== undefined)
      return versions.some((version) => version.status === 'active');
    const newest = versions.sort((a, b) => b.version - a.version)[0];
    return (
      newest !== undefined &&
      newest.status === 'active' &&
      newest.digest === entry.digest &&
      (stalePins ||
        Object.entries(newest.composition ?? {}).every(([moduleId, digest]) => {
          const now = held.get(moduleId);
          return now === undefined || now === digest;
        }))
    );
  };
  return view.agents
    .filter((entry) => runnable(entry) && !up(entry))
    .map((entry) => entry.agentId)
    .sort();
}

/**
 * The platform is up when every runner entry of the release is up, as
 * `pendingPlatform` reads it: the bring-up's adopted ones and the ones
 * the controller planned after the landing. The wait reads the plane's
 * agents through the gateway four times a second, says what it still
 * waits for every fifteen seconds, and gives up after five minutes
 * naming the agents that never served.
 */
async function awaitPlatform(
  plane: Plane,
  say: (line: string) => void,
  root: string,
  progress?: DevProgress,
): Promise<void> {
  // The platform's agents are asked for by their namespace: a listing
  // with none named is the namespace `default`'s, which a fresh plane
  // holds nothing of, and a person's own agent that is still pending
  // there says nothing of whether the platform is up.
  const client = platformClient(plane);
  const deadline = Date.now() + 300000;
  let nextNotice = Date.now() + 15000;
  for (;;) {
    let pending: string[] = [];
    try {
      const view = await client.agents();
      pending = pendingPlatform(view);
      const total = view.agents.filter(runnable).length;
      progress?.update(
        'agents',
        total - pending.length,
        total,
        pending
          .slice(0, 2)
          .map((id) => id.replace(/^cernanto\//, ''))
          .join(', '),
      );
    } catch {
      pending = ["the plane's agents (not readable yet)"];
    }
    if (pending.length === 0) return;
    if (Date.now() >= deadline)
      throw new NativeDevFault(
        `the platform did not come up within five minutes; still waiting for ${pending.join(', ')}: inspect ${join(root, 'logs')} and cernanto ls -n ${PLATFORM_NAMESPACE}`,
      );
    if (!progress && Date.now() >= nextNotice) {
      say(
        `Waiting for platform agents: ${pending.slice(0, 4).join(', ')}${pending.length > 4 ? ` and ${String(pending.length - 4)} more` : ''}`,
      );
      nextNotice = Date.now() + 15000;
    }
    await pause(250);
  }
}

/** The grace `cernanto-agent`'s stop gives the copies when none is named. */
const HOST_GRACE_MS = 40000;

/** How long `cernanto-agent`'s stop may run past twice the grace: the host
 * job's own leaving after its copies, the last resorts, and the end of
 * a host job that would not take its word. */
const STOP_MARGIN_MS = 180000;

/** The words a failed command of `cernanto-agent` ended with: the last line
 * of its error stream that is no trace, without `cernanto-agent`'s own name. */
function blockWords(error: unknown): string {
  const said =
    error instanceof ExecutionFailure ? error.stderr : (error as { stderr?: unknown }).stderr;
  return typeof said === 'string'
    ? (said
        .split(/\r?\n/)
        .map((line) => line.replace(/^cernanto-agent: /, '').trim())
        .filter((line) => line !== '' && !line.startsWith('at '))
        .at(-1)
        ?.replace(/^\w*Error: /, '') ?? '')
    : '';
}

/** Ends the host this verb recorded, while a process is at its pid:
 * `cernanto-agent`'s `--end`, handed the pid with the start and the boot's
 * identity as far as the record has them, which `cernanto-agent` checks
 * before it looks under the pid or signals anything; under a stop with
 * no grace it is asked to end at once, with no term first. What a read
 * tells of a recorded process is `cernanto-agent`'s to say, whatever the
 * record holds: its word fails when anything is left, a host it cannot
 * vouch for among it (one whose record has the pid alone is such a
 * host), and so does this. A stop that could not say the host is gone
 * is no stop: the record goes on naming the host, and the plane's data
 * stays. */
async function endRecordedHost(root: string, saved: DevRecord, atOnce: boolean): Promise<void> {
  const pid = saved.pids?.host;
  if (pid === undefined || !processExists(pid)) return;
  try {
    await runProgram(
      process.execPath,
      [
        blockProgram(saved.release),
        '--end',
        ...(atOnce ? ['--at-once'] : []),
        String(pid),
        saved.host?.started ?? '',
        saved.host?.boot ?? '',
      ],
      { cwd: root, env: hostEnvironment(root), timeoutMs: 60000, maxBuffer: 1024 * 1024 },
    );
  } catch (error) {
    const words = blockWords(error);
    // What this command alone knows of the failure: its own record has
    // no start for the host, so no read will ever tell whose the
    // process is, and the stop goes on only once the pid is free.
    const untold =
      saved.host === undefined
        ? ` (this command's record of the host has no start to know it by: the stop goes on once no process is at the pid ${String(pid)})`
        : '';
    throw new NativeDevFault(
      `the local plane's host (pid ${String(pid)}) could not be ended${words === '' ? '' : `: ${words}`}${untold}; the plane's data is kept as it is`,
    );
  }
}

/** Says the host's stop word on the plane by `cernanto-agent`'s stop mode
 * (`cernanto-agent --stop`), with the grace when one is named; what
 * went wrong is said in `cernanto-agent`'s words, in place of the command
 * that ran it. */
async function sayStop(root: string, saved: DevRecord, graceMs: number | undefined): Promise<void> {
  try {
    // `cernanto-agent`'s stop does the whole of it and answers when it is
    // done: the host job by its own process first, its stop word, its
    // leaving or its end, then every recorded copy that outlived it.
    await runProgram(
      process.execPath,
      [
        blockProgram(saved.release),
        '--stop',
        ...(graceMs === undefined ? [] : ['--grace', String(graceMs)]),
      ],
      {
        cwd: root,
        env: hostEnvironment(root),
        timeoutMs: 2 * (graceMs ?? HOST_GRACE_MS) + STOP_MARGIN_MS,
        maxBuffer: 1024 * 1024,
      },
    );
  } catch (error) {
    const words = blockWords(error);
    // A process that could not be verified is most often one that ended
    // long ago, whose number the system will not tell about while
    // another program holds it. A restart of the computer frees it, and
    // ends whatever of the plane still ran.
    const next = words.includes('could not be verified')
      ? '. Restart the computer, then run the command again'
      : '';
    throw new NativeDevFault(
      words === ''
        ? 'the local plane could not be stopped; run cernanto dev down again'
        : `the local plane did not stop: ${words}; its data is kept as it is${next}`,
    );
  }
}

/** Asks the release that made a plane this cli does not read to stop
 * it: `cernanto-agent` of the release folder that plane's record still
 * names, where one stands there, run with a stop of no grace, as this
 * cli's own reset stops its plane. After an upgrade that folder is
 * still the earlier release's until the next start lays this one's.
 * Answers whether that plane was stopped; a program that is not there
 * answers no without a word, and a stop it could not make is said in
 * its words. */
async function stoppedByItsMaker(root: string, io: NativeDevIo): Promise<boolean> {
  let program: string;
  try {
    const saved: unknown = JSON.parse(readFileSync(join(root, RECORD_FILE), 'utf8'));
    const release = isRecord(saved) ? saved['release'] : undefined;
    if (typeof release !== 'string' || release === '') return false;
    program = blockProgram(release);
  } catch {
    return false;
  }
  if (!existsSync(program)) return false;
  try {
    await runProgram(process.execPath, [program, '--stop', '--grace', '0'], {
      cwd: root,
      env: hostEnvironment(root),
      timeoutMs: STOP_MARGIN_MS,
      maxBuffer: 1024 * 1024,
    });
  } catch (error) {
    const words = blockWords(error);
    io.say(`the release that made that plane could not stop it${words === '' ? '' : `: ${words}`}`);
    return false;
  }
  io.say('the release that made that plane stopped what of it still ran');
  return true;
}

/** Stops owned local processes while retaining the plane's data and versions.
 * @param io - Output and optional data directory.
 * @param options - `graceMs`: the grace the copies get to drain before
 *   the host's last resort; the host's own, forty seconds, when absent.
 *   A stop with none ends every copy at once: the wipe that follows
 *   keeps nothing a drain would finish. `removes`: the stop is the
 *   reset's, which removes the data after it, so the stop says
 *   nothing of what becomes of the data: that is said by whoever
 *   decides it, once, the stop that keeps it or the reset.
 * @example await stopNativeDev({say: console.log});
 */
export async function stopNativeDev(
  io: NativeDevIo,
  options: { graceMs?: number; removes?: boolean } = {},
): Promise<void> {
  const root = rootOf(io);
  const keeps = options.removes !== true;
  let saved: DevRecord | undefined;
  try {
    saved = savedPlane(root);
  } catch (error) {
    if (!(error instanceof UnreadPlaneFault)) throw error;
    // A plane this cli does not read takes no word from it, and this
    // cli knows none of its processes: nothing of it is ended, and its
    // data is left as it is for the reset that removes it. The reset
    // itself hears what stands there, without being pointed at itself.
    io.say(keeps ? error.message : error.fact);
    // THE RELEASE THAT MADE IT STOPS IT, FOR THE RESET: the one verb
    // that takes such a plane away asks that release's own program,
    // which reads that plane's records, to stop what of it still runs.
    if (!keeps && (await stoppedByItsMaker(root, io))) return;
    io.say(
      `what of that plane still runs is not known to this version and is left as it is${keeps ? '; its data is retained' : ''}`,
    );
    return;
  }
  if (saved === undefined) {
    io.say('the local plane is stopped');
    return;
  }
  io.say('stopping the local plane');
  const notice = setInterval(() => {
    io.say('waiting for local processes to stop');
  }, 15000);
  const record = saved;
  // The stop is `cernanto-agent`'s: the host job is known by its own process,
  // takes its stop word, stops every copy here in order within the
  // grace, ends the stragglers by the last resort and leaves; a host
  // job that is gone left its recorded copies, which `cernanto-agent` stops
  // by their records. Answers whether the plane took the word: one
  // written in another shape (an earlier release's format) takes none
  // from this release, which refuses to open it.
  const stopByTheRecords = async (): Promise<boolean> => {
    try {
      await sayStop(root, record, options.graceMs);
      return true;
    } catch (error) {
      if (!(error instanceof NativeDevFault && /written in another shape/.test(error.message)))
        throw error;
      return false;
    }
  };
  let read: boolean;
  try {
    read = await stopByTheRecords();
    // A plane whose records are not read: the host this command
    // recorded is ended below, and what else of that plane runs is not
    // known here, so nothing is said to be stopped.
    if (!read)
      io.say(
        'the local plane was written in another shape and takes no word from this release: the host this command recorded is ended, and what else of that plane still runs is not known here',
      );
    // The host this command started, when it still runs: one `cernanto-agent`
    // could not know by the plane's records is known by this command's
    // own record of it. A host that lived through `cernanto-agent`'s stop may
    // have taken its place on the plane and started copies after it,
    // and copies are stopped by their records only once their host is
    // dead: so `cernanto-agent`'s stop is asked once more after that host's
    // end.
    if (record.pids?.host !== undefined) {
      proved.delete(record.pids.host);
      if ((await health(root, record)) !== undefined) {
        await endRecordedHost(root, record, options.graceMs === 0);
        if (read) await stopByTheRecords();
      }
    }
    recordPids(root, record, { host: undefined });
  } finally {
    clearInterval(notice);
  }
  if (read) io.say(`the local plane is stopped${keeps ? '; its data is retained' : ''}`);
  else if (keeps) io.say("the local plane's data is retained");
}

/** The plane's file of records, under its root. */
const PLANE_FILE = 'plane.sqlite';

/** Where a reset keeps the plane's settings and logins while the plane
 * is removed: a file beside the plane's folder, which the next start
 * lays in the fresh folder before its host starts. */
function keptFileOf(root: string): string {
  return `${root}.kept.sqlite`;
}

/** Keeps the settings and the logins of a stopped plane: a copy of the
 * plane's file of records, with every table but the records' and every
 * record but the configuration's and the auth agent's (the key the
 * logins are sealed under among them) taken out. A plane with no such
 * file keeps nothing, and a file an earlier reset kept stays. Answers
 * whether a kept file stands. */
async function keepSettingsAndLogins(root: string): Promise<boolean> {
  const plane = join(root, PLANE_FILE);
  const kept = keptFileOf(root);
  if (!existsSync(plane)) return existsSync(kept);
  rmSync(kept, { force: true });
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const source = new DatabaseSync(plane);
    try {
      source.prepare('VACUUM INTO ?').run(kept);
    } finally {
      source.close();
    }
    const copy = new DatabaseSync(kept);
    try {
      const tables = copy
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> 'documents'",
        )
        .all() as { name: string }[];
      for (const { name } of tables) copy.exec(`DROP TABLE "${name.replaceAll('"', '""')}"`);
      copy.exec(
        "DELETE FROM documents WHERE substr(key, 1, 7) <> 'config/' AND substr(key, 1, 5) <> 'auth/'",
      );
      copy.exec('VACUUM');
    } finally {
      copy.close();
    }
    chmodSync(kept, 0o600);
    return true;
  } catch (error) {
    rmSync(kept, { force: true });
    throw new NativeDevFault(
      `the settings and logins of the local plane could not be kept (${error instanceof Error ? error.message : String(error)}); nothing was removed: cernanto dev reset --purge removes them with the rest`,
    );
  }
}

/** Lays the settings and the logins a reset kept into the plane's
 * folder before its host starts, while the folder has no file of
 * records: the host opens it as a fresh plane's. */
function putBackSettingsAndLogins(root: string, say: (line: string) => void): void {
  const kept = keptFileOf(root);
  if (!existsSync(kept) || existsSync(join(root, PLANE_FILE))) return;
  renameHeld(kept, join(root, PLANE_FILE));
  say('the settings and logins the reset kept are put back');
}

/** Moves a plane's folder aside for its removal, the one moment the
 * data leaves. A SYSTEM THAT WILL NOT MOVE THE FOLDER IS SAID IN
 * WORDS, AND NOTHING IS REMOVED: where a folder in use cannot be moved,
 * one process that still runs from it holds the whole of it, and that
 * is a process of the plane the stop could not end, or, for a plane
 * another version made, one this cli never knew of. The move is tried
 * for ten seconds first, since a process that was just ended holds its
 * files for a moment more. */
function moveAside(root: string, aside: string): void {
  try {
    renameHeld(root, aside, 10000);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? '';
    if (!['EPERM', 'EBUSY', 'EACCES'].includes(code)) throw error;
    throw new NativeDevFault(
      `the folder of the local plane at ${root} could not be moved away to be removed (the system answered ${code}): a process that still runs from it holds it, most likely a copy that plane left running, or this account may not change the folder it stands in; nothing was removed: end what still runs from that folder (or restart the machine), then run cernanto dev reset again`,
    );
  }
}

/** Removes a stopped local plane's data, optionally starting a fresh plane.
 * The processes are killed at once (nothing they would finish is kept),
 * the settings and the logins are kept beside the plane's folder unless
 * the reset purges them too, the data leaves under another name the same
 * moment, and its bytes go while the fresh plane starts.
 * @param io - Output and optional physical paths.
 * @param restart - Start again after removing the existing local data.
 * @param options - `purge`: remove the settings and the logins too.
 * @example await resetNativeDev({say: console.log}, true);
 */
export async function resetNativeDev(
  io: NativeDevIo,
  restart: boolean,
  options: { purge?: boolean } = {},
): Promise<void> {
  const root = rootOf(io);
  await stopNativeDev(io, { graceMs: 0, removes: true });
  // The settings and the logins are kept before anything is removed: a
  // keep that fails leaves the plane as it is.
  const kept = options.purge === true ? false : await keepSettingsAndLogins(root);
  const removals: Promise<void>[] = [];
  const asideOf = (name: string): boolean => name.startsWith(`${basename(root)}.removing-`);
  const removal = { recursive: true, force: true, ...REMOVAL_RETRIES };
  try {
    for (const name of readdirSync(dirname(root)))
      if (asideOf(name)) removals.push(rm(join(dirname(root), name), removal));
  } catch {
    // No parent folder yet: nothing was ever there.
  }
  // A plane's data is what its record marks, read by this cli or not:
  // the reset is the one verb that removes a plane another version made.
  if (existsSync(join(root, RECORD_FILE))) {
    const aside = `${root}.removing-${String(process.pid)}`;
    moveAside(root, aside);
    removals.push(rm(aside, removal));
  }
  // What an earlier reset kept goes with a purge once the plane itself
  // has left: a move the system refused has removed nothing.
  if (options.purge === true) rmSync(keptFileOf(root), { force: true });
  io.say(
    options.purge === true
      ? 'the local plane data was removed, its settings and logins with it'
      : kept
        ? 'the local plane data was removed; its settings and logins are kept (cernanto dev reset --purge removes them too)'
        : 'the local plane data was removed',
  );
  try {
    if (restart) await startNativeDev(io);
  } finally {
    await Promise.all(removals);
  }
}

export { assistantCommand, pathForAssistantTools, probeMachineLogin } from './assistant-tools.js';
export type { Assistant, AssistantMode, LoginProbe, LoginUnknown } from './assistant-tools.js';

/** What connects an assistant by hand, for a run with nobody to ask. */
const CONNECT_COMMANDS = `cernanto dev --assistant claude   or: cernanto dev --assistant codex, agy or grok   or a model API: ${MODEL_COMMANDS.join(' && ')}`;

/** Makes one the plane's coding assistant in the given mode: what compiles and
 * runtime judgments run on from now (the plane's binding, the default
 * of the coding assistants' interface, `cernanto/assistant/default`,
 * which the gateway writes). */
export async function setPlaneAssistant(
  plane: Plane,
  assistant: CommandAssistant,
  mode: AssistantMode,
): Promise<void> {
  unwrap(
    await gateway.assistantSet({
      client: gatewayClients(plane).client,
      body: { assistant, mode },
    }),
    '/v1/assistant',
  );
}

/** The plane's coding assistant, or undefined when none was selected. */
export async function planeAssistant(plane: Plane): Promise<AssistantView | undefined> {
  const result = await gateway.assistantView({ client: gatewayClients(plane).client });
  // A plane that did not answer at all is the transport's failure, in
  // the plain words every path speaks, and an answer that could not be
  // read is a failure too: what the plane holds is unknown, and a
  // selection is never written over it. A refusal reads as no coding assistant
  // selected.
  if (result.response === undefined && result.error instanceof Error) throw result.error;
  const lost = unread(result, '/v1/assistant');
  if (lost !== undefined) throw lost;
  if (!accepted(result) || result.data === undefined) return undefined;
  return result.data.assistant ?? undefined;
}

/** Test seams: the plane's selection, the machine-login probes, the
 * local sign-in and what makes a choice the plane's. */
export interface AssistantDeps {
  assistantOf?: (plane: Plane) => Promise<AssistantView | undefined>;
  probe?: (assistant: CommandAssistant) => Promise<LoginProbe>;
  signIn?: (assistant: CommandAssistant) => Promise<SignedIn>;
  select?: (plane: Plane, pick: AssistantPick, say: (line: string) => void) => Promise<void>;
  /** A folder holding the coding assistant tools by their words (a test's fakes);
   * the machine's own PATH otherwise. */
  binDir?: string;
}

type Resolved = Required<Omit<AssistantDeps, 'binDir'>>;

/** The words for a login check that could not tell. */
function unknownWords(assistant: CommandAssistant, unknown: LoginUnknown): string {
  return `coding assistant: could not check ${LOGIN_WORDS[assistant]} (${unknown.unknown}); nothing was signed in or bound; try again with: cernanto dev --assistant ${ASSISTANT_WORDS[assistant]}`;
}

function resolveDeps(deps: AssistantDeps): Resolved {
  const binDir = deps.binDir;
  return {
    assistantOf: deps.assistantOf ?? planeAssistant,
    probe:
      deps.probe ??
      ((assistant): Promise<LoginProbe> => Promise.resolve(probeMachineLogin(assistant, binDir))),
    signIn:
      deps.signIn ??
      ((assistant): Promise<SignedIn> => Promise.resolve(signInLocally(assistant, binDir))),
    select:
      deps.select ??
      (async (plane, { assistant, model }, say) => {
        // A model API is tried before it is kept: nothing else knows whether
        // its key and its model are right.
        if (assistant === 'opencode') {
          await checkAssistant(plane, say, {
            assistant,
            ...(model === undefined ? {} : { model }),
          });
        } else {
          await setPlaneAssistant(plane, assistant, 'plan');
        }
      }),
  };
}

/** Which machine logins the local plane can compile on, in the tools'
 * order (claude first, codex second, then agy and grok); `also` names
 * the next one signed in. A check that could not tell, ahead of every
 * one signed in, ends the discovery with nothing chosen: `unknown`
 * names it, since a check that could not tell is never read as no. */
export async function detectAssistant(
  probe: (assistant: CommandAssistant) => Promise<LoginProbe>,
): Promise<{
  assistant?: CommandAssistant;
  also?: CommandAssistant;
  unknown?: { assistant: CommandAssistant; probe: LoginUnknown };
}> {
  const signed: CommandAssistant[] = [];
  for (const assistant of Object.keys(TOOLS) as CommandAssistant[]) {
    const probed = await probe(assistant);
    if (probed === true) signed.push(assistant);
    else if (probed !== false && signed.length === 0) {
      return { unknown: { assistant, probe: probed } };
    }
  }
  const [first, second] = signed;
  if (first === undefined) return {};
  return second === undefined ? { assistant: first } : { assistant: first, also: second };
}

function foundLine(assistant: CommandAssistant, also?: CommandAssistant): string {
  const line = `coding assistant: ${ASSISTANT_WORDS[assistant]} (${LOGIN_WORDS[assistant]})`;
  return also === undefined
    ? line
    : `${line}; ${ASSISTANT_WORDS[also]} is available too; switch with: cernanto dev --assistant ${ASSISTANT_WORDS[also]}`;
}

/**
 * Makes sure the plane has a coding assistant before a compile is submitted. A
 * plane with a selection passes silently. Without one, this machine's
 * own logins decide, claude first, with one printed line and no
 * question; when nothing is signed in, a person at the terminal is asked,
 * as at the first `cernanto dev`, and a pipe refuses with the commands to
 * run.
 */
export async function ensureCompileAssistant(
  plane: Plane,
  io: ConnectIo | undefined,
  deps: AssistantDeps = {},
): Promise<string | undefined> {
  const resolved = resolveDeps(deps);
  const bound = await resolved.assistantOf(plane);
  if (bound !== undefined) return bound.assistant;
  const say = (line: string): void => io?.write(`${line}\n`);
  const found = await detectAssistant(resolved.probe);
  if (found.unknown !== undefined) {
    throw new CernantoError({
      kind: 'terminal',
      message: unknownWords(found.unknown.assistant, found.unknown.probe),
    });
  }
  if (found.assistant !== undefined) {
    if (!(await agreedToBind(io, found.assistant))) {
      throw new CernantoError({ kind: 'terminal', message: notBoundWords(found.assistant) });
    }
    await resolved.select(plane, { assistant: found.assistant }, say);
    say(foundLine(found.assistant, found.also));
    return found.assistant;
  }
  if (io === undefined) {
    throw new CernantoError({
      kind: 'terminal',
      message: `no coding assistant is connected, and a compile needs one to write the code; connect one with: ${CONNECT_COMMANDS}`,
    });
  }
  const pick = await askAssistant(io, resolved.signIn);
  await resolved.select(plane, pick, say);
  say(
    `the plane compiles and judges on ${pick.model === undefined ? ASSISTANT_WORDS[pick.assistant] : modelSetting(pick.model)}\n`,
  );
  return pick.assistant;
}

/** The compile's coding assistant guard: on a real terminal a plane with no ai
 * coding assistant connected offers the choice and connects one right here; a
 * pipe refuses with the command to run. Answers the name of the coding
 * assistant the plane binds, when it can tell. */
export async function ensureAssistant(plane: Plane): Promise<string | undefined> {
  return ensureCompileAssistant(plane, interactive() ? terminalIo() : undefined);
}

/** The local plane starts when a command needs it: a command on the
 * loopback plane that finds nothing listening starts the plane (one
 * line printed) and goes on. Registered by the program for every verb;
 * the `dev` verbs manage the plane themselves. */
export function startLocalPlaneWhenNeeded(): void {
  whenLoopbackDown(async () => {
    // The local plane is the local context's and no other's: a server
    // whose own plane answers on its loopback, logged in under a name
    // of its own, gets the failed request, never a plane beside its own.
    const context = currentContextName();
    if (context !== undefined && context !== 'local') return false;
    // The plane starts only where a release is, the tree or the runtime
    // the dev verb installed; a machine with neither hears what to do
    // instead of a start that cannot happen (the failed request then
    // says the plane is not running, in the same direction).
    if (treeRelease() === undefined && installedRelease() === undefined) {
      process.stderr.write(`${NO_RUNTIME_WORDS}\n`);
      return false;
    }
    process.stderr.write('starting the local plane\n');
    await startNativeDev({
      say: (line) => {
        if (line !== 'starting the local plane') process.stderr.write(`${line}\n`);
      },
    });
    return true;
  });
}

const ASSISTANTS: Record<string, Assistant> = {
  claude: 'claude-code',
  'claude-code': 'claude-code',
  codex: 'codex',
  agy: 'antigravity',
  antigravity: 'antigravity',
  gemini: 'antigravity',
  grok: 'grok-build',
  'grok-build': 'grok-build',
  opencode: 'opencode',
};

// Doctor never starts or installs a plane. In particular it cannot reach
// an unrelated server selected by the current context.
export async function runningLocalPlane(): Promise<Plane> {
  const root = rootOf({});
  const live = await health(root, savedPlane(root));
  if (!live || !(await gatewayAnswers(live.gateway))) {
    throw new NativeDevFault('The local runtime is not running. Start it with cernanto dev.');
  }
  return { baseUrl: live.gateway, token: operatorTokenOf(root) };
}

export function checkLocalSystem(say: (line: string) => void): void {
  if (runsAsRoot()) throw new NativeDevFault(ROOT_WORDS);
  checkSystem(say);
}

const silent = (): void => {};

/** A successful dev start is a short status once the user has seen the commands.
 * The address comes from the gateway and never contains the operator token. */
export function readyWords(
  version: string,
  gatewayUrl: string,
  assistant: string,
  first: boolean,
  elapsed?: string,
): string {
  if (!first) {
    return [
      `Cernanto ${version} is ready.`,
      `Gateway    ${gatewayUrl}`,
      `Assistant  ${assistant} (verified)`,
    ].join('\n');
  }
  return [
    '',
    'Cernanto is ready!' + (elapsed ? '  ' + elapsed + ' total' : ''),
    '',
    '  Compile an agent    cernanto compile <agent>',
    '  Deploy an agent     cernanto deploy <agent>',
    '  Call an agent       cernanto call <agent> <function>',
    '  Open the web UI     cernanto ui',
    '  Stop the runtime    cernanto dev down',
    '',
    `  Gateway             ${gatewayUrl}`,
  ].join('\n');
}

export function registerDev(program: Command): void {
  program
    .command('dev')
    .argument('[verb]', 'up (the default), down or reset')
    .option(
      '--assistant <name>',
      'verify and select claude, codex, agy or grok, or opencode for a model API. Selecting agy or grok accepts your personal rules for judgments and searches',
    )
    .option('--purge', 'with reset: remove the settings and the logins too')
    // The proofs' knobs: a plane of their own, off the help.
    .addOption(new Option('--data-dir <path>', 'the local plane data directory').hideHelp())
    .addOption(new Option('--release-dir <path>', 'the compiled release directory').hideHelp())
    .addOption(
      new Option('--port <port>', 'the local plane port (0 chooses an available port)').hideHelp(),
    )
    .addOption(
      new Option(
        '--registry <url>',
        'the packages host an install pulls the platform from',
      ).hideHelp(),
    )
    .description(
      'start and check the local runtime, UI and model access (uses provider quota), or stop or reset it',
    )
    .action(
      async (
        verb: string | undefined,
        options: {
          assistant?: string;
          purge?: boolean;
          dataDir?: string;
          releaseDir?: string;
          port?: string;
          registry?: string;
        },
      ) => {
        try {
          whenLoopbackDown(undefined);
          const io = {
            installRuntime: true,
            ...(options.dataDir === undefined ? {} : { dataDir: options.dataDir }),
            ...(options.releaseDir === undefined ? {} : { releaseDir: options.releaseDir }),
            ...(options.port === undefined ? {} : { gatewayPort: Number(options.port) }),
            ...(options.registry === undefined ? {} : { registry: options.registry }),
            say: (line: string) => {
              process.stdout.write(`${line}\n`);
            },
          };
          const assistant =
            options.assistant === undefined ||
            !Object.hasOwn(ASSISTANTS, options.assistant.toLowerCase())
              ? undefined
              : ASSISTANTS[options.assistant.toLowerCase()];
          if (options.assistant !== undefined && assistant === undefined) {
            throw new Error(
              `no coding assistant "${options.assistant}"; claude, codex, agy, grok or opencode`,
            );
          }
          if (assistant !== undefined && verb !== undefined && verb !== 'up') {
            throw new Error(
              `--assistant applies to cernanto dev; run: cernanto dev --assistant ${options.assistant ?? ''}`,
            );
          }
          if (options.purge === true && verb !== 'reset') {
            throw new Error(
              '--purge applies to cernanto dev reset; run: cernanto dev reset --purge',
            );
          }
          if (verb === 'down') {
            await stopNativeDev(io);
            return;
          }
          if (verb !== undefined && verb !== 'up' && verb !== 'reset') {
            throw new Error(`no dev verb "${verb}"; use up, down or reset`);
          }

          // Failed setup, automatic starts and doctor must not consume the guide.
          // A reset creates a fresh runtime and removes the marker.
          const shown = join(rootOf(io), 'quickstart-shown');
          const first = verb === 'reset' || !existsSync(shown);
          const progress = new DevProgress(first);
          const say = (line: string): void => {
            progress.line(line);
          };
          const milestone = first ? say : silent;
          progress.welcome(CLI_VERSION);
          checkLocalSystem(milestone);
          const afterUp = async (plane: Plane, version: string): Promise<void> => {
            await checkRuntime(plane, undefined, progress);
            milestone(`✓ Platform ready  ${progress.elapsed()} elapsed`);
            let verified: string;
            try {
              verified = await checkAssistant(plane, milestone, {
                progress,
                ...(assistant === undefined ? {} : { assistant }),
                ...(interactive() ? { io: terminalIo() } : {}),
              });
            } catch (error) {
              throw new NativeDevFault(
                'Development setup is incomplete. The local runtime is running.\n' +
                  (error instanceof Error ? error.message : String(error)) +
                  '\nGateway    ' +
                  plane.baseUrl,
              );
            }
            say(readyWords(version, plane.baseUrl, verified, first, progress.elapsed()));
            if (first) {
              // A concurrent start can have shown the same guide. Failure to
              // record it just means the next run prints the commands again.
              try {
                writeFileSync(shown, '', { flag: 'wx', mode: 0o600 });
              } catch {
                // The runtime and assistant have still been verified.
              }
            }
          };
          const startup = { ...io, say, progress, afterUp };
          try {
            if (verb === 'reset') {
              await resetNativeDev(startup, true, { purge: options.purge === true });
            } else {
              await startNativeDev(startup);
            }
          } catch (error) {
            progress.fail();
            throw error;
          } finally {
            progress.pause();
          }
        } catch (error) {
          fail(error);
        }
      },
    );
}
