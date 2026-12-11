// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
// The naming rule as the runtime runs it: the name an agent is filed
// under in the store. It is the agent's id as it is, no sign of it
// rewritten, so no two ids are ever one name. The client kit spells the
// same rule for the package format, in a package of its own.

import { createHash } from 'node:crypto';

import { PLATFORM_NAMESPACE } from '../kernel/seam.js';

import { CernantoError } from './errors.js';

/** How a platform agent's id begins. */
const PLATFORM_PREFIX = `${PLATFORM_NAMESPACE}/`;

/** A namespace's name: one segment of an id, lowercase letters and
 * digits with single hyphens inside, 63 characters at most. */
const NAMESPACE_NAME = /^(?=.{1,63}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** An agent as the language and the platform's functions name it: two
 * values, its namespace and its id as that namespace writes it. */
export interface AgentNamed {
  namespace: string;
  agentId: string;
}

/**
 * The whole id of an agent, the one text the store keeps it under, made
 * from its two values: a platform agent's id as it is, whatever
 * namespace stands beside it, and any other agent's namespace, a slash
 * and its id. THE WHOLE ID IS THE STORE'S KEY AND NOTHING MORE: this
 * function and `agentOfWholeId` are the one place that makes it and
 * reads it, for the os module, for the runtime's own words to the
 * platform and for a copy's answer of its active calls.
 * @param namespace - The namespace the id is read in.
 * @param agentId - The agent's id as that namespace writes it.
 * @returns The whole id.
 * @example wholeIdOf('staging', 'desk/router'); // 'staging/desk/router'
 */
export function wholeIdOf(namespace: string, agentId: string): string {
  if (agentId.startsWith(PLATFORM_PREFIX)) return agentId;
  // A NAMESPACE IS A NAME OF ONE SEGMENT. A text of several, handed in
  // where a namespace belongs, would make the whole id of another
  // namespace's agent (`staging/proof` and `echo` read as staging's
  // `proof/echo`), so no whole id is made from one.
  if (!NAMESPACE_NAME.test(namespace)) {
    throw new CernantoError({
      kind: 'terminal',
      message: `"${namespace}" is no namespace's name: lowercase letters and digits, with single hyphens inside, 63 characters at most`,
    });
  }
  // THE PLATFORM'S NAMESPACE HOLDS THE PLATFORM'S AGENTS ALONE: an id
  // handed with it that does not begin with its name would be made the
  // whole id of a platform agent (`config` read as `cernanto/config`).
  if (namespace === PLATFORM_NAMESPACE) {
    throw new CernantoError({
      kind: 'terminal',
      message: `the namespace ${PLATFORM_NAMESPACE} holds the platform's agents alone: "${agentId}" is none of them`,
    });
  }
  return `${namespace}/${agentId}`;
}

/**
 * Whether a text is an agent's whole id: a platform agent's id, which
 * begins with the platform's namespace and a slash, or a namespace's
 * name, a slash and an id that does not begin so, which would be made a
 * platform agent's: the one form every agent is made in and read back
 * from. An id alone is none, whatever it spells.
 * @param text - The text to read.
 * @returns Whether it names an agent's namespace and its id.
 * @example isWholeId('default/counter'); // true; isWholeId('counter'); // false
 */
export function isWholeId(text: string): boolean {
  if (text.startsWith(PLATFORM_PREFIX)) return text.length > PLATFORM_PREFIX.length;
  const slash = text.indexOf('/');
  if (slash <= 0 || slash === text.length - 1) return false;
  if (text.slice(slash + 1).startsWith(PLATFORM_PREFIX)) return false;
  return NAMESPACE_NAME.test(text.slice(0, slash));
}

/**
 * The two values of the agent a whole id names: the platform's
 * namespace and the id itself for a platform agent's, and for any other
 * its first segment and what follows the slash after it.
 * @param wholeId - An agent's whole id, as a record or a launch names it.
 * @returns The agent's namespace and its id as that namespace writes it.
 * @example agentOfWholeId('staging/desk/router'); // { namespace: 'staging', agentId: 'desk/router' }
 */
export function agentOfWholeId(wholeId: string): AgentNamed {
  // A text that names no namespace is no whole id, and no namespace is
  // read out of it: an id alone read so would name the namespace of its
  // own first segment, and the platform's prefix alone names no agent.
  if (!isWholeId(wholeId)) {
    throw new CernantoError({
      kind: 'terminal',
      message: `"${wholeId}" is no agent's whole id: a namespace's name, a slash and an id, or an id that begins ${PLATFORM_PREFIX}`,
    });
  }
  if (wholeId.startsWith(PLATFORM_PREFIX))
    return { namespace: PLATFORM_NAMESPACE, agentId: wholeId };
  const slash = wholeId.indexOf('/');
  return { namespace: wholeId.slice(0, slash), agentId: wholeId.slice(slash + 1) };
}

/** The longest spelling of an agent's id that stands whole in a name
 * the machine bounds, and how much of a longer one leads it. THE BOUND
 * IS THE PATH'S, NOT THE NAME'S ALONE. A file system gives a name 255
 * bytes, and a machine may give a whole path little more: a database
 * is opened under 260 characters on one system, the ending of its own
 * companion file counted, whatever that system is set to. What is
 * named after an agent stands under a plane's folder and carries more
 * beside the id (a life and a database's endings, a package's
 * beginning), so the name is bounded by what is left of a path: a
 * life's file is at most 152 characters with its companion's ending,
 * and the folder it stands in has the rest. A long id's name is never
 * longer than a whole one's: its head, a mark and 32 hex digits. */
const SPELLED_WHOLE = 120;
const SPELLED_HEAD = 80;

/**
 * A name made from an agent's id for a place that bounds its names: a
 * file, a folder, a package. AN AGENT'S ID HAS NO BOUND AND SUCH A NAME
 * HAS ONE, so the id's spelling stands whole while it fits, and a
 * longer one is the head of the spelling, a mark no spelling holds, and
 * the first 32 hex digits of the sha256 of the id itself. Every id has
 * its name, and no two ids share one: a whole spelling holds no mark,
 * and two long ids differ in what follows it. Nothing reads an id back
 * out of such a name.
 * @param spelled - The id as the place spells it, sign for sign.
 * @param id - The id itself.
 * @param mark - A sign the spelling never holds.
 * @returns The name.
 * @example boundedName('staging%2fdesk%2frouter', 'staging/desk/router', '~'); // 'staging%2fdesk%2frouter'
 */
export function boundedName(spelled: string, id: string, mark: string): string {
  if (spelled.length <= SPELLED_WHOLE) return spelled;
  const told = createHash('sha256').update(id, 'utf8').digest('hex').slice(0, 32);
  return `${spelled.slice(0, SPELLED_HEAD)}${mark}${told}`;
}

/** The name an agent is filed under in the store: its id as it is. */
export function serviceNameOf(agentId: string): string {
  return agentId;
}

/** An agent's name as a file's name spells it: each sign beyond letters,
 * digits, `_` and `-` spelled by its bytes, so every name stays inside
 * its folder and reads back.
 * @example nameInAFile('staging/desk/router'); // 'staging%2fdesk%2frouter'
 */
export function nameInAFile(name: string): string {
  return name.replaceAll(/[^A-Za-z0-9_-]/gu, (sign) =>
    [...new TextEncoder().encode(sign)]
      .map((byte) => `%${byte.toString(16).padStart(2, '0')}`)
      .join(''),
  );
}

/** THE NAME A FILE TAKES FROM AN AGENT'S ID, wherever the runtime names
 * one after an agent: the id as a file's name spells it, bounded. Every
 * such file goes by this one function, so none is named by a spelling
 * the machine refuses: an agent's journal, the file a process tells its
 * records into.
 * @example idInAFileName('staging/desk/router'); // 'staging%2fdesk%2frouter'
 */
export function idInAFileName(id: string): string {
  return boundedName(nameInAFile(id), id, '~');
}
