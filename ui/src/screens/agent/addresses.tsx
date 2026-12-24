// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { OutsideAddresses } from '@cernanto/package-format/browser';
import { Fragment } from 'react';
import type { ReactNode } from 'react';

import { KindMark } from '../../components/party.js';
import { McpConnect } from './mcp-connect.js';
import { CopyButton } from './trace/body.js';

/** An address cut after each slash of its path, where a line may end:
 * a long one then breaks between two parts of it, not inside a name. */
function segmentsOf(address: string): string[] {
  return address.match(/[^/]*\/+|[^/]+$/g) ?? [address];
}

/**
 * The two addresses a thing answers at from outside the plane, a row
 * each: the mark of its protocol, the address whole, and its copy.
 */
export function AddressRows({ addresses }: { addresses: OutsideAddresses }): ReactNode {
  const rows = [
    { kind: 'mcp', name: 'MCP', address: addresses.mcp },
    { kind: 'openapi', name: 'API', address: addresses.api },
  ] as const;
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((row) => (
        <li key={row.kind} className="flex items-start gap-2">
          <span title={row.name} className="mt-0.5 shrink-0">
            <KindMark kind={row.kind} size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="mono text-[11px] leading-snug [overflow-wrap:anywhere] text-ink">
              {segmentsOf(row.address).map((segment, index) => (
                <Fragment key={index}>
                  {segment}
                  <wbr />
                </Fragment>
              ))}
            </div>
            {row.kind === 'mcp' && <McpConnect address={row.address} />}
          </div>
          <CopyButton
            text={row.address}
            label={`Copy the ${row.name} address`}
            className="size-5"
            size={11}
          />
        </li>
      ))}
    </ul>
  );
}
