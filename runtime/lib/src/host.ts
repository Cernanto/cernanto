// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Host-only operations. The executable uses its installed copy of this
// module before anything in the prepared package is imported.
export { locate, activate, hostJobAlone, type Slot } from './host/placement.js';
export { detach, stopHost, prepareRestore } from './host/control.js';
export { asRoot, type Installation } from './host/launch.js';
export { rootsAloneFolder } from './host/agent-user.js';
export { placeOfRelease, type MachineFacts } from './host/place.js';
export { parseVersionFacts, type VersionFacts, type DerivedFacts } from './host/version.js';
export { releaseOnExit, runPreparation, type MaterializeAsk } from './host/prepare.js';
export { MATERIALIZE_PATIENCE_MS } from './host/waiting.js';
export { HOST_AGENT } from './kernel/seam.js';
