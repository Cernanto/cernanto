// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Article authors count runnable cells from one, inclusive. The runner uses
// zero-based half-open ranges. Markdown never changes a command's number.
export interface NotebookEmbed {
  name: string;
  from: number;
  until?: number;
  setup: number[];
  skip?: number[];
  commandsOnly: boolean;
  at?: string;
}

// Only deploy existing packages as prerequisites. Never take commands from
// an address, or quietly replay calls, edits, crashes or imports.
export function validEmbed(
  embed: NotebookEmbed,
  commands: readonly { command: string }[],
): boolean {
  return (
    embed.from < commands.length &&
    (embed.until ?? commands.length) <= commands.length &&
    // A short excerpt may omit ordinary calls, never setup or a joined background call.
    (!embed.skip ||
      embed.skip.every((p) => {
        const command = commands[p]?.command;
        return command?.startsWith('cernanto call ') && !command.endsWith('&');
      })) &&
    embed.setup.every((p) =>
      /^cernanto deploy(?: [a-z0-9][a-z0-9/-]*)+$/.test(commands[p]?.command ?? ''),
    )
  );
}
