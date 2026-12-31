// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Both views of the website's invoice desk share one simulator. They never
// borrow the visitor's saved demo, lesson storage, credentials or live server.
export const deskStart =
  '?desk=invoice&ns=invoice-demo#/map?agent=examples%2Fworkflows%2Finvoice-approval&uses=interfaces%2Femail';

export function openDesk(release: string) {
  const key = 'cernanto.invoice-desk.' + release;
  const mark = () => {
    const value = localStorage.getItem(key);
    return value && /^[a-f0-9-]{36}$/.test(value) ? ':' + value : '';
  };
  const suffix = ':desk' + mark();
  const prefix = key + suffix + '.';
  const restart = () => {
    history.replaceState(null, '', location.pathname + deskStart);
    location.reload();
  };
  const followReset = () => {
    if (suffix !== ':desk' + mark()) restart();
  };
  window.addEventListener('storage', (event) => {
    if (event.key === key) followReset();
  });
  window.addEventListener('pageshow', followReset);
  return {
    prefix,
    suffix,
    reset: () => {
      // Change the mark first. Deletion can wait for the other tabs to release
      // their databases, and an old worker can only write under the old mark.
      localStorage.setItem(key, crypto.randomUUID());
      for (const storage of [sessionStorage, localStorage])
        for (const item of Object.keys(storage))
          if (item.startsWith(prefix)) storage.removeItem(item);
      indexedDB.deleteDatabase('cernanto-demo:' + release + suffix);
      indexedDB.deleteDatabase(prefix + 'files' + suffix);
      restart();
    },
  };
}
