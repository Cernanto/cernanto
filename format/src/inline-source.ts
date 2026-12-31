// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { AGENT_PATH_PATTERN, isPlatformAgent, PLATFORM_NAMESPACE } from './naming.js';
import { parseSourceLabels } from './source-labels.js';

/** Names as Commander hands them to the CLI. A notebook reads the same options. */
export interface InlineOptions {
  source?: string;
  title?: string;
  type?: string;
  uses?: string[];
  implements?: string[];
  instructions?: string;
  tests?: string;
  testUses?: string[];
  mocks?: string[];
  copyright?: string;
  license?: string;
}

export const INLINE_FLAGS = {
  '--title': 'title',
  '--type': 'type',
  '--uses': 'uses',
  '--implements': 'implements',
  '--instructions': 'instructions',
  '--tests': 'tests',
  '--test-uses': 'testUses',
  '--mocks': 'mocks',
  '--copyright': 'copyright',
  '--license': 'license',
  '--source': 'source',
} as const satisfies Record<string, keyof InlineOptions>;

export const SOURCE_TYPES = ['task', 'service', 'job', 'worker', 'interface', 'module', 'loop'];

export function inlineFlag(flag: string): keyof InlineOptions | undefined {
  return Object.hasOwn(INLINE_FLAGS, flag)
    ? INLINE_FLAGS[flag as keyof typeof INLINE_FLAGS]
    : undefined;
}

export function addInlineOption(
  options: InlineOptions,
  key: keyof InlineOptions,
  value: string,
): void {
  if (key === 'uses' || key === 'implements' || key === 'testUses' || key === 'mocks') {
    (options[key] ??= []).push(value);
  } else options[key] = value;
}

/** Each argument reads like one label line. Preserve commas in local MCP commands
 * and keep later entries separate from the command's arguments. */
function grants(label: 'Uses' | 'Implements' | 'Mocks', values: string[]): string {
  const entries = values.flatMap((value) =>
    label === 'Uses'
      ? parseSourceLabels('Uses: ' + value).head.uses
      : value.split(',').map((entry) => entry.trim()),
  );
  if (!entries.length || entries.some((entry) => !entry)) {
    throw new Error(`Give each ${label} entry a value.`);
  }
  if (entries.some((entry) => entry.startsWith('mcp:') && !/^mcp:https?:\/\/\S+$/.test(entry))) {
    return [label + ':', '', ...entries.map((entry) => '- ' + entry)].join('\n');
  }
  return label + ': ' + entries.join(', ');
}

/** Build the exact .cern.md text sent to the compiler, without a workspace. */
function inlineText(options: InlineOptions): string {
  const parts: string[] = [];
  if (options.title !== undefined) parts.push('# ' + options.title);
  if (options.type !== undefined) parts.push('Type: ' + options.type);
  if (options.uses?.length) parts.push(grants('Uses', options.uses));
  if (options.implements?.length) parts.push(grants('Implements', options.implements));
  if (options.instructions) parts.push(options.instructions);
  if (options.tests || options.testUses?.length || options.mocks?.length) {
    parts.push('## Tests');
    if (options.testUses?.length) parts.push(grants('Uses', options.testUses));
    if (options.mocks?.length) parts.push(grants('Mocks', options.mocks));
    if (options.tests) parts.push(options.tests);
  }
  if (options.copyright || options.license) {
    parts.push('## License');
    if (options.copyright) parts.push('Copyright: ' + options.copyright);
    if (options.license) parts.push('License: ' + options.license);
  }
  return parts.length ? parts.join('\n\n') + '\n' : '';
}

export interface InlineSource {
  agentId: string;
  text: string;
}

/** Without source options the ordinary workspace and registry rules still apply.
 * The editor may temporarily hold an empty program while a user is typing. */
export function inlineSource(
  targets: readonly string[],
  options: InlineOptions,
  draft = false,
): InlineSource | undefined {
  const given = Object.entries(INLINE_FLAGS).filter(([, key]) => options[key] !== undefined);
  if (!given.length) return undefined;
  const [agentId] = targets;
  if (
    targets.length !== 1 ||
    !agentId ||
    !AGENT_PATH_PATTERN.test(agentId) ||
    agentId === PLATFORM_NAMESPACE ||
    isPlatformAgent(agentId)
  ) {
    throw new Error(
      'Give one agent ID, such as demo/counter. The platform reserves cernanto and IDs under cernanto/.',
    );
  }
  if (options.source !== undefined) {
    if (given.length !== 1)
      throw new Error(
        'The --source option includes all source fields. Remove the other source fields or omit --source.',
      );
    if (!draft && !options.source.trim())
      throw new Error('Pass the full Markdown source to --source.');
    return { agentId, text: options.source };
  }
  for (const [flag, key] of given) {
    if (key === 'instructions' || key === 'tests') continue;
    const value = options[key];
    for (const entry of Array.isArray(value) ? value : [value]) {
      if (!entry?.trim() || /[\r\n\u2028\u2029]/.test(entry)) {
        throw new Error(`Give ${flag} a single nonempty line.`);
      }
    }
  }
  if (options.type !== undefined && !SOURCE_TYPES.includes(options.type)) {
    throw new Error(`Choose an agent type from ${SOURCE_TYPES.join(', ')}.`);
  }
  if (options.instructions === undefined || (!draft && !options.instructions.trim())) {
    throw new Error(
      'Describe the agent with --instructions or pass the full Markdown text with --source.',
    );
  }
  return { agentId, text: inlineText(options) };
}
