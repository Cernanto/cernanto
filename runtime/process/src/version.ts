// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// A version's facts, as the controller orders them and the copy's
// slot record carries them under `launch`: `cernanto-agent` reads them off the
// record to know what to materialize and serve. A version whose
// facts name no package boots from the release: the materialize
// derives the package and the composition and `cernanto-agent` serves under
// them.

import { isWholeId } from '@cernanto/runtime-lib/serve';

/** A version's facts as the controller orders them. */
export interface VersionFacts {
  agentId: string;
  /** The version's identity, the plane-wide number the controller
   * gave it: a name alone, whatever port its copies listen on. */
  port: number;
  /** The agent's own version ordinal. */
  version: number;
  /** The package digest, `sha256:<hex>`; absent for the plane's first
   * processes, whose package the materialize derives from the
   * release's packages. */
  digest?: string | undefined;
  /** Module agent id to package digest; absent with the digest. */
  composition?: Record<string, string> | undefined;
  type: 'service' | 'task' | 'job' | 'worker';
  /** The function calls held at once. */
  slots?: number | undefined;
  /** How many copies of the version the plane runs; one where
   * absent. Each copy learns its own number from its record. */
  copies?: number | undefined;
  /** A worker's run number. */
  run?: number | undefined;
  /** The form the package is materialized in: `test`, the package
   * itself with its tests' mocks linked in place of the mocked edges
   * at every depth of the composition; `tester`, the package's tests
   * as a task with one function `run`; `standalone`, a module's
   * package as a service with no function of its own that links the
   * module. Absent, the package as itself. */
  form?: 'test' | 'tester' | 'standalone' | undefined;
  /** The pair's other id. For a tester: the id its tests call, the
   * target's test form served apart, or, for a module target, the id
   * the tester links the module under (its test-form entry, composed
   * into the tester). For a test form: the agent it stands for, the id
   * it calls its dependencies as. */
  testOf?: string | undefined;
  /** For either form of a pair: the canonical id of the agent the pair
   * verifies, which the process states on every call it makes. For a
   * standalone agent: the module it links. */
  target?: string | undefined;
  /** The life the version runs under: its journal and its traces
   * are kept under it. A launch that names none is answered the
   * life the agent's name stands under at the copy's start. */
  life?: string | undefined;
  /** The lives of the modules the version composes, each id to its
   * life. */
  lives?: Record<string, string> | undefined;
  /** What the agent's traces were set to: `on`, `debug` (the launcher
   * turns the agent's debug section on for it) or `off`. A launch that
   * names none leaves the reading to the runtime. */
  traces?: 'on' | 'debug' | 'off' | undefined;
  /** What the traces of the modules the version composes were set
   * to, each id to `on` or `off`: the modules a setting was made
   * for. */
  moduleTraces?: Record<string, 'on' | 'off'> | undefined;
}

