// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { agentAddresses } from '@cernanto/package-format/browser';
import type { OutsideAddresses } from '@cernanto/package-format/browser';

import type { PlaneAgent } from './plane-agents.js';

/**
 * Where an agent of the plane answers from outside it: its MCP address
 * and its API address, whose `GET` is its OpenAPI document. Nothing for
 * what no address reaches: an interface, which an implementor serves,
 * one of the pair a compile proves an agent with, and a module started
 * by itself, which has no function of its own.
 *
 * @param plane - The plane's address as the page reached it.
 * @param agent - The agent, as the plane lists it.
 * @returns The two addresses, or nothing.
 * @example addressesOf('http://127.0.0.1:7434', agent)?.mcp; // 'http://127.0.0.1:7434/mcp/default/ops/greeter'
 */
export function addressesOf(
  plane: string,
  agent: Pick<PlaneAgent, 'ls' | 'pair' | 'standaloneOf'>,
): OutsideAddresses | undefined {
  if (agent.ls.type === 'interface' || agent.pair || agent.standaloneOf !== undefined) {
    return undefined;
  }
  return agentAddresses(plane, { namespace: agent.ls.namespace, agentId: agent.ls.agentId });
}
