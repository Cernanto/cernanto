// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { initial, Refusal } from './model.js';
import type { Catalog, Run, Workspace } from './model.js';

// Admission and notification are separate. An admission is durable before
// any tab sees its call ID. Only the holder of the current epoch can commit
// worker results. BroadcastChannel only wakes a reader, it is not a journal.
type Head = Omit<Workspace, 'calls'> & { revisions: Record<string, number> };
export class Store {
  private revisions: Record<string, number> = {};
  readonly db: IDBDatabase;
  readonly bus: BroadcastChannel;
  readonly lock: string;
  snapshot: Workspace;
  listeners = new Set<(state: Workspace) => void>();
  onOwnership: (epoch: number | undefined) => void = () => {};
  private release: (() => void) | undefined;
  private heard = Date.now();
  private claiming = false;
  private active = true;
  private leader = false;
  private failures = new Set<(error: Refusal) => void>();
  onFailure(listener: (error: Refusal) => void) {
    this.failures.add(listener);
    return () => {
      this.failures.delete(listener);
    };
  }
  private storageFailed() {
    // A worker may already have changed its in-memory service. Discard the
    // instance and restore it from the last committed observation on recovery.
    const error = new Refusal(
      "Demo mode couldn't save this call. Free some browser storage and reload to resume.",
      503,
    );
    this.yield();
    for (const f of [...this.failures]) f(error);
    return error;
  }
  private constructor(db: IDBDatabase, name: string, initialState: Workspace) {
    this.db = db;
    this.bus = new BroadcastChannel(name);
    this.lock = name;
    this.snapshot = initialState;
  }
  static async open(cat: Catalog, workspaceId: string) {
    if (
      !('indexedDB' in globalThis) ||
      !('locks' in navigator) ||
      !('BroadcastChannel' in globalThis)
    )
      throw new Refusal(
        'Demo mode needs browser storage and Web Locks. Open the site over HTTPS or on localhost.',
        503,
      );
    const name = 'cernanto-demo:' + workspaceId;
    const db = await new Promise<IDBDatabase>((ok, no) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('journal');
        req.result.createObjectStore('calls');
      };
      req.onsuccess = () => {
        ok(req.result);
      };
      req.onerror = () => {
        no(new Error('Demo mode cannot open browser storage.'));
      };
    });
    const store = new Store(db, name, initial(cat));
    await store.update(() => undefined);
    store.start();
    return store;
  }
  // Each changed call has its own row. A deploy or a timer never has to
  // rewrite every prior attachment. A missed broadcast is harmless: compare
  // the committed revision for each call with the local copy in this tab.
  private transaction<T>(
    change: (w: Workspace) => T,
    writing: boolean,
    epoch?: number,
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['journal', 'calls'], writing ? 'readwrite' : 'readonly');
      const table = tx.objectStore('journal'),
        rows = tx.objectStore('calls');
      const request = table.get('workspace');
      let state: Workspace, result: T, failure: unknown, revisions: Record<string, number>;
      tx.onabort = () => {
        if (failure instanceof Error && !(failure instanceof DOMException)) {
          reject(failure);
          return;
        }
        this.bus.postMessage('storage-error');
        reject(this.storageFailed());
      };
      tx.oncomplete = () => {
        if (state.seq > this.snapshot.seq) {
          this.snapshot = state;
          this.revisions = revisions;
          for (const notify of [...this.listeners]) notify(state);
        }
        if (writing) this.bus.postMessage('changed');
        resolve(result);
      };
      request.onsuccess = () => {
        const head = request.result as Head | undefined;
        revisions = head?.revisions ?? {};
        const calls: Record<string, Run> = {};
        const apply = () => {
          try {
            const dirty = new Set<string>();
            // Copy only the rows a mutation touches. The committed snapshot stays
            // visible to stream readers until IndexedDB has completed the transaction.
            const tracked = writing
              ? new Proxy(calls, {
                  get: (_, prop: string) => {
                    if (Object.hasOwn(calls, prop) && !dirty.has(prop)) {
                      dirty.add(prop);
                      calls[prop] = structuredClone(calls[prop] as Run);
                    }
                    return calls[prop];
                  },
                  set: (_, prop: string, v: Run) => {
                    dirty.add(prop);
                    calls[prop] = v;
                    return true;
                  },
                  deleteProperty: (_, prop: string) => {
                    dirty.add(prop);
                    return Reflect.deleteProperty(calls, prop);
                  },
                })
              : calls;
            state = { ...(head ?? structuredClone(this.snapshot)), calls: tracked };
            if (
              state.workspaceVersion !== this.snapshot.workspaceVersion ||
              (epoch !== undefined && state.epoch !== epoch)
            )
              throw new Refusal('The workspace moved to another tab.', 409);
            result = change(state);
            state.calls = calls;
            if (!writing) return;
            state.seq++;
            for (const id of dirty) {
              const row = calls[id];
              if (row) {
                rows.put(row, id);
                revisions[id] = state.seq;
              } else {
                rows.delete(id);
                Reflect.deleteProperty(revisions, id);
              }
            }
            const { calls: unused, ...meta } = state;
            void unused;
            table.put({ ...meta, revisions }, 'workspace');
          } catch (e) {
            failure = e;
            tx.abort();
          }
        };
        const missing = [];
        for (const [id, rev] of Object.entries(revisions)) {
          // Reserve the insertion order used for service replay.
          calls[id] = this.snapshot.calls[id] as Run;
          if (this.revisions[id] !== rev || !Object.hasOwn(this.snapshot.calls, id))
            missing.push(id);
        }
        let pending = missing.length;
        if (!pending) apply();
        for (const id of missing) {
          const row = rows.get(id);
          row.onsuccess = () => {
            if (row.result === undefined) {
              tx.abort();
              return;
            }
            calls[id] = row.result as Run;
            if (!--pending) apply();
          };
        }
      };
    });
  }
  read() {
    return this.transaction(() => undefined, false);
  }
  update<T>(change: (w: Workspace) => T, epoch?: number) {
    return this.transaction(change, true, epoch);
  }
  watch(listener: (state: Workspace) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  private yield() {
    this.leader = false;
    this.onOwnership(undefined);
    this.release?.();
    this.release = undefined;
  }
  private isActive() {
    return this.active;
  }
  private claim(steal = false) {
    if (this.claiming || this.leader || !this.active) return;
    this.claiming = true;
    const observed = this.snapshot.epoch;
    void navigator.locks
      .request(this.lock, steal ? { steal: true } : { ifAvailable: true }, async (lock) => {
        if (!lock || !this.active) return;
        const epoch = await this.update((w) => {
          if (steal && w.epoch !== observed) throw new Refusal('A new writer is active.', 409);
          return ++w.epoch;
        });
        if (!this.isActive()) return;
        const until = new Promise<void>((done) => {
          this.release = done;
        });
        this.leader = true;
        this.onOwnership(epoch);
        this.bus.postMessage('alive');
        await until;
      })
      .catch(() => {
        this.yield();
      })
      .finally(() => {
        this.claiming = false;
      });
  }
  private start() {
    this.bus.onmessage = (e: MessageEvent<string>) => {
      if (e.data === 'changed') {
        if (this.leader) this.bus.postMessage('alive');
        void this.read().catch(() => {
          this.yield();
        });
      } else if (e.data === 'storage-error') this.storageFailed();
      else if (e.data === 'alive') this.heard = Date.now();
      else if (e.data === 'ping' && this.leader) this.bus.postMessage('alive');
      else if (e.data === 'handoff' && document.visibilityState === 'visible') this.claim();
    };
    const stop = () => {
      this.active = false;
      this.yield();
      this.bus.postMessage('handoff');
    };
    const resume = () => {
      this.active = true;
      this.heard = Date.now();
      this.bus.postMessage('ping');
      void this.read()
        .then(() => {
          this.claim();
        })
        .catch(() => {
          this.yield();
        });
    };
    document.addEventListener('freeze', stop);
    document.addEventListener('resume', resume);
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', resume);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) resume();
    });
    this.db.onversionchange = () => {
      stop();
      this.db.close();
      location.reload();
    };
    this.claim();
    setInterval(() => {
      if (!this.active) return;
      if (this.leader) {
        this.bus.postMessage('alive');
        return;
      }
      if (document.hidden) return;
      this.bus.postMessage('ping');
      const late = Date.now() - this.heard > 4000;
      this.claim(late);
      if (late) this.heard = Date.now();
    }, 1000);
  }
}
