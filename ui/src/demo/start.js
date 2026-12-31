// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { counterLink, invoiceLink, supportLink } from './links.js';

// Stable bootstrap. A workspace always uses its original immutable modules.
const key = 'cernanto.demo-build';
const generationKey = 'cernanto.demo-generation';
const retired = 'cernanto.demo-retired.';
const latest = new URL('.', import.meta.url).pathname.split('/').at(-2);
const valid = (s) => /^[0-9a-f]{24}$/.test(s);
function pin() {
  const saved = localStorage.getItem(key);
  if (valid(saved)) return saved;
  if (!valid(latest)) throw Error('Missing demo release.');
  localStorage.setItem(key, latest);
  return latest;
}
const load = (tag, attrs) =>
  new Promise((done, fail) => {
    const el = Object.assign(document.createElement(tag), attrs);
    el.onload = done;
    el.onerror = () => fail(Error('Cannot load this demo release.'));
    document.head.append(el);
  });
// A saved workspace from before the first reset uses the original names.
// Both its IndexedDB files and its writer lock must move together.
function generation() {
  const suffix = localStorage.getItem(generationKey) ?? '';
  if (suffix && !/^:[a-f0-9-]{36}$/.test(suffix)) throw Error('Invalid demo workspace.');
  return suffix;
}

function drop(name) {
  return new Promise((done, fail) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = done;
    req.onerror = () => fail(req.error);
  });
}

// A suspended tab can hold an old connection indefinitely. Deletion stays
// queued until it closes. Retry on the next visit if the browser closed
// before completing both deletes. Never wait for cleanup on the boot path.
function cleanRetired() {
  for (const marker of Object.keys(localStorage)) {
    if (!marker.startsWith(retired)) continue;
    const id = marker.slice(retired.length);
    if (!/^[0-9a-f]{24}(?::[a-f0-9-]{36})?$/.test(id)) continue;
    const suffix = id.slice(24);
    if (suffix === generation()) continue;
    void Promise.all([drop('cernanto-demo:' + id), drop('cernanto.files' + suffix)])
      .then(() => localStorage.removeItem(marker))
      .catch(() => {}); // Keep the cleanup marker for the next visit.
  }
}

function resetWorkspace(id) {
  if (!valid(latest) || id !== pin() + generation())
    throw Error('The workspace changed. Reload this page.');
  const next = ':' + crypto.randomUUID();
  localStorage.setItem(retired + id, '1');
  // Keep the address book, appearance, and all per-platform storage.
  for (const store of [localStorage, sessionStorage])
    for (const name of Object.keys(store))
      if (
        /^cernanto\.(?:ns\.|all\.|plane(?:$|\.)|compile[.s]|draft[.s]|vibe\.|favorites|list\.last|screen\.last|sent|send\.last\.|namespace\.kind|map\.|notebook\.)/.test(
          name,
        )
      )
        store.removeItem(name);
  localStorage.setItem(key, latest);
  localStorage.setItem(generationKey, next);
}

// No database access, network requests or user interaction under this lock.
async function lock(fn) {
  if (!navigator.locks) return fn();
  try {
    return await navigator.locks.request(key, { signal: AbortSignal.timeout(5000) }, fn);
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError')
      throw Error('Another demo tab is still starting. Close it and reload this page.');
    throw error;
  }
}

// A new lesson can arrive while a saved workspace still uses an older
// release. Never replace its build, files or active calls to follow a link.
const lessonKey = (id) => 'cernanto.lesson-workspace.' + id;
async function lesson(id, name) {
  try {
    const response = await fetch('/assets/site/ui/' + id + '/books-default.json', {
      credentials: 'omit',
      redirect: 'error',
    });
    if (response.ok) return (await response.json()).docs.find((book) => book.name === name);
  } catch {
    // Keep the saved workspace available even if its catalog is offline.
  }
}

