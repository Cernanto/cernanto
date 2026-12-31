// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { channel } from 'node:diagnostics_channel';

import { interactive } from './output.js';

// A step ends only when its operation succeeds. In particular, getting all
// the packages onto the plane is separate from the controller admitting them.
const steps = {
  runtime: [
    'Installing the runtime with npm',
    'Runtime installed',
    'Waiting for npm to install the runtime',
  ],
  download: [
    'Downloading platform packages',
    'Platform packages verified',
    'Waiting for the package registry',
  ],
  gateway: ['Starting local services', 'Local services ready', 'Waiting for the local gateway'],
  prepare: [
    'Preparing platform packages',
    'Platform packages prepared',
    'Waiting for the local package store',
  ],
  register: [
    'Registering platform packages',
    'Platform packages registered',
    'Waiting for the controller to register packages',
  ],
  agents: ['Starting platform agents', 'Platform agents active', 'Waiting for platform agents'],
  ui: ['Checking the web UI', 'Web UI verified', 'Waiting for the web UI'],
  notebook: [
    'Opening the Welcome notebook',
    'Welcome notebook available',
    'Waiting for the Welcome notebook',
  ],
  assistant: ['Checking assistant setup', 'Assistant connected', 'Waiting for assistant setup'],
  model: ['Checking model access', 'Model access verified', 'Waiting for the model to answer'],
} as const;

type Step = keyof typeof steps;
type Count = { completed: number; total: number };

/** Timings for local profilers. Keep provider output, user input and secrets
 * out of this channel, including on failure. */
export interface DevProgressEvent {
  step: Step;
  status: 'start' | 'progress' | 'complete' | 'failed';
  elapsedMs: number;
  durationMs: number;
  count?: Count;
}

const events = channel('cernanto.dev.progress');
const frames = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
const clear = '\r\x1b[2K';
const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)}s`;

interface Display {
  terminal: boolean;
  columns: () => number;
  write: (text: string) => void;
  now: () => number;
}

interface Active {
  step: Step;
  start: number;
  lastChange: number;
  lastNotice: number;
  count?: Count;
  pending?: string;
}

/** One transient line on an interactive terminal. A pipe gets durable
 * milestones and occasional updates, with no cursor control. */
export class DevProgress {
  private readonly display: Display;
  private readonly first: boolean;
  private readonly start: number;
  private active: Active | undefined;
  private timer: NodeJS.Timeout | undefined;
  private drawn = false;

  constructor(
    first: boolean,
    display: Display = {
      terminal: interactive() && process.env['TERM'] !== 'dumb',
      columns: () => process.stdout.columns || 80,
      write: (text) => process.stdout.write(text),
      now: () => performance.now(),
    },
  ) {
    this.display = display;
    this.first = first;
    this.start = display.now();
  }

  elapsed(): string {
    return seconds(this.display.now() - this.start);
  }

  welcome(version: string): void {
    if (!this.first) return;
    this.line(
      (this.display.terminal ? 'Welcome to Cernanto ' : 'Starting Cernanto ') + version + '\n',
    );
  }

  /** Warnings and the setup guide can arrive between frames. */
  line(text: string): void {
    this.display.write((this.drawn ? clear : '') + text + '\n');
    this.drawn = false;
  }

  private emit(active: Active, status: DevProgressEvent['status']): void {
    if (!events.hasSubscribers) return;
    const now = this.display.now();
    events.publish({
      step: active.step,
      status,
      elapsedMs: Math.round(now - this.start),
      durationMs: Math.round(now - active.start),
      ...(active.count && { count: { ...active.count } }),
    } satisfies DevProgressEvent);
  }

  begin(step: Step, total?: number): void {
    if (this.active?.step === step) return;
    this.end();
    const now = this.display.now();
    this.active = {
      step,
      start: now,
      lastChange: now,
      lastNotice: now,
      ...(total === undefined ? {} : { count: { completed: 0, total } }),
    };
    this.emit(this.active, 'start');
    if (this.first && step === 'runtime') {
      this.line(
        this.display.terminal
          ? 'First setup downloads the runtime and dependencies. Later starts reuse them.\n'
          : 'Installing the runtime and platform packages...',
      );
    } else if (this.first && !this.display.terminal) this.line(steps[step][0] + '...');
    this.resume();
  }

  update(step: Step, completed: number, total: number, pending = ''): void {
    const active = this.active;
    if (!active || active.step !== step) return;
    if (
      active.count?.completed === completed &&
      active.count.total === total &&
      active.pending === pending
    )
      return;
    active.count = { completed, total };
    active.pending = pending;
    active.lastChange = this.display.now();
    this.emit(active, 'progress');
  }

  private count(active: Active): string {
    const count = active.count;
    return count ? ` (${count.completed}/${count.total})` : '';
  }

  private tick(): void {
    const active = this.active;
    if (!active) return;
    const now = this.display.now();
    const duration = now - active.start;
    const slow = now - active.lastChange >= 10_000;
    const [doing, , waiting] = steps[active.step];
    const title = slow ? waiting : doing;
    const pending = active.pending ? ' · ' + active.pending : '';
    const text = title + this.count(active) + pending;
    if (!this.display.terminal) {
      if (now - active.lastNotice >= 10_000) {
        this.line(`${text}  ${seconds(duration)} (${this.elapsed()} total)`);
        active.lastNotice = now;
      }
      return;
    }
    if (!this.first && duration < 500) return;
    const width = Math.max(0, this.display.columns() - 1);
    const clock =
      width >= 60 ? `  ${seconds(duration)} · ${this.elapsed()} total` : `  ${this.elapsed()}`;
    const room = Math.max(0, width - clock.length - 2);
    const label = text.length <= room ? text : text.slice(0, Math.max(0, room - 1)) + '…';
    const spinner = frames.charAt(Math.floor(duration / 100) % frames.length);
    this.display.write(clear + (spinner + ' ' + label + clock).slice(0, width));
    this.drawn = true;
  }

  /** Never repaint over a prompt, including masked credential input. */
  pause(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    if (this.drawn) this.display.write(clear);
    this.drawn = false;
  }

  resume(): void {
    if (!this.active || this.timer) return;
    this.tick();
    this.timer = setInterval(
      () => {
        this.tick();
      },
      this.display.terminal ? 100 : 1000,
    );
    this.timer.unref();
  }

  end(label?: string): void {
    this.finish(false, label);
  }

  fail(): void {
    this.finish(true);
  }

  private finish(failed: boolean, label?: string): void {
    const active = this.active;
    if (!active) return;
    this.pause();
    this.active = undefined;
    this.emit(active, failed ? 'failed' : 'complete');
    if (!this.first && !failed) return;
    const words = label ?? steps[active.step][failed ? 0 : 1];
    const message = (failed ? '✗ ' : '✓ ') + words + this.count(active);
    const width = this.display.terminal ? Math.min(44, this.display.columns() - 12) : 0;
    const duration = this.display.now() - active.start;
    this.line(message.padEnd(width) + '  ' + (duration < 100 ? '<0.1s' : seconds(duration)));
  }
}
