// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
// Only the static factories the website bundles for this demo can run here.
// No uploaded source, package, notebook, or expression is evaluated.
import { z } from 'zod';
import Papa from 'papaparse';
import { sha256Hex } from '../shared/sha256.js';
import { bytes, base64, decode, fields, words, unsupported, appBase } from './model.js';
import type { Fields } from './model.js';
import type { Command, WorkerCall, Notice } from './protocol.js';
import docs from './documents.json';

class Events {
  callbacks = new Map<string, Set<(v: unknown) => void>>();
  setMaxListeners() {}
  on(name: string, f: (v: unknown) => void) {
    const s = this.callbacks.get(name) ?? new Set<(v: unknown) => void>();
    s.add(f);
    this.callbacks.set(name, s);
  }
  once(name: string, f: (v: unknown) => void) {
    const cb = (x: unknown) => {
      this.off(name, cb);
      f(x);
    };
    this.on(name, cb);
  }
  off(name: string, f: (v: unknown) => void) {
    this.callbacks.get(name)?.delete(f);
  }
  emit(name: string, v: unknown) {
    for (const f of [...(this.callbacks.get(name) ?? [])]) f(v);
  }
}
class SamplePDF {
  data: Uint8Array;
  constructor(input: { data: Uint8Array }) {
    this.data = input.data;
  }
  getText() {
    const text = (docs as Record<string, string>)[sha256Hex(this.data)];
    if (!text) unsupported('this PDF. Use one of the supplied invoices');
    return { total: 1, text, pages: [{ num: 1, number: 1, text }] };
  }
  destroy() {}
}
function assetNames(files: WorkerCall['files']) {
  const paths: Fields = {};
  for (const path of Object.keys(files)) {
    const [key, ...tail] = path.split('/');
    if (!key) continue;
    if (tail.length) {
      const group = fields(paths[key]);
      group[tail.join('/')] = path;
      paths[key] = group;
    } else paths[key.replace(/[-.]([a-z])/g, (_, ch: string) => ch.toUpperCase())] = path;
  }
  return paths;
}
const responses = new Map<string, { resolve: (x: unknown) => void; reject: (e: Error) => void }>();
const cancels = new Map<string, AbortController>();
type Implementation = Record<string, (...args: unknown[]) => unknown>;
interface Scope {
  run: WorkerCall;
  slot: number;
  next: number;
  logs: number;
  cancel: AbortController;
}
function notice(s: Scope, body: Omit<Notice, 'id' | 'observations'> & Fields) {
  self.postMessage({ ...body, id: s.run.id, observations: s.run.observations });
}
function observe(s: Scope, kind: string, draw: () => string | number) {
  const slot = s.slot++;
  const seen = s.run.observations[slot];
  if (seen) {
    if (seen.kind !== kind) throw new Error('Cannot replay a different operation.');
    return seen.value;
  }
  const value = draw();
  s.run.observations.push({ kind, value });
  return value;
}
function ask(s: Scope, target: string, fn: string, args: unknown[]) {
  const ordinal = s.next++,
    key = s.run.id + '/' + String(ordinal);
  return new Promise<unknown>((resolve, reject) => {
    responses.set(key, { resolve, reject });
    notice(s, { type: 'call', target, fn, args, ordinal, key });
  });
}
function log(s: Scope, message: string, debug = false) {
  notice(s, { type: 'log', debug, message, ordinal: s.logs++ });
}
function api(current: () => Scope) {
  const instant = () => Number(observe(current(), 'clock', Date.now));
  class AgentDate extends Date {
    constructor(arg?: string | number) {
      super(arg === undefined ? instant() : arg);
    }
    static override now() {
      return instant();
    }
    static override [Symbol.hasInstance](x: unknown) {
      return x instanceof globalThis.Date;
    }
  }
  const timers = new Map<ReturnType<typeof setTimeout>, () => void>();
  function later(fn: () => void, delay: number) {
    const ctx = current();
    const due = Number(observe(ctx, 'timer', () => Date.now() + Math.max(0, delay)));
    notice(ctx, { type: 'snapshot' });
    const key = setTimeout(
      () => {
        timers.delete(key);
        if (!ctx.cancel.signal.aborted) fn();
      },
      Math.max(0, due - Date.now()),
    );
    timers.set(key, () => {
      clearTimeout(key);
    });
    return key;
  }
  const file = (name: string, encoding?: string) => {
    const data = current().run.files[name];
    if (!data) throw new Error('Unknown sample file: ' + name);
    return encoding ? decode(data) : buffer(data);
  };
  const buffer = (input: string | Uint8Array, encoding?: string) => {
    const data =
      typeof input === 'string'
        ? encoding === 'base64'
          ? bytes(input)
          : new TextEncoder().encode(input)
        : new Uint8Array(input);
    return Object.assign(data, {
      toString: (mode?: string) => (mode === 'base64' ? base64(data) : decode(data)),
    });
  };
  const run = current().run;
  const deps = new Map(run.dependencies.map((id) => [id.replaceAll('/', '-'), id]));
  const require = (name: string): unknown => {
    switch (name) {
      case 'zod':
        return { z };
      case 'node:util':
        return {
          inspect: (v: unknown) => JSON.stringify(v),
          debuglog:
            () =>
            (template: string, ...args: unknown[]) => {
              const context = current();
              if (!context.run.debug || context.run.replay) return;
              const message = template.replace(/%[sdjo]/g, () => String(args.shift()));
              log(context, message.slice(0, 4096), true);
            },
          isDeepStrictEqual: (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b),
        };
      case 'node:fs/promises':
      case 'node:fs':
        return { readFile: file, readFileSync: file };
      case 'node:events':
        return {
          EventEmitter: Events,
          once: (e: Events, k: string) =>
            new Promise((resolve) => {
              e.once(k, (x) => {
                resolve([x]);
              });
            }),
        };
      case 'node:crypto':
        return {
          createHash: () => {
            let data: Uint8Array = new Uint8Array();
            return {
              update: (v: Uint8Array) => {
                data = v;
              },
              digest: () => sha256Hex(data),
            };
          },
        };
      case 'pdf-parse':
        return {
          PDFParse: SamplePDF,
          FormatError: SyntaxError,
          InvalidPDFException: SyntaxError,
          PasswordException: SyntaxError,
        };
      case 'csv-parse/sync':
        return {
          parse: (data: Uint8Array) =>
            Papa.parse(decode(data), {
              header: true,
              skipEmptyLines: true,
              transform: (v) => v.trim(),
            }).data,
        };
      case './assets.js':
        return assetNames(run.files);
      case './os.js':
        return {
          caller: () => ({ agentId: current().run.caller, namespace: run.namespace }),
          digest: () => run.digest,
          callId: () => current().run.id,
          composition: () => run.composition,
        };
      case './openapi/raw.js':
        return {
          getV1Forecast: (v: unknown) => {
            const q = fields(fields(v)['query']);
            if (Number(q['latitude']) !== 52.52 || Number(q['longitude']) !== 13.41)
              unsupported('a live forecast. Try Berlin');
            log(current(), 'Demo · Berlin forecast sample, 3 October 2026');
            return {
              daily: {
                time: ['2026-10-02', '2026-10-03'],
                weather_code: [1, 80],
                temperature_2m_max: [16, 14.2],
                temperature_2m_min: [10, 7.9],
                precipitation_probability_max: [0, 40],
              },
            };
          },
        };
      case './mcp/deepwiki.js':
        return {
          readWikiStructure: () => ({ result: '1. React hooks' }),
          askWikiQuestion: ({ repoName, question }: { repoName: string; question: string }) => {
            if (repoName.toLowerCase() !== 'facebook/react' || !/useeffect/i.test(question))
              unsupported('this live repository lookup');
            log(
              current(),
              'Demo · React documentation sample. https://react.dev/reference/react/useEffect',
            );
            return {
              result:
                'Without a dependency array, React runs the effect after every commit, including the first render. See the React hooks documentation.',
            };
          },
        };
    }
    const target = deps.get(name.replace(/^\.\/agents\//, '').replace(/\.js$/, ''));
    if (!target) throw new Error('Unbound package dependency ' + name);
    const provider = target
      .split(/[/-]/g)
      .map((v, i) => (i ? v.charAt(0).toUpperCase() + v.slice(1) : v))
      .join('');
    const methods = (id: string): unknown =>
      new Proxy(
        {},
        {
          get: (_, method: string) =>
            method === 'then'
              ? undefined
              : (...args: unknown[]) => ask(current(), id, method, args),
        },
      );
    return new Proxy(
      {},
      {
        get: (_, method: string) => {
          if (method === provider)
            return (selected?: string, fallback?: string) => {
              const configured = current().run.config[target]?.['default'];
              const id =
                selected ?? (typeof configured === 'string' ? configured : (fallback ?? target));
              return Promise.resolve(methods(id));
            };
          return (...args: unknown[]) => ask(current(), target, method, args);
        },
      },
    );
  };
  const math = Object.create(Math) as Math;
  math.random = () => Number(observe(current(), 'random', Math.random));
  return [
    require,
    AgentDate,
    { randomUUID: () => observe(current(), 'uuid', () => crypto.randomUUID()) },
    { from: buffer },
    {
      log: (...msg: unknown[]) => {
        log(current(), msg.map(String).join(' '));
      },
    },
    later,
    (n: ReturnType<typeof setTimeout>) => {
      timers.get(n)?.();
      timers.delete(n);
    },
    {
      timeout: (ms: number) => {
        const ctx = current(),
          control = new AbortController();
        const timer = later(() => {
          control.abort(new DOMException('Expired', 'TimeoutError'));
        }, ms);
        ctx.cancel.signal.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            control.abort();
          },
          { once: true },
        );
        return control.signal;
      },
    },
    () => unsupported('live HTTP'),
    math,
  ] as const;
}
type Factory = (
  require: (name: string) => unknown,
  exports: Implementation,
  ...deps: unknown[]
) => void;
let service: Implementation | undefined;
let active: Scope;
function execute(run: WorkerCall, factory: Factory) {
  const s: Scope = { run, slot: 0, next: 0, logs: 0, cancel: new AbortController() };
  cancels.set(run.id, s.cancel);
  active = s;
  const done = (value: unknown, error?: string) => {
    cancels.delete(run.id);
    if (!run.replay) notice(s, { type: 'done', value, error });
  };
  try {
    const impl = run.service && service ? service : {};
    if (!run.service || !service) {
      const [require, ...dependencies] = api(run.service ? () => active : () => s);
      factory(require, impl, ...dependencies);
      if (run.service) service = impl;
    }
    const task = impl[run.fn];
    if (typeof task !== 'function') throw new Error('Missing function ' + run.fn);
    const result: unknown = task(...run.args);
    void Promise.resolve(result).then(
      (x) => {
        done(x);
      },
      (e: unknown) => {
        done(undefined, words(e));
      },
    );
  } catch (e) {
    done(undefined, words(e));
  }
}
let queue = Promise.resolve();
self.onmessage = (msg: MessageEvent<Command>) => {
  const data = msg.data;
  if (data.type === 'reply') {
    const f = responses.get(data.key);
    responses.delete(data.key);
    if (data.error) f?.reject(new Error(data.error));
    else f?.resolve(data.value);
    return;
  }
  if (data.type === 'cancel') {
    cancels.get(data.id)?.abort();
    return;
  }
  const run = data.run;
  queue = queue
    .then(async () => {
      if (!run.program || !/^[0-9a-f]{64}$/.test(run.program))
        throw new Error('Missing sample implementation.');
      const mod = (await import(
        /* @vite-ignore */ appBase + 'programs/' + run.program + '.js'
      )) as { default: Factory };
      execute(run, mod.default);
    })
    .catch((e: unknown) => {
      self.postMessage({
        type: 'done',
        id: run.id,
        error: words(e),
        observations: run.observations,
      });
    });
};
