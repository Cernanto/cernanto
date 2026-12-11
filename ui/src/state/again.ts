// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { nextWait } from '../model/again.js';

// THE ONE RULE OF A STREAM THAT ENDED BY ITSELF, for every stream the
// page keeps open: it is taken up again after a wait that grows from a
// second to half a minute, and at once when the browser says it is
// online again and when the window is returned to while the stream is
// down. Whoever follows a stream says when it opened and when it
// ended, and is told when to open it again.

/** Takes a stream up again by the page's one rule. */
export class Again {
  private timer: number | undefined;
  private waited = 0;
  private down = false;
  private readonly open: () => void;

  /**
   * @param open - Opens the stream again; it is the follower's own, and may decline.
   */
  constructor(open: () => void) {
    this.open = open;
  }

  /** Begins to hear the browser: online again, the window returned to. */
  start(): void {
    window.addEventListener('online', this.now);
    document.addEventListener('visibilitychange', this.returned);
  }

  /** The stream opened: the next wait starts from a second again. */
  opened(): void {
    this.waited = 0;
    this.down = false;
  }

  /** The stream ended by itself: it is opened again after the next wait. */
  ended(): void {
    this.down = true;
    this.waited = nextWait(this.waited);
    this.clear();
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      this.open();
    }, this.waited);
  }

  /** Takes the stream up again at once. */
  now = (): void => {
    this.clear();
    this.open();
  };

  /** Takes the stream up now where it waits to be asked for again, and
   * does nothing while it is open or is being asked for. */
  sooner(): void {
    if (this.timer !== undefined) this.now();
  }

  private clear(): void {
    window.clearTimeout(this.timer);
    this.timer = undefined;
  }

  private returned = (): void => {
    if (document.visibilityState === 'visible' && this.down) this.now();
  };

  /** Stops hearing the browser, and waits for nothing more. */
  stop(): void {
    this.clear();
    window.removeEventListener('online', this.now);
    document.removeEventListener('visibilitychange', this.returned);
  }
}
