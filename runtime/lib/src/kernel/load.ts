// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Each copy measures process CPU consumed per elapsed step, up to one
// core. Work stalled in a synchronous wait consumes no CPU. If no call
// worked, report exactly zero even when the kernel used the processor.
// Keep the minimum over the add window and maximum over the longer
// close window. Each is absent until its window is complete.
//
// Once both CPU windows are zero, sampling sleeps until work begins.
// Reading a report from the host never starts a sampling timer.
//
// THE COPY'S MEMORY is the share of its heap's limit that the copy
// used after its last whole collection: what it needs, with what it no
// longer needs gone. A collection of the young objects alone leaves
// the rest of the heap as it was, garbage among it, and tells nothing.
// The copy counts the whole collections it took the figure after, so
// whoever reads two reports knows whether they tell of two collections
// or of one.
//
// Every span here is counted on the clock that tells time that passed:
// a correction of the wall clock changes no step. A machine that slept
// shows as a step, or as steps of the copy's silence, in which the copy
// did nothing, so neither figure rises by a sleep.

import { PerformanceObserver, constants } from 'node:perf_hooks';
import { getHeapStatistics } from 'node:v8';

import { wallElapsedMs } from './clock.js';

// The recent rate shown by ls and the longer scaling windows use one
// timer and one reading when their deadlines meet.
export const LOOK_AFTER_MS = 10_000;

interface Sample {
  at: number;
  used: number;
}

function share(from: Sample, to: Sample): number | undefined {
  const elapsed = to.at - from.at;
  const used = to.used - from.used;
  return elapsed > 0 && used >= 0 ? used / elapsed : undefined;
}

/** The step and the two times, as they reach a copy when it starts. */
export interface LoadSettings {
  /** The length of a step in milliseconds. */
  stepMs: number;
  /** The time to add, in steps. */
  addSteps: number;
  /** The time to close, in steps. */
  closeSteps: number;
}

const DEFAULTS: LoadSettings = { stepMs: 60_000, addSteps: 3, closeSteps: 15 };

/** What a copy says of its load. */
export interface LoadReport {
  /** The lowest load of the steps of the time to add, zero to one;
   * absent until the copy has served that many whole steps. */
  low?: number;
  /** The highest load of the steps of the time to close, zero to one;
   * absent until the copy has served that many whole steps. */
  high?: number;
  /** The share of its heap's limit the copy used after its last whole
   * collection, zero to one; absent until one ran. */
  memory?: number;
  /** How many whole collections the figure was taken after so far:
   * two reports that carry one number tell of one collection. Absent
   * until one ran. */
  collections?: number;
}

/** One copy's measure of its own load; a process holds one. */
export class LoadMeter {
  private settings: LoadSettings = DEFAULTS;
  /** The loads of the last whole steps, the newest last. */
  private readonly loads: number[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private step: Sample | undefined;
  private look: Sample | undefined;
  private started = false;
  cpuMillicores = 0;
  /** Whether a call was at work at some moment of the step under way. */
  private worked = false;
  private heapAfterCollection: number | undefined;
  private collectionsSeen = 0;
  private collections: PerformanceObserver | undefined;

  private readonly atWork: () => boolean;
  private readonly elapsed: () => number;

  constructor(atWork: () => boolean, elapsed: () => number = wallElapsedMs) {
    this.atWork = atWork;
    this.elapsed = elapsed;
  }

  /** The step and the two times the copy was started with. Read once,
   * before the copy serves: a copy counts over the times it was
   * started with. */
  configure(given: Partial<LoadSettings>): void {
    const whole = (value: unknown, least: number, fallback: number): number =>
      typeof value === 'number' && Number.isFinite(value) && value >= least
        ? Math.floor(value)
        : fallback;
    const addSteps = whole(given.addSteps, 1, DEFAULTS.addSteps);
    this.settings = {
      stepMs: whole(given.stepMs, 1000, DEFAULTS.stepMs),
      addSteps,
      closeSteps: Math.max(addSteps, whole(given.closeSteps, 1, DEFAULTS.closeSteps)),
    };
  }

  /** The copy serves: it steps from here on, until its figures rest. */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.loads.length = 0;
    this.cpuMillicores = 0;
    this.step = this.sample();
    this.look = this.step;
    this.worked = this.atWork();
    try {
      this.collections = new PerformanceObserver((list) => {
        if (!list.getEntries().some(wholeCollection)) return;
        this.heapAfterCollection = getHeapStatistics().used_heap_size;
        this.collectionsSeen += 1;
      });
      this.collections.observe({ entryTypes: ['gc'] });
    } catch {
      // A runtime that tells of no collection gives no memory figure.
    }
    this.schedule();
  }

