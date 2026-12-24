// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

/** A coding assistant a plane compiles with: the last part of its
 * implementor's id (`cernanto/assistant/<the name>`). The plane takes any
 * implementor of the coding assistants' interface, so a name the UI does
 * not know is still a coding assistant, said by its name alone. */
export type Assistant = string;

/** The coding assistants Settings offers to choose, in the order they
 * are offered: the ones the UI knows how each is credentialed. */
export const CHOOSABLE_ASSISTANTS: readonly Assistant[] = [
  'claude-code',
  'codex',
  'antigravity',
  'grok-build',
  'opencode',
];

/** The coding assistant that runs on a model API. It is part of Cernanto
 * and has no login: its settings name the provider, the model and the key. */
export const MODEL_API: Assistant = 'opencode';

/** A way a coding assistant is credentialed: the machine's own login,
 * an API key, or Bedrock. */
export type Credential = 'plan' | 'api-key' | 'bedrock';

/**
 * The ways a coding assistant is credentialed, in the order they are
 * offered: none for a model API. Bedrock is Claude Code's alone.
 */
export function credentialsOf(assistant: Assistant): readonly Credential[] {
  if (assistant === MODEL_API) return [];
  return assistant === 'claude-code' ? ['plan', 'api-key', 'bedrock'] : ['plan', 'api-key'];
}

/**
 * The way that stands chosen for an assistant: the one asked for when
 * the assistant is credentialed that way, and the machine's own login
 * otherwise, which is every assistant's own choice when none is set.
 */
export function credentialFor(assistant: Assistant, asked: string | undefined): Credential {
  return credentialsOf(assistant).find((one) => one === asked) ?? 'plan';
}

/**
 * Whether binding a coding assistant this way carries the person's own
 * setup of the tool into the plane's judgments and searches, which run
 * through the bound coding assistant too: Antigravity's and Grok Build's
 * machine login loads the person's own rules for the tool. Such a
 * binding is made only on the person's yes; on an API key each turn runs
 * in a home of its own and carries none of it.
 */
export function asksAgreement(assistant: Assistant, credential: Credential): boolean {
  return credential === 'plan' && (assistant === 'antigravity' || assistant === 'grok-build');
}
