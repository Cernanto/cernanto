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

// The namespace a command acts in: the one its own
// `-n <name>` names, else the one its context keeps, else `default`.
// `-n` and `--namespace` are options of each verb that acts in a
// namespace, never of the whole program: the registry's token has a
// `--namespace` of its own, which an option of the program would take
// from it without a word. A person who never named a namespace needs
// to know nothing of them: every command acts in `default`, is typed
// as it always was, and prints no word of a namespace.

/** What this run named for itself: its `-n`, and whether it asked for
 * every namespace at once. */
let named: string | undefined;
let every = false;

/** Names the namespace of this run, as its verb's options said it. A
 * name that is no namespace's name is refused in words. EVERY NAMESPACE
 * AT ONCE IS A LISTING'S, AND A COMMAND THAT NAMES AN AGENT ACTS IN ONE:
 * `-A` beside a named agent is refused, a read as a write, before
 * anything is asked of the plane, so no command acts in a namespace
 * its person did not name while it says every one.
 * @param name - The `-n` the command carried, none when it carried none.
 * @param all - Whether it asked for every namespace at once (`-A`).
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

/** What `-A` beside a named agent is refused with. */
export const ONE_AGENT_ONE_NAMESPACE =
  '-A lists every namespace at once, and a command that names an agent acts in one: leave -A out, and name the namespace with -n <namespace>';

/** The namespace the current context keeps, none when it keeps none or
 * no context is current. */
export function keptNamespace(): string | undefined {
  return currentContext()?.namespace;
}

/** The namespace this run acts in: its own `-n`, else the context's
 * kept one, else `default`. */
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

/** The query a request of this run carries for its namespace: none in
 * `default`, where a request reads as it always did.
 * @example gateway.ls({ client, query: { ...namespaceQuery() } });
 */
export function namespaceQuery(namespace: string = commandNamespace()): { namespace?: string } {
  return namespace === DEFAULT_NAMESPACE ? {} : { namespace };
}

/** THE FIRST LINE OF A COMMAND THAT CHANGES SOMETHING, when it has one:
 * the namespace it acts in, said whenever that is not `default`, and
 * for `default` too when the person's context keeps another, since for
 * them a bare command acts elsewhere. A person who keeps none reads no
 * word of a namespace in `default`.
 * @returns The line with its end, or the empty text.
 * @example process.stdout.write(namespaceHeader());
 */
export function namespaceHeader(): string {
  const namespace = commandNamespace();
  return namespace !== DEFAULT_NAMESPACE || bareActsElsewhere() ? `namespace ${namespace}\n` : '';
}

/** A COMMAND THE CLI PRINTS FOR PASTING says all that a paste needs to
 * act where this run acted: `--context <name>` when the run was named
 * its context for itself, and `-n <namespace>` right after the verb
 * whenever a bare command of this person would act in another
 * namespace, `-n default` among it. A command about a platform agent
 * names no namespace: its id is the platform's from every one. A first
 * use in `default` reads the command as it always read.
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

/** THE CLOSING LINE. The plane prints commands too, and it does not
 * know this person: a line it printed for `default` carries no `-n`,
 * and none of its lines names a context. So where this run acted in
 * `default` while the context keeps another namespace, or under a
 * context named for the one run, the cli ends with one line of its
 * own that says where the run acted and what to add to a command
 * pasted from above. It changes no text it did not write, and it
 * writes the line to the error stream, at a terminal alone, so an
 * output that is redirected stays exact.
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
    "the namespace to act in (the context's own, else default)",
  );
  if (options.all === true) {
    command.option('-A, --all-namespaces', 'every namespace of the plane at once');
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
