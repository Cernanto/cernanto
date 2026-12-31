// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { AgentTracesResult, LsLine, Traces } from '../gateway/types.gen.js';

// Match `cernanto traces <agent>`. Changing the trace level starts a new version. For a module,
// the plane reports which linked agents restart.

/** Display labels for the CLI settings `on`, `debug` and `off`. */
export const TRACES_WORDS: Record<Traces, string> = { on: 'On', debug: 'Debug', off: 'Off' };

/** Explain what the plane records at each trace level. */
export const TRACES_MEANS: Record<Traces, string> = {
  on: 'Save call details and console output.',
  debug: 'Save call details, console output and debug messages.',
  off: 'No call details are saved. The platform still counts total and active calls.',
};

/**
 * A module has only on and off settings. Its debug messages are recorded when the agent using
 * it has debug tracing enabled.
 */
export function tracesChoices(type: LsLine['type']): Traces[] {
  return type === 'module' ? ['on', 'off'] : ['on', 'debug', 'off'];
}

/** Show the result of changing the trace level, followed by any linked agents that restart. */
export interface TracesSaid {
  words: string;
  /** Agents that restart because they link this module. */
  agents: string[];
}

/** Describe the restart and its effect on service memory, worker execution or linked agents. */
export function tracesSaid(agentId: string, set: AgentTracesResult): TracesSaid {
  if (!set.changed) return { words: `Tracing is already set to ${set.traces}.`, agents: [] };
  const own = set.starts.find((one) => one.agentId === agentId);
  if (own !== undefined) {
    const more =
      own.type === 'service'
        ? ' Its in-memory state resets.'
        : own.type === 'worker'
          ? ' Its program runs again.'
          : '';
    return { words: `The agent restarts as a new version.${more}`, agents: [] };
  }
  const agents = set.starts.map((one) => one.agentId);
  // What starts again for the write, which says nothing of the versions
  // that serve now.
  if (agents.length === 0) return { words: 'No agents need to restart.', agents };
  return {
    words:
      agents.length === 1
        ? 'The agent using this module restarts as a new version:'
        : `These ${String(agents.length)} agents use the module and restart as new versions in small groups:`,
    agents,
  };
}