  /** Resume both clocks before user code can block the event loop. */
  workBegins(): void {
    if (!this.started) return;
    this.worked = true;
    if (this.look) return;
    this.look = this.sample();
    this.step ??= this.look;
    this.schedule();
  }

  /** What the copy says of its load now. */
  report(): LoadReport {
    const { addSteps, closeSteps } = this.settings;
    const limit = getHeapStatistics().heap_size_limit;
    return {
      ...(this.loads.length >= addSteps
        ? { low: rounded(Math.min(...this.loads.slice(-addSteps))) }
        : {}),
      ...(this.loads.length >= closeSteps
        ? { high: rounded(Math.max(...this.loads.slice(-closeSteps))) }
        : {}),
      ...(this.heapAfterCollection === undefined || limit <= 0
        ? {}
        : {
            memory: rounded(Math.min(1, this.heapAfterCollection / limit)),
            collections: this.collectionsSeen,
          }),
    };
  }

  /** Ends the measure: no timer and no observer are left. */
  end(): void {
    this.started = false;
    this.step = undefined;
    this.look = undefined;
    this.cpuMillicores = 0;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    this.collections?.disconnect();
    this.collections = undefined;
  }

  private keep(load: number): void {
    this.loads.push(load);
    if (this.loads.length > this.settings.closeSteps) this.loads.shift();
  }

  /** Whether both figures have come to rest: the copy has served the
   * time to close, and every step of it was a step of no load. */
  private atRest(): boolean {
    const { closeSteps } = this.settings;
    return (
      this.loads.length >= closeSteps && this.loads.slice(-closeSteps).every((load) => load === 0)
    );
  }

  private sample(): Sample {
    const at = this.elapsed();
    const cpu = process.cpuUsage();
    return { at, used: (cpu.user + cpu.system) / 1000 };
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    const next = Math.min(
      this.step ? this.step.at + this.settings.stepMs : Infinity,
      this.look ? this.look.at + LOOK_AFTER_MS : Infinity,
    );
    if (!Number.isFinite(next)) return;
    this.timer = setTimeout(
      () => {
        this.measure(next);
      },
      Math.max(1, Math.ceil(next - this.elapsed())),
    );
    this.timer.unref();
  }

  private measure(deadline: number): void {
    this.timer = undefined;
    const sample = this.sample();
    // A late callback represents one longer interval, never multiple steps.
    const due = Math.max(deadline, sample.at);
    if (this.look && due >= this.look.at + LOOK_AFTER_MS) {
      this.cpuMillicores = Math.round((share(this.look, sample) ?? 0) * 1000);
      this.look = this.cpuMillicores > 0 || this.atWork() ? sample : undefined;
    }
    if (this.step && due >= this.step.at + this.settings.stepMs) {
      const rate = share(this.step, sample);
      const active = this.atWork();
      if (rate === undefined) this.loads.length = 0;
      else this.keep(this.worked || active ? Math.min(1, rate) : 0);
      this.worked = active;
      if (active || !this.atRest()) this.step = sample;
      else {
        this.step = undefined;
        this.look = undefined;
        this.cpuMillicores = 0;
      }
    }
    this.schedule();
  }
}

/** Whether an entry of the collector's tells of a whole collection,
 * the one that leaves in the heap only what the copy still needs. */
function wholeCollection(entry: object): boolean {
  const detail = (entry as { detail?: unknown }).detail as { kind?: unknown } | undefined;
  return detail?.kind === constants.NODE_PERFORMANCE_GC_MAJOR;
}

function rounded(share: number): number {
  return Math.round(share * 1000) / 1000;
}
