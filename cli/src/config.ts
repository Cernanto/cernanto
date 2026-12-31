// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import type { Command } from 'commander';

import { everyNamespace, namespaceHeader } from './namespace.js';
import { fail } from './output.js';
import { ServerClient } from './server-client.js';

// `cernanto config` changes live settings for all hosts. Use `context` for the CLI's
// local connection settings. Each setting belongs to the agent that reads it. For an interface, `default`
// selects the implementor for calls that don't name one. Put the agent first and include an `=`
// for writes.
//
//   cernanto config                          the whole configuration
//   cernanto config <agent>                  that agent's settings
//   cernanto config <agent> <name>           one value
//   cernanto config <agent> <name>=<value>   set a value or use name=null to remove it
//
// Apply `name=value` arguments in order so the operator can set a model and key together. The
// CLI sends each key as `<agent id>/<name>`. `cernanto/config` enforces the rules.
// Configuration keys, values and listings stay out of plane records because all three API
// operations and the corresponding agent calls are secret. Echo only the key after a write.

/** `config` uses `=` for writes. Reads need only the agent ID and optional setting name. */
export interface ConfigClient {
  configGet(key: string): Promise<{ value?: unknown }>;
  configSet(key: string, value: unknown): Promise<{ present: boolean }>;
  configList(place?: string, of?: { all?: boolean }): Promise<{ configuration?: unknown }>;
}

/** Include the command syntax in validation errors. */
const FORM =
  'Usage: cernanto config [<agent> [<name> | <name>=<value> ...]]. Omit the agent to see all settings. Use name=null to remove a setting.';

/**
 * Parse JSON values such as `retention-minutes=60`. Other values are strings, so `model=o3`
 * needs no quotes and `prefix=` stores an empty string.
 */
export function parseConfigValue(word: string): unknown {
  try {
    return JSON.parse(word) as unknown;
  } catch {
    return word;
  }
}

/** The four operations supported by the `config` command. */
export type ConfigAsk =
  | { ask: 'all' }
  | { ask: 'place'; place: string }
  | { ask: 'read'; key: string }
  | { ask: 'write'; settings: { key: string; value: unknown }[] };

/**
 * The plane splits a setting key at its last slash. Allowing a slash in the setting name would
 * silently target a different agent.
 */
function nameUnder(agent: string, name: string): string {
  if (name === '') throw new Error(`A setting name cannot be empty. ${FORM}`);
  const slash = name.lastIndexOf('/');
  if (slash !== -1) {
    throw new Error(
      `Setting names cannot contain a slash. To access "${name.slice(slash + 1)}" on ${agent}/${name.slice(0, slash)}, enter the full agent ID first instead of "${name}".`,
    );
  }
  return name;
}

/** Reads the words after `config`: none, an agent, an agent and a
 * name, or an agent and one `name=value` or more, each word split at its
 * first `=` with everything after it the value. */
export function readConfigWords(words: readonly string[]): ConfigAsk {
  const [agent, ...rest] = words;
  if (agent === undefined) return { ask: 'all' };
  if (agent.includes('=')) throw new Error(`Enter the agent ID first. ${FORM}`);
  const [first] = rest;
  if (first === undefined) return { ask: 'place', place: agent };
  if (rest.length === 1 && !first.includes('=')) {
    return { ask: 'read', key: `${agent}/${nameUnder(agent, first)}` };
  }
  return {
    ask: 'write',
    settings: rest.map((word) => {
      const equals = word.indexOf('=');
      if (equals === -1) {
        throw new Error(
          `Invalid argument "${word}". To read a setting, give its name alone. To set one, write name=value as one word without spaces. ${FORM}`,
        );
      }
      return {
        key: `${agent}/${nameUnder(agent, word.slice(0, equals))}`,
        value: parseConfigValue(word.slice(equals + 1)),
      };
    }),
  };
}

export async function configGet(client: ConfigClient, key: string): Promise<string> {
  const answer = await client.configGet(key);
  const value = answer.value ?? null;
  if (value === null) return `${key} is not set\n`;
  return `${JSON.stringify(value)}\n`;
}

/** A write echoes the key alone, never the value: the configuration is
 * secret, and the operator typed the value a moment ago. */
export async function configSet(
  client: ConfigClient,
  key: string,
  value: unknown,
): Promise<string> {
  const { present } = await client.configSet(key, value);
  return present ? `${key} set\n` : `${key} removed\n`;
}

/** Reads the configuration as a mapping: one agent's settings, or
 * every agent's (empty when nothing stands). */
export async function configuration(
  client: ConfigClient,
  place?: string,
  of: { all?: boolean } = {},
): Promise<Record<string, unknown>> {
  const answer = await client.configList(place, of);
  const mapping = answer.configuration;
  if (typeof mapping !== 'object' || mapping === null || Array.isArray(mapping)) return {};
  return mapping as Record<string, unknown>;
}

export async function configList(
  client: ConfigClient,
  place?: string,
  of: { all?: boolean } = {},
): Promise<string> {
  const mapping = await configuration(client, place, of);
  if (Object.keys(mapping).length === 0) {
    return place === undefined
      ? 'the configuration is empty\n'
      : `${place} has no settings and no default\n`;
  }
  return `${JSON.stringify(mapping, null, 2)}\n`;
}

/** The verb whole: what the words ask for, asked of the plane. Under
 * every namespace at once the whole configuration is a mapping from
 * each namespace to its own. A write says its namespace first, where
 * the run says one. */
export async function config(
  client: ConfigClient,
  words: readonly string[],
  of: { all?: boolean; header?: string } = {},
): Promise<string> {
  const asked = readConfigWords(words);
  if (asked.ask === 'all') return configList(client, undefined, of);
  if (asked.ask === 'place') return configList(client, asked.place);
  if (asked.ask === 'read') return configGet(client, asked.key);
  let said = '';
  for (const { key, value } of asked.settings) {
    try {
      said += await configSet(client, key, value);
    } catch (error) {
      // What was written before the refusal stands, and is said with it.
      if (error instanceof Error && said !== '') error.message += `\n${said.trimEnd()}`;
      throw error;
    }
  }
  return `${of.header ?? ''}${said}`;
}

export function registerConfig(program: Command): void {
  program
    .command('config')
    .argument('[agent]', 'show settings for this agent. Omit the ID to see the full configuration')
    .argument(
      '[settings...]',
      'use a name to read one setting or name=value to set one or more. Changes apply across the plane without a restart. Values are parsed as JSON when possible and as text otherwise. Use name=null to remove a setting',
    )
    .description("view the plane's configuration or change settings for an agent")
    .action(async (_agent: unknown, _settings: unknown, _options: unknown, command: Command) => {
      try {
        process.stdout.write(
          await config(new ServerClient(), command.args, {
            all: everyNamespace(),
            header: namespaceHeader(),
          }),
        );
      } catch (error) {
        fail(error);
      }
    });
}
