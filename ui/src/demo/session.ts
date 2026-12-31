// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { openDesk } from './invoice-desk.js';
import { counterLink, invoiceLink, readEmbed, supportLink } from './links.js';

// The shell renders the active platform's identity even when the user
// changes its display name or confirmation settings.
export const simulator = {
  name: 'Simulated platform',
  badge: 'DEMO',
  title: 'This platform is simulated in your browser.',
  home: '#/notebooks/release/index',
  addressLabel: 'Example address',
  description:
    'This platform runs in your browser. The examples use the address of a local installation.',
  kindHint:
    'Kind controls confirmations. The demo stays in your browser whichever kind you choose.',
  nameHint: 'Optional. The top bar always identifies the demo.',
  access: 'Simulated operator',
  accessHint: 'The demo uses sample data in your browser.',
  resetLabel: 'Reset demo',
  resetTitle: 'Reset the demo?',
};

const mapScope = 'helpdesk-map-1';

// Both the initial store and the continuation link must refer to the same
// workspace. Derive the selection once, before the router changes the hash.
export function selectWorkspace(url: URL, framed: boolean, continued?: string) {
  const { searchParams: query, hash } = url;
  const desk = invoiceLink(query);
  const map = framed && url.search === '?ns=helpdesk' && hash === '#/map';
  const excerpt = framed && !url.search ? readEmbed(hash) : undefined;
  const scope = map
    ? mapScope
    : excerpt
      ? excerpt.name +
        (excerpt.ticket ? '-' + excerpt.ticket.toLowerCase() : '') +
        '-' +
        String(excerpt.from)
      : continued;
  const ticket = /^investigate-(it-4[1-4])-2$/.exec(scope ?? '')?.[1]?.toUpperCase();
  const setup = desk
    ? 'invoice'
    : scope === mapScope
      ? 'helpdesk'
      : scope === 'people-8' && counterLink(hash)
        ? 'counter'
        : supportLink(query, hash)
          ? 'support'
          : undefined;
  const view = !framed || desk ? 'console' : map ? 'map' : 'notebook';
  return { setup, scope, ticket, view, excerpt } as const;
}

function openSession() {
  const { notebookEmbed, lessonWorkspace, exerciseWorkspace, demoWorkspace } =
    document.documentElement.dataset;
  const release = notebookEmbed ?? import.meta.env.BASE_URL.split('/').at(-2) ?? 'current';
  const selection = selectWorkspace(new URL(location.href), !!notebookEmbed, exerciseWorkspace);
  const { scope, setup, view, excerpt } = selection;
  const desk = setup === 'invoice' ? openDesk(release) : undefined;
  const suffix = desk?.suffix ?? (scope ? ':embed-' + scope : (demoWorkspace ?? ''));
  const prefix =
    desk?.prefix ??
    (notebookEmbed || exerciseWorkspace
      ? 'cernanto.embed.' + release + suffix + '.'
      : lessonWorkspace
        ? 'cernanto.lesson.' + lessonWorkspace + '.'
        : 'cernanto.');
  const query = desk
    ? '&desk=invoice'
    : exerciseWorkspace
      ? '&exercise=' + exerciseWorkspace
      : lessonWorkspace
        ? '&workspace=' + lessonWorkspace
        : '';

  // The reset of a saved workspace runs after a reload, when its workers
  // have stopped. A scoped workspace can instead supply its own reset.
  const reset =
    desk?.reset ??
    (lessonWorkspace || notebookEmbed
      ? undefined
      : () => {
          history.replaceState(
            { resetDemo: release + suffix },
            '',
            location.pathname + simulator.home,
          );
          location.reload();
        });
  return {
    selection,
    storeId: release + suffix,
    client: {
      prefix,
      suffix,
      query,
      view,
      excerpt,
      notice: lessonWorkspace ? 'This lesson uses a separate workspace.' : undefined,
      publishRun: excerpt ? 'exercise.completed' : undefined,
      resumeRun: exerciseWorkspace ? 'exercise.completed' : undefined,
      keepContext: !!excerpt?.ticket,
      reset,
      resetMessage: desk
        ? 'This restores the sample agents and calls in the invoice demo in all tabs. You lose edits, files and drafts in this demo. Your other workspaces stay intact.'
        : 'This deletes all demo agents, calls, notebook edits, files and drafts in this browser. Saved platforms and their data stay intact.',
      standalone(place: string) {
        return (
          '/ui' +
          (scope ? '?exercise=' + encodeURIComponent(scope) : '') +
          (view === 'map' ? '&ns=helpdesk' : '') +
          (place.startsWith('#') ? place : '#' + place)
        );
      },
    },
  };
}

let active: ReturnType<typeof openSession> | undefined;

export function demoSession() {
  return (active ??= openSession());
}
