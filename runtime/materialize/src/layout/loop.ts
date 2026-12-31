// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// A LOOP AGENT'S LAYOUT. A package of the loop's target holds no code
// of the agent's own: where the materialize strips the types from an
// agent's code, it writes the body here, the same lines for every loop
// agent. The body hands the module that runs a loop what the version
// was laid from, and makes each call the model asks for through what
// the agent itself holds: the stub of an agent, the bind of an
// interface, the link of a module, the module of a granted server.
// Everything else of the folder is a task's, laid as it is for any
// package.

import { createHash } from 'node:crypto';

import type { LoopEntry } from '@cernanto/runtime-lib/serve';

import type { DeclaredFunction, DeclaredSurface } from './declarations.js';
import { accessorName, assertName, pickedFrom, stubFileName } from './glue.js';
import { lanesOf, mcpToolsOf, openApiServerLanesOf, servedFunctions } from './lanes.js';
import type { PackageSource } from './materialize-package.js';

/** One agent a loop's package pins, as its stub was written: the id the
 * package wrote, what the stub is, what the agent says it does, and the
 * contract the stub was made from. */
export interface LoopUse {
  written: string;
  kind: 'linked' | 'bind' | 'wire';
  description?: string | undefined;
  contract?: string | undefined;
  surface?: DeclaredSurface | undefined;
}

/** The functions the body asks of the module that runs a loop. */
const MODULE_FUNCTIONS = ['laid', 'open', 'next', 'close'] as const;

/** What an entry of the laid version is, by the stub its agent has. */
const KIND_OF_STUB = { wire: 'agent', bind: 'interface', linked: 'module' } as const;

/** The mark of a granted server in its key: the first twelve hex digits
 * of the digest of the grant's text. A module name is a short name and
 * no identity, and the grant's own text, which for a local server holds
 * its command and its environment words, is written nowhere. */
function grantMarkOf(server: string): string {
  return createHash('sha256').update(server, 'utf8').digest('hex').slice(0, 12);
}

// Resolve the formal parameters once. An interface still binds the
// current implementor on each call, inside the caller's execution.
function toolAdapter(entry: DeclaredFunction, receiver: string): string {
  const args = entry.parameters.map((key, index) => {
    const shape =
      entry.parameters.length === 1 && !entry.rest
        ? entry.shapes?.argument
        : entry.shapes?.parameters?.[index];
    const field = `args[${JSON.stringify(key)}]`;
    const value = shape ? `reviveWire(${field}, ${JSON.stringify(shape)})` : field;
    return entry.rest && index === entry.parameters.length - 1 ? `...rest(${value})` : value;
  });
  const method = JSON.stringify(entry.name);
  return `[${method}]: async (args) => ${receiver}[${method}](${args.join(', ')})`;
}

/** How the body asks one function of the module that runs a loop: by
 * the names the seam sends, spread into the parameters the module's
 * own contract declares, so the body knows no order of them. */
function moduleAsk(
  surface: DeclaredSurface,
  name: string,
  local: string,
  moduleId: string,
): string {
  const declared = surface.functions.find((entry) => entry.name === name);
  if (declared === undefined) {
    throw new Error(
      `${moduleId} declares no function ${name}: the body of a loop agent asks it, so this release's runtime and this plane's ${moduleId} are of two makings`,
    );
  }
  if (declared.parameters.length === 0) return `${name}: () => ${local}()`;
  if (declared.parameters.length === 1 && declared.rest !== true) {
    return `${name}: (input) => ${local}(input)`;
  }
  return `${name}: (input) => ${local}(${pickedFrom('input', declared.parameters, declared.rest === true)})`;
}

/**
 * The body of a loop agent, `dist/index.js`: the module the agent's
 * entry imports its functions from, where any other package has the
 * code its compile wrote. It imports what the agent holds for each
 * entry of its `Uses:` line, and hands the runtime's body that table
 * beside what the version was laid from and the agent's own functions
 * as its contract declares them.
 * @param pkg - The loop agent's package.
 * @param moduleId - The module that runs a loop, as the package pins it.
 * @param moduleSurface - The functions declared by the loop module.
 * @param uses - The agents the package pins beside that module, each
 *   as its stub was written.
 * @returns The module's source.
 * @example writeText(join(dist, 'index.js'), loopBodyModule(pkg, seam.loop, moduleSurface, uses));
 */
