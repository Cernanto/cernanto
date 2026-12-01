// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

/** A coding assistant a plane compiles with. */
export type Assistant = 'claude-code' | 'codex';

/** A way a coding assistant is credentialed: the machine's own login,
 * an API key, or Bedrock. */
export type Credential = 'plan' | 'api-key' | 'bedrock';

/**
 * The ways a coding assistant is credentialed, in the order they are
 * offered. Bedrock is Claude Code's alone: the plane refuses it for
 * another assistant, so it is offered for none.
 */
export function credentialsOf(assistant: Assistant): readonly Credential[] {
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
