// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The plane stores each setting under its agent ID. Match the CLI's `name=value` parsing and
// display format.

/** Parse JSON when possible and treat everything else as plain text, just like the CLI. */
export function settingValue(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/** Show strings as entered and serialize other values as JSON. */
export function shownValue(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/**
 * Reserved settings can be read or removed, but the user cannot add or update them. Map each
 * name to the reason.
 */
export type ReservedNames = Readonly<Record<string, string>>;

/** The plane picks the store implementation. Users cannot override it here. */
export const BOUND_BY_THE_PLANE: ReservedNames = {
  default:
    "The platform selects this interface's implementor based on its storage. A default won't change that choice.",
};

/** Return the reason a setting name is invalid or reserved, if any. */
export function settingNameTrouble(name: string, reserved: ReservedNames = {}): string | undefined {
  if (name.includes('/')) return 'Setting names cannot contain a slash.';
  const named = name.trim();
  return Object.hasOwn(reserved, named) ? reserved[named] : undefined;
}

/**
 * Include the current default even if it is no longer deployed. Otherwise the field could
 * silently display another implementor.
 * @param implementors - The agents that implement the interface.
 * @param standing - The default that stands, empty where none does.
 */
export function defaultChoices(implementors: readonly string[], standing: string): string[] {
  return standing === '' || implementors.includes(standing)
    ? [...implementors]
    : [...implementors, standing];
}