async function offerLesson(id, query) {
  if (id === latest || query.has('live')) return false;
  const name =
    /^#\/notebooks\/release\/([a-z0-9-]+)(?:\?|$)/.exec(location.hash)?.[1] ??
    (supportLink(query, location.hash) ? 'support-follow-up' : undefined);
  if (!name || (await lesson(id, name))) return false;
  const book = await lesson(latest, name);
  if (!book) return false;
  const box = document.createElement('main');
  box.style.cssText = 'margin:12vh auto;padding:24px;max-width:32rem;font:16px/1.55 system-ui';
  const heading = document.createElement('h1');
  heading.style.fontSize = '1.6rem';
  heading.textContent = book.title;
  const note = document.createElement('p');
  const existing = localStorage.getItem(lessonKey(latest)) === '1';
  note.textContent =
    'This notebook needs a newer demo. You can run it in a separate workspace. Your agents, files and drafts will stay in your saved workspace.';
  const open = document.createElement('button');
  open.textContent = existing ? 'Reopen lesson workspace' : 'Open in a new workspace';
  open.style.cssText =
    'background:#ff8a1f;color:#131b2c;padding:10px 16px;border:0;border-radius:6px;cursor:pointer;font:inherit;font-weight:600;margin:8px 16px 8px 0';
  open.onclick = () => {
    localStorage.setItem(lessonKey(latest), '1');
    const target = new URL(location.href);
    target.searchParams.set('workspace', latest);
    location.replace(target.href);
  };
  const back = document.createElement('a');
  back.href = '/ui';
  back.style.cssText = 'color:inherit;text-underline-offset:3px';
  back.textContent = 'Open saved workspace';
  box.append(heading, note, open, ' ', back);
  document.getElementById('root').replaceChildren(box);
  return true;
}

async function boot() {
  // A one-use handoff from the confirmed in-app action. No link, query
  // parameter or hash can trigger a reset, including a return from home.
  const requested = history.state?.resetDemo;
  if (requested !== undefined) {
    history.replaceState(null, '');
    document.getElementById('root').textContent = 'Resetting demo…';
  }
  const saved = await lock(() => {
    if (requested !== undefined) resetWorkspace(requested);
    return { id: pin(), suffix: generation() };
  });
  cleanRetired();
  const confirm = document.querySelector('[data-reset-demo]');
  if (confirm) {
    confirm.onclick = () => {
      if (
        !window.confirm(
          'Delete your demo agents, call history, files and drafts in this browser? Saved platform links stay.',
        )
      )
        return;
      confirm.disabled = true;
      lock(() => resetWorkspace(saved.id + saved.suffix))
        .then(() => location.replace('/ui#/notebooks/release/index'))
        .catch((error) => {
          confirm.disabled = false;
          document.querySelector('output').textContent = error.message;
        });
    };
    return;
  }
  const query = new URLSearchParams(location.search);
  const workspace = query.get('workspace');
  // Only a release the reader chose here may supply a second set of modules.
  // An exercise and the console it opens share the site's release, not the
  // visitor's pinned workspace. Never take an asset path from the address.
  const directCounter = !query.has('ns') && counterLink(location.hash);
  const exercise = query.get('exercise') ?? (directCounter ? 'people-8' : null);
  const practice =
    !query.has('live') && !workspace && exercise && /^[a-z0-9-]{1,64}-[0-9]{1,4}$/.test(exercise);
  const separate =
    !query.has('live') && valid(workspace) && localStorage.getItem(lessonKey(workspace)) === '1';
  const desk = invoiceLink(query);
  const id = desk || practice ? latest : separate ? workspace : saved.id;
  if (await offerLesson(id, query)) return;
  const suffix = separate ? ':lesson' : saved.suffix;
  if (separate || practice) document.documentElement.dataset.lessonWorkspace = id;
  if (practice && exercise) document.documentElement.dataset.exerciseWorkspace = exercise;
  document.documentElement.dataset.demoWorkspace = suffix;
  // A tab that had no open database may have missed versionchange.
  if (!desk && !practice && !separate && !query.has('live')) {
    const check = () => {
      if (generation() !== suffix) location.reload();
    };
    window.addEventListener('storage', (event) => {
      if (event.key === generationKey) check();
    });
    window.addEventListener('pageshow', check);
  }
  const base = '/assets/site/ui/' + id + '/';
  const response = await fetch(base + 'entry.json', { credentials: 'omit', redirect: 'error' });
  if (!response.ok) throw Error('This demo release is unavailable.');
  const { css, scripts } = await response.json();
  const url = (path) => {
    if (!path.startsWith(base) || path.includes('..')) throw Error('Invalid asset');
    return path;
  };
  await Promise.all(css.map((path) => load('link', { rel: 'stylesheet', href: url(path) })));
  for (const [path, module] of scripts)
    await load('script', { type: module ? 'module' : 'text/javascript', src: url(path) });
}
boot().catch((e) => {
  document.body.textContent = e.message + ' Open /ui-reset to reset the demo, or try reloading.';
});
