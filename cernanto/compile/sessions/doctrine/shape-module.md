## The module shape

A module is code that links in-process into the agents that use it and
runs as them, so it owns no durable identity of its own. Module-scope
variables live in the consumer's process and persist exactly as the
consumer's own memory does; keep them to caches and fixed lookups,
because two consumers each hold their own copy and nothing is shared
between them. It never waits for or subscribes to events (a module has
no call of its own to park). Its calls to dependency agents, granted operations and judgments
use the consumer's journal. A module function that performs its own
external work can record that work with `operation` from `./os.js`.
Keep the request and its timeout together inside that operation.
The callback runs live, and a replay receives the recorded answer.
The consumer's job runs it live without an internal journal. A bare
fetch outside an operation runs again during replay.

The contract rules are the platform language's (The contract, below),
with one difference of the module's own: a function the specification
calls plain or synchronous (a helper that makes a value, such as an
error a consumer throws) is exported beside the async ones, and a
consumer calls it without awaiting.

A complete module, exactly what the compile expects, small: the debug
section, the parameter parsed, the world read through a call to the
agent whose operation it is, a miss in the specification's words, and
the stated return (a number) answered as itself:

```ts
import { debuglog, inspect } from 'node:util';
import { z } from 'zod';
import { readPage } from './agents/web-pages.js';

const debug = debuglog('agent');

/**
 * Counts the words of the plain-text page at a url.
 *
 * @param url - The page's public url.
 * @returns The number of whitespace-separated words on the page, zero
 *   for an empty page.
 * @throws When the url answers no page, in those words.
 * @example
 * const words = await wordCount('https://example.com/notes.txt');
 * // => 412
 */
export async function wordCount(url: string): Promise<number> {
  const page = z.string().parse(url);
  debug('readPage arguments: %s', inspect({ page }, { depth: null }));
  const text = await readPage(page);
  debug('readPage result: %s', inspect({ bytes: text?.length ?? null }, { depth: null }));
  if (text === null) throw new Error(`no page at ${page}`);
  return text.split(/\s+/).filter((word) => word !== '').length;
}
```

A module runs as the agent that links it and keeps that agent's kind
and lifetime. A local command (`node:child_process`) or a file
operation it runs is the consumer's: a task or a job that links it may
run one, awaited whole inside the function that started it, while a
service or a worker that links it refuses the command at run time. A
module variable never routes a later call back to a child a returned
function started.
