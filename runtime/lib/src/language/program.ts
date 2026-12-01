// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The service program: a service agent runs as one program call
// per version; its exported functions stay on the wire as thin
// fronts that hand each incoming call to the program, which serves them
// side by side and keeps the agent's memory in the process's own module
// scope. The names the serve machinery composes.

/** The function name the program owns on every service; a coding assistant's
 * exported function may not take it. */
export const PROGRAM_FUNCTION = 'run';

// The runtime's own functions on an agent, which the platform asks by
// name: the seam says them.
export { END_LIFE_FUNCTION, HAND_ON_FUNCTION, LIFE_FUNCTION } from '../kernel/seam.js';