const DIGEST = /^sha256:[a-f0-9]{64}$/;
const LIFE = /^[a-z0-9]{6,40}$/u;
const TYPES: readonly VersionFacts['type'][] = ['service', 'task', 'job', 'worker'];
const FORMS: readonly NonNullable<VersionFacts['form']>[] = ['test', 'tester', 'standalone'];
const TRACES: readonly NonNullable<VersionFacts['traces']>[] = ['on', 'debug', 'off'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

/** Reads a version's facts from their JSON (a slot record's launch);
 * refuses in words. A field the facts do not name is left where it is:
 * a record carries the plane's own beside. */
export function parseVersionFacts(value: unknown): VersionFacts {
  if (!isRecord(value)) throw new Error('the version facts are not an object');
  const {
    agentId,
    port,
    version,
    digest,
    composition,
    type,
    slots,
    copies,
    run,
    form,
    testOf,
    target,
    life,
    lives,
    traces,
    moduleTraces,
  } = value;
  if (typeof agentId !== 'string' || agentId === '')
    throw new Error('the version facts name no agent');
  // A launch names its agent, its test form's pair and a standalone
  // agent's module by their whole ids: an id alone names no namespace,
  // and none is read out of it.
  if (!isWholeId(agentId))
    throw new Error(`the version facts name "${agentId}", which is no agent's whole id`);
  if (!positive(port)) throw new Error('the version facts carry no port');
  if (!positive(version)) throw new Error('the version facts carry no version');
  if (digest !== undefined && (typeof digest !== 'string' || !DIGEST.test(digest)))
    throw new Error('the version facts carry an invalid package digest');
  if (composition !== undefined) {
    if (
      !isRecord(composition) ||
      Object.values(composition).some(
        (digest) => typeof digest !== 'string' || !DIGEST.test(digest),
      )
    )
      throw new Error('the version facts carry an invalid composition');
  }
  if (!TYPES.includes(type as VersionFacts['type']))
    throw new Error('the version facts carry no agent type');
  if (slots !== undefined && !positive(slots))
    throw new Error('the version facts carry invalid slots');
  if (copies !== undefined && !positive(copies))
    throw new Error('the version facts carry invalid copies');
  if (run !== undefined && (typeof run !== 'number' || !Number.isSafeInteger(run) || run < 0))
    throw new Error('the version facts carry an invalid run');
  if (form !== undefined && !FORMS.includes(form as NonNullable<VersionFacts['form']>))
    throw new Error('the version facts carry an unknown form');
  if (testOf !== undefined && (typeof testOf !== 'string' || !isWholeId(testOf)))
    throw new Error('the version facts carry an invalid testOf');
  if (testOf !== undefined && form === undefined)
    throw new Error('the version facts name a testOf without a form');
  if (target !== undefined && (typeof target !== 'string' || !isWholeId(target)))
    throw new Error('the version facts carry an invalid target');
  if (target !== undefined && form === undefined)
    throw new Error('the version facts name a target without a form');
  if (form === 'standalone' && target === undefined)
    throw new Error('the version facts name a standalone agent without its module');
  if (form === 'standalone' && testOf !== undefined)
    throw new Error('the version facts name a testOf for a standalone agent');
  if (form === 'standalone' && type !== 'service')
    throw new Error('the version facts name a standalone agent that is no service');
  if (life !== undefined && (typeof life !== 'string' || !LIFE.test(life)))
    throw new Error('the version facts carry an invalid life');
  if (
    lives !== undefined &&
    (!isRecord(lives) ||
      Object.values(lives).some((one) => typeof one !== 'string' || !LIFE.test(one)))
  )
    throw new Error('the version facts carry invalid lives');
  if (traces !== undefined && !TRACES.includes(traces as NonNullable<VersionFacts['traces']>))
    throw new Error('the version facts carry traces that are none of on, debug and off');
  if (
    moduleTraces !== undefined &&
    (!isRecord(moduleTraces) ||
      Object.values(moduleTraces).some((one) => one !== 'on' && one !== 'off'))
  )
    throw new Error("the version facts carry a module's traces that are neither on nor off");
  // So is every module and agent the launch names beside: a module of
  // its composition, an agent of its lives, a module of its traces.
  for (const [part, named] of [
    ['composition', composition],
    ['lives', lives],
    ['moduleTraces', moduleTraces],
  ] as const) {
    for (const key of Object.keys(named ?? {})) {
      if (!isWholeId(key))
        throw new Error(
          `the version facts name "${key}" in their ${part}, which is no agent's whole id`,
        );
    }
  }
  return {
    agentId,
    port,
    version,
    ...(digest === undefined ? {} : { digest }),
    ...(composition === undefined ? {} : { composition: composition as Record<string, string> }),
    type: type as VersionFacts['type'],
    ...(slots === undefined ? {} : { slots }),
    ...(copies === undefined ? {} : { copies }),
    ...(run === undefined ? {} : { run }),
    ...(form === undefined ? {} : { form: form as NonNullable<VersionFacts['form']> }),
    ...(testOf === undefined ? {} : { testOf }),
    ...(target === undefined ? {} : { target }),
    ...(life === undefined ? {} : { life }),
    ...(lives === undefined ? {} : { lives: lives as Record<string, string> }),
    ...(traces === undefined ? {} : { traces: traces as NonNullable<VersionFacts['traces']> }),
    ...(moduleTraces === undefined
      ? {}
      : { moduleTraces: moduleTraces as Record<string, 'on' | 'off'> }),
  };
}

/** What the materialize derives for a version whose facts name no
 * package: the release package's digest and the release's modules it
 * composes. */
export interface DerivedFacts {
  digest: string;
  composition: Record<string, string>;
}
