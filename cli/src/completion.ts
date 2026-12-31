// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import type { Command } from 'commander';

import { AGENT_PATH_PATTERN, INLINE_FLAGS, PLATFORM_NAMESPACE } from '@cernanto/package-format';
import { currentPlane, gatewayClients } from './gateway-client.js';
import { ls } from './gateway/sdk.gen.js';
import { commandNamespace, namespaceQuery } from './namespace.js';
import { fail } from './output.js';

// Shell completion from the command tree itself: every command and
// option the cli knows, so the script stays in step with the verbs.
// `eval "$(cernanto completion zsh)"` in the shell's rc file.

interface Tree {
  name: string;
  options: string[];
  commands: Tree[];
}

/** The command tree as data. */
export function commandTree(command: Command): Tree {
  return {
    name: command.name(),
    options: command.options.flatMap((option) =>
      [option.long, option.short].filter((flag): flag is string => typeof flag === 'string'),
    ),
    commands: command.commands.map((child) => commandTree(child)),
  };
}

/** Completion must never start a parked plane or wait through a long connection timeout. */
async function interfaceIds(): Promise<string[]> {
  const client = gatewayClients(currentPlane(), { startsPlane: false }).within(1200);
  const namespaces = new Set([commandNamespace(), PLATFORM_NAMESPACE]);
  const answers = await Promise.all(
    Array.from(namespaces, async (namespace) => {
      const result = await ls({ client, query: namespaceQuery(namespace) });
      return (result.data?.agents ?? [])
        .filter((agent) => agent.type === 'interface' && AGENT_PATH_PATTERN.test(agent.agentId))
        .map((agent) => agent.agentId);
    }),
  );
  return [...new Set(answers.flat())].sort();
}

/** Forward just the context and namespace, never the instructions in the command. */
const INTERFACES = [
  '_cernanto_interfaces() {',
  '  local -a opts',
  '  local verb=""',
  '  shift',
  '  opts=()',
  '  while (( $# )); do',
  '    case "$1" in',
  '      -n|--namespace|--context) if (( $# > 1 )); then opts+=("$1" "$2"); shift; fi ;;',
  '      --namespace=*|--context=*) opts+=("$1") ;;',
  `      ${Object.keys(INLINE_FLAGS).join('|')}|--contract|--contracts|--output|-o) if (( $# > 1 )); then shift; fi ;;`,
  '      -*) ;;',
  '      *) [[ -n "$verb" ]] || verb="$1" ;;',
  '    esac',
  '    shift',
  '  done',
  '  case "$verb" in',
  '    compile|deploy) cernanto completion interfaces "${opts[@]}" 2>/dev/null ;;',
  '  esac',
  '}',
];

function zshFunction(tree: Tree, path: string[]): string[] {
  const name = ['_cernanto', ...path].join('_');
  const lines = [`${name}() {`, '  local -a subcommands'];
  if (path.length === 0) {
    lines.push(
      '  if [[ "${words[CURRENT-1]}" == --implements ]] || compset -P "--implements="; then',
      '    local -a ids',
      '    ids=(${(f)"$(_cernanto_interfaces "${words[@]}")"})',
      '    compadd -- "${ids[@]}"',
      '    return',
      '  fi',
    );
  }
  if (tree.options.includes('--implements')) {
    lines.push(
      '  if [[ "$PREFIX" == -* ]]; then',
      `    compadd -- ${tree.options.join(' ')}`,
      '    return',
      '  fi',
    );
  }
  if (tree.commands.length > 0) {
    lines.push('  subcommands=(');
    for (const child of tree.commands) lines.push(`    '${child.name}'`);
    lines.push('  )');
  }
  lines.push('  if (( CURRENT == 2 )); then');
  lines.push(`    _arguments ${tree.options.map((flag) => `'${flag}'`).join(' ')} '1: :->cmds'`);
  lines.push('    _describe "command" subcommands');
  lines.push('    return');
  lines.push('  fi');
  lines.push('  case "${words[2]}" in');
  for (const child of tree.commands) {
    lines.push(
      `    ${child.name}) shift words; (( CURRENT-- )); ${[name, child.name].join('_')} ;;`,
    );
  }
  lines.push('  esac');
  lines.push('}');
  for (const child of tree.commands) lines.push(...zshFunction(child, [...path, child.name]));
  return lines;
}

function bashWords(tree: Tree, path: string[], root: string): string[] {
  const key = [root, ...path].join(' ');
  const words = [...tree.commands.map((child) => child.name), ...tree.options].join(' ');
  const lines = [`    "${key}") words="${words}" ;;`];
  for (const child of tree.commands) {
    lines.push(...bashWords(child, [...path, child.name], root));
  }
  return lines;
}

/** The completion script for zsh or bash. */
export function completionScript(command: Command, shell: string): string {
  const tree = commandTree(command);
  if (shell === 'zsh') {
    return [
      '#compdef cernanto',
      ...INTERFACES,
      ...zshFunction(tree, []),
      'compdef _cernanto cernanto',
      '',
    ].join('\n');
  }
  if (shell === 'bash') {
    return [
      ...INTERFACES,
      '_cernanto() {',
      '  local cur words prev id prefix=""',
      '  cur="${COMP_WORDS[COMP_CWORD]}"',
      '  prev="${COMP_WORDS[COMP_CWORD-1]}"',
      '  if [[ "$prev" == --implements || "$cur" == --implements=* || ( "$prev" == = && "${COMP_WORDS[COMP_CWORD-2]}" == --implements ) ]]; then',
      '    [[ "$cur" == = ]] && cur=""',
      '    if [[ "$cur" == --implements=* ]]; then prefix="--implements="; cur="${cur#*=}"; fi',
      '    COMPREPLY=()',
      '    while IFS= read -r id; do',
      '      [[ "$id" == "$cur"* ]] && COMPREPLY+=("$prefix$id")',
      '    done < <(_cernanto_interfaces "${COMP_WORDS[@]}")',
      '    return 0',
      '  fi',
      '  local key="cernanto"',
      '  local i',
      '  for ((i = 1; i < COMP_CWORD; i++)); do',
      '    case "${COMP_WORDS[i]}" in -*) ;; *) key="$key ${COMP_WORDS[i]}" ;; esac',
      '    if [[ "$cur" == -* && ( "$key" == "cernanto compile" || "$key" == "cernanto deploy" ) ]]; then break; fi',
      '  done',
      '  case "$key" in',
      ...bashWords(tree, [], tree.name),
      '    *) words="" ;;',
      '  esac',
      '  COMPREPLY=( $(compgen -W "$words" -- "$cur") )',
      '}',
      'complete -F _cernanto cernanto',
      '',
    ].join('\n');
  }
  throw new Error(`completion takes zsh or bash, not "${shell}"`);
}

export function registerCompletion(program: Command): void {
  program
    .command('completion')
    .argument(
      '<target>',
      'use zsh or bash for a shell script. Use interfaces to list agent IDs for --implements',
    )
    .description('print a shell completion script. For zsh, run eval "$(cernanto completion zsh)"')
    .action(async (target: string) => {
      try {
        if (target === 'interfaces') {
          for (const id of await interfaceIds()) process.stdout.write(id + '\n');
          return;
        }
        process.stdout.write(completionScript(program, target));
      } catch (error) {
        fail(error);
      }
    });
}
