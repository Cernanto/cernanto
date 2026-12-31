// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// One randomly named worker per connection. Keep the bearer in memory
// across namespace navigation. A disconnect clears it even with other ports.
let session: { origin: string; token: string } | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;
function forget() {
  session = undefined;
  clearTimeout(idle);
}
globalThis.addEventListener('connect', (event) => {
  const port = (event as MessageEvent).ports[0];
  if (!port) return;
  port.onmessage = (
    message: MessageEvent<{ origin: string; token?: string; forget?: boolean }>,
  ) => {
    const { origin, token, forget: drop } = message.data;
    if (drop) {
      forget();
      return;
    }
    if (!session && token) session = { origin, token };
    const current = session?.origin === origin ? session : undefined;
    clearTimeout(idle);
    idle = setTimeout(forget, 30 * 60_000);
    const reply = message.ports[0];
    reply?.postMessage(current?.token);
    reply?.close();
  };
});
export {};
