// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import type { Command } from 'commander';
import {
  DEFAULT_NAMESPACE,
  isPlatformAgent,
  NAMESPACE_FORM,
  NAMESPACE_PATTERN,
  PLATFORM_NAMESPACE,
} from '@cernanto/package-format';

import { currentContext, overriddenContext } from './context.js';

// Resolve a command's namespace from `-n`, then its saved context, then `default`. Keep `-n`
// and `--namespace` on individual commands because registry tokens use a separate `--namespace`
// option. Users who stay in `default` see no extra namespace prefix.

/** Namespace overrides from `-n <name>` and `-A`. */
let named: string | undefined;
let every = false;

/**
 * Validate namespace options before sending a request. Listings can span all namespaces,
 * but a command naming one agent cannot use `-A`, even for a read.
 *
 * @param name - The namespace supplied with `-n`, if any.
 * @param all - Whether the command includes `-A`.
 * @param agentNamed - Whether the command names an agent.
 * @example nameNamespace('staging');
 */
export function nameNamespace(name: string | undefined, all = false, agentNamed = false): void {
  if (name !== undefined && !NAMESPACE_PATTERN.test(name)) {
    throw new Error(`"${name}" is no namespace's name: ${NAMESPACE_FORM}`);
  }
  if (all && agentNamed) throw new Error(ONE_AGENT_ONE_NAMESPACE);
  named = name;
  every = all;
}

/** An agent ID identifies a single agent only within a namespace. */
export const ONE_AGENT_ONE_NAMESPACE =
  '-A lists all namespaces. To select an agent or group, omit -A and use -n <namespace> to choose its namespace.';

/** Return the current context's saved namespace, if any. */
export function keptNamespace(): string | undefined {
  return currentContext()?.namespace;
}

/** Use `-n` if supplied, then the saved context's namespace, then `default`. */
export function commandNamespace(): string {
  return named ?? keptNamespace() ?? DEFAULT_NAMESPACE;
}

/** Whether this run asked for every namespace at once. */
export function everyNamespace(): boolean {
  return every;
}

/** The namespace a bare command of this person acts in: what the
 * context keeps, else `default`. */
function bareNamespace(): string {
  return keptNamespace() ?? DEFAULT_NAMESPACE;
}

/** Whether a command pasted with no `-n` would act in another
 * namespace than this run did. */
function bareActsElsewhere(): boolean {
  return commandNamespace() !== bareNamespace();
}

/**
 * Omit the namespace parameter for `default` so older clients and servers agree.
 * Explicitly name any other namespace to avoid sending a request to `default`.
 * @example gateway.ls({ client, query: { ...namespaceQuery() } });
 */
export function namespaceQuery(namespace: string = commandNamespace()): { namespace?: string } {
  return namespace === DEFAULT_NAMESPACE ? {} : { namespace };
}

/**
 * Print the target namespace before a write when it isn't `default`, or when `default`
 * overrides a different saved namespace. Stay silent in `default` when that's already
 * the user's default.
 * @returns The line with its end, or the empty text.
 * @example process.stdout.write(namespaceHeader());
 */
export function namespaceHeader(): string {
  const namespace = commandNamespace();
  return namespace !== DEFAULT_NAMESPACE || bareActsElsewhere() ? `namespace ${namespace}\n` : '';
}

/**
 * Include a one-time `--context <name>` override in suggested commands. Add `-n <namespace>`
 * after the command if omitting it would change the target, including `-n default`. Platform
 * agent IDs are unambiguous across namespaces.
 * @param verb - The verb, with its own first word when it has two (`auth login`).
 * @param words - What follows the verb, the empty text for none.
 * @param about - The agent the command names, when it names one.
 * @returns The whole command.
 * @example pasted('trace', `${agentId} -f`, agentId); // 'cernanto trace -n staging desk/router -f'
 */
export function pasted(verb: string, words = '', about?: string): string {
  const context = overriddenContext();
  const inNamespaceOf = about !== undefined && isPlatformAgent(about) ? '' : pastedNamespace();
  return `cernanto${context === undefined ? '' : ` --context ${context}`} ${verb}${inNamespaceOf}${words === '' ? '' : ` ${words}`}`;
}

/** The `-n` a pasted command carries after its verb, with the space
 * before it; the empty text where a bare command acts in the same
 * namespace. */
export function pastedNamespace(): string {
  return bareActsElsewhere() ? ` -n ${commandNamespace()}` : '';
}

/**
 * The plane can't see local context preferences. Its suggested commands omit `-n` for `default`
 * and never include `--context`. A user with another namespace saved must add `-n default`
 * to repeat a command in `default`. Explain overrides on an interactive terminal only.
 * Write the reminder to stderr so redirected output stays intact.
 * @returns The line with its end, or the empty text.
 */
export function closingLine(): string {
  const context = overriddenContext();
  const namespace = commandNamespace();
  const bare = namespace === DEFAULT_NAMESPACE && bareActsElsewhere();
  if (context === undefined && !bare) return '';
  const add = [
    ...(context === undefined ? [] : [`--context ${context}`]),
    ...(bare ? [`-n ${DEFAULT_NAMESPACE}`] : []),
  ].join(' ');
  const where = [
    ...(context === undefined ? [] : [`on the plane "${context}"`]),
    ...(bare ? [`in the namespace ${DEFAULT_NAMESPACE}`] : []),
  ].join(', ');
  return `this ran ${where}: a command pasted from above acts there with ${add}\n`;
}

let closes = false;

/** Arms the closing line for this run, once: written when the process
 * ends, however the command ended. */
function armClosingLine(): void {
  if (closes) return;
  closes = true;
  process.on('exit', () => {
    if (!process.stderr.isTTY) return;
    try {
      const line = closingLine();
      if (line !== '') process.stderr.write(line);
    } catch {
      // A context that does not read was said by the command itself.
    }
  });
}

/** Gives a verb its namespace: `-n <name>` and `--namespace <name>`,
 * and for a verb that lists, `-A` and `--all-namespaces`. What a run
 * names is taken before the verb acts.
 * @param command - The verb.
 * @param options - `all` for a verb that lists.
 * @returns The verb.
 * @example inNamespace(program.command('ls'), { all: true });
 */
export function inNamespace(command: Command, options: { all?: boolean } = {}): Command {
  command.option(
    '-n, --namespace <name>',
    "use this namespace for the command. Defaults to the context's namespace or, if unset, default",
  );
  if (options.all === true) {
    command.option('-A, --all-namespaces', 'include all namespaces on the plane');
  }
  command.hook('preAction', (thisCommand) => {
    const said = thisCommand.opts<{ namespace?: string; allNamespaces?: boolean }>();
    try {
      // A verb that lists names its agent first: the words after the
      // verb say whether this run names one.
      nameNamespace(said.namespace, said.allNamespaces === true, thisCommand.args.length > 0);
    } catch (error) {
      process.stderr.write(`error: ${error instanceof Error ? error.message : String(error)}\n`);
      process.exit(2);
    }
    armClosingLine();
  });
  return command;
}

/** Whether a namespace stands on every plane and is never removed. */
export function standsOnEveryPlane(namespace: string): boolean {
  return namespace === DEFAULT_NAMESPACE || namespace === PLATFORM_NAMESPACE;
}
