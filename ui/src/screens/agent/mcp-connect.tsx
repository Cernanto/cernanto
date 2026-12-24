// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { MCP_CLIENTS, mcpSetup } from '@cernanto/package-format/browser';
import type { McpClient } from '@cernanto/package-format/browser';
import { Plug } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';

import { cx, Sheet } from '../../components/ui.js';
import { usePref } from '../../state/prefs.js';
import { CopyButton } from './trace/body.js';

function SetupSteps({ address }: { address: string }): ReactNode {
  const [saved, remember] = usePref('mcp.client', 'claude-code');
  const client = Object.hasOwn(MCP_CLIENTS, saved) ? (saved as McpClient) : 'claude-code';
  const setup = mcpSetup(address);
  const guide = setup.instructions?.(client);
  return (
    <div className="flex flex-col gap-4 text-[13px] leading-relaxed [overflow-wrap:anywhere]">
      <label className="flex items-center gap-4 font-medium text-ink">
        Client
        <select
          value={client}
          onChange={(event) => {
            remember(event.target.value);
          }}
          className="h-8 min-w-0 flex-1 rounded-md border border-line-strong bg-surface px-2"
        >
          {Object.entries(MCP_CLIENTS).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <div
        className={cx(
          'rounded-md border px-3 py-2 text-xs leading-relaxed',
          setup.local ? 'bg-message' : 'border-bad/60 text-ink',
        )}
      >
        <div className="mb-0.5 font-semibold">{setup.scope} · Streamable HTTP</div>
        {setup.access}
      </div>
      {guide !== undefined && (
        <div key={client} className="flex flex-col gap-3" aria-live="polite">
          <p>{guide.before}</p>
          <div className="flex items-start gap-2 rounded-md border bg-sunken p-2.5">
            <pre className="mono min-w-0 flex-1 self-center text-xs leading-relaxed whitespace-pre-wrap text-ink">
              {guide.text}
            </pre>
            <CopyButton text={guide.text} label={`Copy ${guide.kind}`} />
          </div>
          <p>{guide.verify}</p>
          <div className="border-t pt-3">
            <h3 className="mb-1 font-semibold text-ink">Try asking</h3>
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1">{setup.prompt}</p>
              <CopyButton text={setup.prompt} label="Copy prompt" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** The same action beside the address of an agent and of a whole namespace. */
export function McpConnect({ address }: { address: string }): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
        }}
        className="mt-1 flex items-center gap-1 rounded text-xs font-medium text-accent-text hover:underline"
      >
        <Plug size={13} aria-hidden="true" />
        Connect to…
      </button>
      <Sheet title="Connect via MCP" open={open} onOpenChange={setOpen}>
        <SetupSteps address={address} />
      </Sheet>
    </>
  );
}
