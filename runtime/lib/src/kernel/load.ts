// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// THE COPY'S LOAD. A copy's load in a step is the share of that step in
// which it was busy: it had work to do and was not idle. It is read off
// the event loop, which is idle while every call of the copy waits for
// a model, an API or another agent, so a copy that only waits shows no
// load, and a copy whose calls compute shows it whatever processor
// share the machine gave it. A step in which no call of the copy was at
// work is a step of no load, whatever the loop did meanwhile for the
// runtime's own housekeeping: so a copy's rest is exact, on a machine
// under any load. The copy keeps the loads of its last whole
// steps and says two figures of them: the lowest of the steps of the
// time to add, which at least that much was needed throughout, and the
// highest of the steps of the time to close, which no more than that
// was needed at any moment. It has each figure only once it has served
// for that many whole steps.
//
// WHEN A COPY REPORTS. It steps from the moment it serves, and reports
// at each step's end, while a call of it is at work and after that
// until its two figures have come to rest at zero. Then it is silent,
// and sets no timer, until a call is at work again; the steps of its
// silence are steps of no load. Before the code of a call starts, or
// goes on after a wait, in a copy in which no call was at work, the
// copy says that a call of it runs, in the same turn: so a call that
// blocks the copy from its first line is seen as a copy that said it
// works and then says nothing more.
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

import { PerformanceObserver, constants, performance } from 'node:perf_hooks';
import { getHeapStatistics } from 'node:v8';

import { wallElapsedMs } from './clock.js';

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
  /** The whole steps the copy has served. */
  steps: number;
  /** Whether a call of the copy is at work now. */
  runs: boolean;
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
  private served = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private mark = performance.eventLoopUtilization();
  /** When the step under way began, or the last one ended. */
  private since = 0;
  private stepping = false;
  private started = false;
  /** Whether a call was at work at some moment of the step under way. */
  private worked = false;
  private heapAfterCollection: number | undefined;
  private collectionsSeen = 0;
  private collections: PerformanceObserver | undefined;

  private readonly atWork: () => boolean;
  private readonly say: () => void;
  private readonly elapsed: () => number;

  /** `atWork` says whether a call of the copy is at work, `say` writes
   * the copy's report in the turn it is called, and `elapsed` is the
   * clock that tells time that passed. */
  constructor(atWork: () => boolean, say: () => void, elapsed: () => number = wallElapsedMs) {
    this.atWork = atWork;
    this.say = say;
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
    this.since = this.elapsed();
    this.mark = performance.eventLoopUtilization();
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
    this.step();
  }

  /** A call of the copy is at work where none was: said in this very
   * turn, before the call's code runs, and the copy steps again. */
  workBegins(): void {
    if (!this.started) return;
    this.worked = true;
    if (!this.stepping) {
      // The steps of the silence were steps of no load.
      const silent = Math.floor((this.elapsed() - this.since) / this.settings.stepMs);
      for (let step = 0; step < Math.min(silent, this.settings.closeSteps); step += 1) this.keep(0);
      this.served += Math.max(0, silent - Math.min(silent, this.settings.closeSteps));
      this.since = this.elapsed();
      this.mark = performance.eventLoopUtilization();
      this.step();
    }
    this.say();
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
      steps: this.served,
      runs: this.atWork(),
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
    this.stepping = false;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    this.collections?.disconnect();
    this.collections = undefined;
  }

  private keep(load: number): void {
    this.loads.push(load);
    this.served += 1;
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

  private step(): void {
    this.stepping = true;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (!this.started) return;
      const used = performance.eventLoopUtilization(this.mark);
      this.mark = performance.eventLoopUtilization();
      this.since = this.elapsed();
      const atWork = this.atWork();
      this.keep(this.worked || atWork ? Math.min(1, Math.max(0, used.utilization)) : 0);
      this.worked = atWork;
      this.say();
      if (atWork || !this.atRest()) this.step();
      else this.stepping = false;
    }, this.settings.stepMs);
    this.timer.unref();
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
