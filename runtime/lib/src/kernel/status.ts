// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The plane assigns a run number. A restarted worker resumes that run.
// The controller's runHandle uses this same ID to follow the worker.
export function workerRunId(agentId: string, version: string, run: number): string {
  return agentId + ':' + version + ':w-' + String(run);
}

export function isWorkerRun(id: string): boolean {
  return /:w-\d+$/.test(id);
}