export function loopBodyModule(
  pkg: PackageSource,
  moduleId: string,
  moduleSurface: DeclaredSurface,
  uses: readonly LoopUse[],
): string {
  const { manifest } = pkg;
  if (pkg.contract === undefined || !pkg.surface) {
    throw new Error(`${manifest.name} is a loop agent and its package carries no contract`);
  }
  const own = pkg.surface;
  // The operations of a document the agent implements, by the function
  // each is served under: such a function is handed a request's parts.
  const operations = new Set<string>();
  for (const lane of openApiServerLanesOf(pkg)) {
    for (const [operationId, name] of servedFunctions(lane.document)) {
      operations.add(operationId);
      operations.add(name);
    }
  }
  const functions: Record<string, unknown> = {};
  for (const name of manifest.functions) {
    assertName(name, `a function of ${manifest.name}`);
    const declared = own.functions.find((entry) => entry.name === name);
    functions[name] = {
      parameters: declared?.parameters ?? [],
      ...(declared?.rest === true ? { rest: true } : {}),
      ...(declared?.shapes?.result === undefined ? {} : { result: declared.shapes.result }),
      ...(declared?.nullable === true ? { nullable: true } : {}),
      ...(operations.has(name) ? { operation: true } : {}),
    };
  }
  const imports: string[] = [];
  const held: string[] = [];
  const entries: LoopEntry[] = [];
  const hold = (key: string, line: string, value: string): void => {
    imports.push(line);
    held.push(`    ${JSON.stringify(key)}: ${value},`);
  };
  uses.forEach((use, index) => {
    const local = `held${String(index)}`;
    const kind = KIND_OF_STUB[use.kind];
    const key = `${kind}:${use.written}`;
    const from = JSON.stringify(`./agents/${stubFileName(use.written)}.js`);
    const receiver = use.kind === 'bind' ? `(await ${local}())` : local;
    const tools = (use.surface?.functions ?? [])
      .filter((fn) => fn.async || use.kind === 'linked')
      .map((fn) => toolAdapter(fn, receiver))
      .join(', ');
    if (use.kind === 'bind') {
      const accessor = assertName(accessorName(use.written), `the accessor of ${use.written}`);
      hold(key, `import { ${accessor} as ${local} } from ${from};`, `{ ${tools} }`);
    } else {
      hold(key, `import * as ${local} from ${from};`, `{ ${tools} }`);
    }
    entries.push({
      key,
      kind,
      id: use.written,
      ...(use.description === undefined ? {} : { description: use.description }),
      ...(use.contract === undefined ? {} : { contract: use.contract }),
    });
  });
  lanesOf(pkg).mcp.forEach((lane, index) => {
    const local = `server${String(index)}`;
    const key = `server:${lane.module}@${grantMarkOf(lane.server)}`;
    const file = manifest.mcp[lane.server]?.file ?? '';
    const listing = pkg.mcp[file.startsWith('mcp/') ? file.slice('mcp/'.length) : file];
    const tools = mcpToolsOf(lane)
      .map((tool) => `[${JSON.stringify(tool.name)}]: ${local}[${JSON.stringify(tool.fn)}]`)
      .join(', ');
    hold(
      key,
      `import * as ${local} from ${JSON.stringify(`./mcp/${lane.module}.js`)};`,
      `{ ${tools} }`,
    );
    entries.push({
      key,
      kind: 'server',
      id: lane.module,
      ...(listing === undefined ? {} : { listing: listing.toString('utf8') }),
    });
  });
  // The granted files, by their names: every file the package carries
  // for the agent but a document it implements, which no grant names.
  const implemented = new Set(
    manifest.implements.flatMap((entry) =>
      typeof entry.file !== 'string'
        ? []
        : [entry.file.startsWith('files/') ? entry.file.slice('files/'.length) : entry.file],
    ),
  );
  const files = Object.keys(pkg.files)
    .filter((name) => !implemented.has(name))
    .sort((a, b) => a.localeCompare(b));
  const asks = MODULE_FUNCTIONS.map(
    (name) => `    ${moduleAsk(moduleSurface, name, `${name}$`, moduleId)},`,
  );
  const version = { source: pkg.source, contract: pkg.contract, files, entries };
  const exported = manifest.functions.map(
    (name, index) => `const served${String(index)} = served[${JSON.stringify(name)}];`,
  );
  const names = manifest.functions.map((name, index) => `served${String(index)} as ${name}`);
  return [
    '// Generated by the platform; the body of a loop agent. Do not edit.',
    '// This agent holds no code of its own: at each call a coding assistant is',
    "// handed its source's sentences, and every call it asks for is made here,",
    '// through what this agent itself holds.',
    "import { dirname, join } from 'node:path';",
    "import { fileURLToPath } from 'node:url';",
    "import { loopBody } from '@cernanto/runtime-lib/loop';",
    `import { ${MODULE_FUNCTIONS.map((name) => `${name} as ${name}$`).join(', ')} } from ${JSON.stringify(`./agents/${stubFileName(moduleId)}.js`)};`,
    "import { reviveWire } from '@cernanto/runtime-lib/calls';",
    ...imports,
    'const rest = (values) => Array.isArray(values) ? values : [];',
    '',
    "const assets = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');",
    `const version = ${JSON.stringify(version)};`,
    '',
    'const served = loopBody({',
    '  module: {',
    ...asks,
    '  },',
    '  version: { ...version, files: version.files.map((name) => ({ name, path: join(assets, name) })) },',
    '  held: {',
    ...held,
    '  },',
    `  functions: ${JSON.stringify(functions)},`,
    '});',
    '',
    ...exported,
    ...(names.length === 0 ? [] : [`export { ${names.join(', ')} };`]),
    '',
  ].join('\n');
}
