// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  Handle,
  NodeToolbar,
  Position,
  useConnection,
  useInternalNode,
  useViewportStore,
} from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import {
  Blocks,
  BrainCircuit,
  Check,
  FlaskConical,
  Globe,
  KeyRound,
  Plus,
  Scale,
  SlidersHorizontal,
  Trash2,
  Webhook,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';

import { TypeSign } from '../../components/agent-type.js';
import { KindMark, partyKind } from '../../components/party.js';
import { ThingImage, useThingPicture } from '../../components/thing-picture.js';
import { Avatar, cx, Tag } from '../../components/ui.js';
import { dotOf, toneOf } from '../../model/agent.js';
import { activeWord } from '../../model/figures.js';
import { saysOf } from '../../model/map/drawn.js';
import { hungAt } from '../../model/map/fit.js';
import { heldNow } from '../../model/map/live.js';
import { holderOf } from '../../model/map/picture.js';
import type {
  DrawnAbsent,
  DrawnBlock,
  DrawnOut,
  DrawnTests,
  DrawnThing,
  Tone,
} from '../../model/map/drawn.js';
import { SIZES, TESTS_SIDE } from '../../model/map/placing.js';
import { factMoment } from '../../model/time.js';
import { useClock } from '../../state/prefs.js';
import { AddMenu } from './add-menu.js';
import { useIsHot, useMapView } from './context.js';

/** The blocks of the Map, as the canvas knows them. */
export type AgentNode = Node<{ block: DrawnBlock }, 'agent'>;
export type ThingNode = Node<{ thing: DrawnThing }, 'thing'>;
export type TestsNode = Node<{ tests: DrawnTests }, 'tests'>;
export type AbsentNode = Node<{ absent: DrawnAbsent }, 'absent'>;
export type MapNode = AgentNode | ThingNode | TestsNode | AbsentNode;

/** Where a line meets a block, for the canvas alone: a point nobody sees. */
const POINT = 'map-point';

/** The side of a block its tests stand at, and the side they run away to. */
const TOWARDS_TESTS = TESTS_SIDE === 'right' ? Position.Right : Position.Left;
const TOWARDS_AGENT = TESTS_SIDE === 'right' ? Position.Left : Position.Right;

/** The colour of each tone a line and its point are drawn in. */
export const TONES: Record<Tone, string> = {
  quiet: 'var(--border-strong)',
  muted: 'var(--ink-muted)',
  accent: 'var(--accent)',
  red: 'var(--ui-red)',
  ink: 'var(--ink)',
};

/** What each platform agent a source grants by name gives, as a small
 * drawing of the Map's own: on the Map they are the tools an agent
 * reaches for. */
const GIVES: Record<string, LucideIcon> = {
  'cernanto/llm': BrainCircuit,
  'cernanto/decision': Scale,
  'cernanto/search': Globe,
  'cernanto/auth': KeyRound,
  'cernanto/webhook': Webhook,
  'cernanto/config': SlidersHorizontal,
};

/** A thing's short name under its circle: a package's name alone, with
 * no version and no range, which the entry under the pointer still
 * tells; a server's or a document's host; a file's own name, the last
 * part of its path, and a folder's with the stroke after it. */
export function thingName(entry: string): string {
  if (entry.startsWith('npm:')) {
    const written = entry.slice(4);
    // A scope's own `@` begins the name: the range's `@` comes after it.
    const at = written.indexOf('@', 1);
    return at === -1 ? written : written.slice(0, at);
  }
  if (entry.startsWith('file:')) {
    const path = entry.slice(5);
    const last = path.replace(/\/+$/, '').split('/').at(-1) ?? path;
    return path.endsWith('/') ? `${last}/` : last;
  }
  if (entry.startsWith('mcp:') || entry.startsWith('openapi:')) {
    const rest = entry.slice(entry.indexOf(':') + 1);
    try {
      return /^https?:\/\//.test(rest) ? new URL(rest).host : rest;
    } catch {
      return rest;
    }
  }
  return entry.split('/').at(-1) ?? entry;
}

/** Where one line leaves a block: a ring, or a diamond for "served by". */
function Out({ out }: { out: DrawnOut }): ReactNode {
  const hot = useIsHot(out.line);
  const tone = hot ? TONES.ink : TONES[out.tone];
  return (
    <span
      className={cx(
        'map-out',
        out.serves && 'map-out-face',
        Math.abs(out.dx) < 14 && 'map-out-mid',
      )}
      style={{
        left: `calc(50% + ${String(out.dx)}px)`,
        borderColor: tone,
        // THE DEFAULT'S DIAMOND IS FILLED, and every other one hollow:
        // the setting is told at the interface's edge, where its lines
        // leave side by side.
        ...(out.filled ? { background: tone } : {}),
        ...(out.faded && !hot ? { opacity: 0.18 } : {}),
      }}
    />
  );
}

/** How many calls an agent holds now, as its copies answered for themselves. */
function Held({ word }: { word: string }): ReactNode {
  return (
    <span
      aria-label={`Holds ${word} ${word === '1' ? 'call' : 'calls'} now`}
      className="figures inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] leading-none font-bold text-on-accent"
    >
      {word}
    </span>
  );
}

/** Nobody: one list, so a block that nobody uses from outside is not drawn again for it. */
const NOBODY: readonly string[] = [];

/** The room the field that adds takes at its block, its list open. */
const ADD_FIELD = { width: 346, height: 330 };

/**
 * The field that adds, hung at its block where it shows whole: under
 * its block where there is room, and over it where the canvas ends
 * under it. Where its block stands on the canvas is read by this
 * field alone, and only while it is open.
 */
function AddHere({ id }: { id: string }): ReactNode {
  const node = useInternalNode(id);
  const hung = useViewportStore((state) => {
    if (node === undefined) return 'under left';
    const [x, y, zoom] = state.transform;
    const at = hungAt(
      {
        x: node.internals.positionAbsolute.x * zoom + x,
        y: node.internals.positionAbsolute.y * zoom + y,
        width: (node.measured.width ?? node.width ?? 0) * zoom,
        height: (node.measured.height ?? node.height ?? 0) * zoom,
      },
      { width: state.width, height: state.height },
      ADD_FIELD,
    );
    return `${at.side} ${at.from}`;
  });
  return (
    <NodeToolbar
      isVisible
      position={hung.startsWith('over') ? Position.Top : Position.Bottom}
      offset={14}
      align={hung.endsWith('right') ? 'end' : 'start'}
    >
      <AddMenu owner={id} />
    </NodeToolbar>
  );
}

/** An agent's block. */
export function AgentBlock({ id, data }: NodeProps<AgentNode>): ReactNode {
  const { block } = data;
  const { agent } = block;
  const view = useMapView();
  const [clock] = useClock();
  const face = agent.type === 'interface';
  const worker = agent.type === 'worker';
  const line = agent.ls;
  // The calls it holds: the stream's own count where the stream knows
  // them, and what the listing told where it cannot tell.
  const sum = heldNow(line?.incomingActive, block.holding, block.known);
  const active = face ? 0 : (sum ?? 0);
  const asked = line?.copiesAsked ?? 0;
  // A copy that did not answer the listing left its count unknown: the
  // stream's count is nobody's answer, and says what it holds.
  const unanswered = !face && !block.known && asked > 0 && (line?.copiesAnswered ?? asked) === 0;
  const held =
    line === undefined || face ? '' : block.known ? String(sum ?? 0) : activeWord(line, sum);
  const holds = active > 0 || unanswered;
  const waits = (view.planeAgents.byId.get(id)?.asks.length ?? 0) > 0;
  // The agents that use it and are not drawn, where the Map is narrowed to some prefixes.
  const more = view.usedBy.get(id) ?? NOBODY;
  // While a line is pulled: who can take it, and who is under it.
  const pulled = useConnection();
  const pulling = pulled.inProgress;
  const from = pulled.fromNode?.id ?? '';
  const why = pulling && from !== id ? view.refusal(from, id) : undefined;
  const takes = pulling && from !== id && why === undefined;
  const under = takes && pulled.toNode?.id === id;
  const dim = pulling ? !takes && from !== id : block.faded;
  const addingHere = view.adding?.at === 'block' && view.adding.id === id;
  const shown = block.chosen || addingHere || (pulling && from === id);
  const says = saysOf(agent);
  const canAdd = view.writes && !agent.discarded && agent.standaloneOf === undefined;
  const style: CSSProperties =
    block.chosen && !pulling ? { boxShadow: '0 0 0 1px var(--ink), var(--ui-shadow)' } : {};
  const verified = agent.entry?.verified?.at;
  return (
    <div
      title={
        pulling && why !== undefined && why !== 'granted'
          ? why
          : says === ''
            ? agent.id
            : `${agent.id}\n${says}`
      }
      style={{ ...style, width: block.box.width, height: block.box.height }}
      className={cx(
        'map-block relative flex flex-col justify-center border font-sans transition-opacity',
        // The + stands over the points under it, and they are not drawn meanwhile.
        shown && canAdd && 'map-plus-on',
        (!canAdd || (pulling && from !== id)) && 'map-plus-off',
        // A worker is where a path starts: nothing can call it. Its
        // block is round at both ends, and a tall one keeps round corners.
        worker
          ? cx(block.tall ? 'rounded-[26px]' : 'rounded-full', 'pr-4 pl-2.5')
          : agent.type === 'module'
            ? 'rounded-lg px-3.5'
            : 'rounded-lg px-2',
        face ? 'border-dashed bg-ground' : 'bg-surface',
        under
          ? 'border-accent'
          : block.chosen && !pulling
            ? 'border-ink'
            : holds && !face
              ? 'border-accent'
              : agent.unborn
                ? 'border-dashed border-ink-muted'
                : 'border-line-strong',
        // The edge breathes only where the agent's calls are followed as they happen.
        holds && !block.chosen && !dim && !pulling && block.live && 'map-at-work',
        dim && 'opacity-25',
        agent.discarded && 'border-dotted opacity-60',
      )}
    >
      {under && (
        <span
          className={cx(
            'pointer-events-none absolute -inset-[4px] border-2 border-accent',
            worker ? (block.tall ? 'rounded-[30px]' : 'rounded-full') : 'rounded-[10px]',
          )}
        />
      )}
      <Handle
        id="top"
        type="target"
        position={Position.Top}
        className={POINT}
        isConnectable={false}
      />
      <Handle
        id="tests"
        type="target"
        position={TOWARDS_TESTS}
        className={POINT}
        isConnectable={false}
        style={{ top: SIZES.block.height / 2 }}
      />
      {/* A module is a part of the agents that use it: a bar inside each end of its block. */}
      {agent.type === 'module' && (
        <>
          <span className="pointer-events-none absolute inset-y-0 left-[6px] w-px bg-line-strong" />
          <span className="pointer-events-none absolute inset-y-0 right-[6px] w-px bg-line-strong" />
        </>
      )}
      <div className="flex items-center gap-2">
        {/* The agent's own picture, as on every other screen: round, its two letters, its dot. */}
        <Avatar
          agentId={agent.id}
          size={32}
          // Its dot is full while it holds a call, by the same count as its badge.
          dot={
            line === undefined || agent.unborn
              ? undefined
              : dotOf({ type: line.type, status: line.status, incomingActive: sum ?? 0 })
          }
          status={line?.status}
          ground={face ? 'var(--ground)' : 'var(--surface)'}
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] leading-[18px] font-medium text-ink">
            {block.name}
          </div>
          <div className="flex h-4 items-center gap-1 text-[11px] leading-4 text-ink-muted">
            <TypeSign type={agent.type} size={12} />
            <span>{agent.type}</span>
            {line?.status === 'Failed' && <span className="text-bad">· Failed</span>}
            {waits && line?.status !== 'Failed' && <span className="truncate">· Waiting</span>}
            {/* The tag stands inside its block: its top edge is where lines arrive. */}
            {block.compiling ? (
              <span className="ml-auto inline-flex items-center gap-1">
                <span className="ring text-[9px]" aria-hidden="true" />
                <Tag>Compiling</Tag>
              </span>
            ) : (
              agent.draft && (
                <span className="ml-auto inline-flex">
                  <Tag>Draft</Tag>
                </span>
              )
            )}
          </div>
        </div>
      </div>
      {/* In the full form: what the agent does, the first sentence of its source. */}
      {block.tall && (
        <div className="mt-1.5 line-clamp-2 text-[11px] leading-[15px] text-ink-secondary">
          {says}
        </div>
      )}
      {holds && (
        <span className="absolute -top-2 -right-2">
          <Held word={held} />
        </span>
      )}
      {more.length > 0 && (
        <span
          title={`Used by ${String(more.length)} more that ${
            more.length === 1 ? 'is' : 'are'
          } not drawn: ${more.map((id) => view.names.get(id) ?? id).join(', ')}`}
          aria-label={`Used by ${String(more.length)} more that are not drawn`}
          className="figures absolute -top-2 right-5 rounded-full border border-line-strong bg-surface px-1 text-[9.5px] leading-[13px] text-ink-secondary"
        >
          +{more.length}
        </span>
      )}
      {block.outside && (
        <span
          title="Called from outside the namespace"
          className="absolute -top-[15px] left-[26px] flex flex-col items-center"
        >
          <span className="h-[10px] w-px bg-ink-muted" />
          <span className="border-x-[3.5px] border-t-[5px] border-x-transparent border-t-ink-muted" />
        </span>
      )}
      {/* THE DOCUMENT IT IMPLEMENTS is told by a mark on its block, which
          a press chooses: its panel says what it is and takes it off. */}
      {agent.documents.slice(0, 1).map((document) => {
        const chosen =
          view.chosen?.kind === 'line' &&
          view.chosen.id === `${holderOf(agent.id, 'serves')} > ${document.entry}`;
        return (
          <button
            key={document.id}
            type="button"
            title={`Implements ${thingName(document.entry)}`}
            aria-label={`The document ${agent.id} implements`}
            className={cx(
              'nodrag nopan absolute -top-2 inline-flex size-4 items-center justify-center rounded-full border bg-surface',
              chosen
                ? 'border-ink'
                : document.fresh
                  ? 'border-dashed border-accent'
                  : 'border-line-strong',
              block.outside ? 'left-10' : 'left-3',
            )}
            onClick={(event) => {
              event.stopPropagation();
              view.chooseThing(document);
            }}
          >
            <KindMark kind="openapi" size={11} />
          </button>
        );
      })}
      {block.tests !== 'none' && !block.testsBlock && (
        <button
          type="button"
          title={
            verified === undefined
              ? 'Tests: the deployed package is not verified'
              : `The deployed package passed its tests ${factMoment(verified, clock)}`
          }
          aria-label={`The tests of ${agent.id}`}
          className={cx(
            'nodrag nopan absolute top-1/2 inline-flex size-4 -translate-y-1/2 items-center justify-center rounded-full border bg-surface',
            TESTS_SIDE === 'right' ? '-right-2' : '-left-2',
            block.tests === 'unverified'
              ? 'border-accent text-accent-text'
              : 'border-line-strong text-ink-muted',
          )}
          onClick={(event) => {
            event.stopPropagation();
            view.chooseTests(id);
          }}
        >
          <FlaskConical size={10} strokeWidth={2} />
        </button>
      )}
      {/* AN AGENT WHOSE SOURCE SAYS NOTHING OF ITS TESTS HAS NO TESTS
          BLOCK. The way to write some stands where that block would:
          a small mark, there under the pointer and on the chosen agent. */}
      {block.addsTests && !block.testsBlock && view.writes && !pulling && (
        <button
          type="button"
          title="Add tests"
          aria-label={`Add tests to ${agent.id}`}
          className={cx(
            'nodrag nopan map-add-tests absolute top-1/2 inline-flex h-4 -translate-y-1/2 items-center gap-px rounded-full border border-line-strong bg-surface px-1 text-ink-muted hover:border-ink hover:text-ink',
            TESTS_SIDE === 'right' ? '-right-4' : '-left-4',
            shown && 'map-add-tests-shown',
          )}
          onClick={(event) => {
            event.stopPropagation();
            view.chooseTests(id);
          }}
        >
          <FlaskConical size={10} strokeWidth={2} />
          <Plus size={9} strokeWidth={2.5} />
        </button>
      )}
      {/* Where each line leaves: a ring for a use, a small diamond for "served by". */}
      {block.outs.map((out) => (
        <Out key={out.line} out={out} />
      ))}
      {/* Where a pulled line may be let go: the whole block. */}
      <Handle
        id="drop"
        type="target"
        position={Position.Top}
        isConnectableStart={false}
        className="map-drop"
        style={{ pointerEvents: pulling ? 'all' : 'none' }}
      />
      <Handle
        id="bottom"
        type="source"
        position={Position.Bottom}
        className={POINT}
        isConnectable={false}
      />
      {/* The +: pressed, it opens the field that adds; pulled, it draws
          a line. An interface's is a diamond: pulled onto an agent, that
          agent implements it. */}
      {canAdd && (
        <Handle
          id="plus"
          type="source"
          position={Position.Bottom}
          isConnectableEnd={false}
          aria-label={face ? `Add an agent that implements ${agent.id}` : `Add to ${agent.id}`}
          className={cx(
            'map-plus',
            face && 'map-plus-face',
            shown && 'map-plus-shown',
            pulling && from !== id && 'map-plus-away',
          )}
          onClick={(event) => {
            // A press on the + is no press on its block.
            event.stopPropagation();
            view.toggleAdd(id);
          }}
        >
          <Plus size={12} strokeWidth={2.25} className="pointer-events-none" />
        </Handle>
      )}
      {/* The bin stands at its block's corner, at the side the tests do
          not stand at, and is a part of the picture as its block is:
          nothing of the agent's row and no line lies under it. */}
      {block.chosen && !pulling && view.writes && !agent.discarded && (
        <button
          type="button"
          title={agent.unborn ? 'Discard the draft' : 'Delete the agent…'}
          aria-label={agent.unborn ? `Discard the draft ${agent.id}` : `Delete ${agent.id}`}
          className={cx(
            'nodrag nopan sheet absolute -top-1 inline-flex size-6 items-center justify-center text-ink-secondary hover:text-bad',
            TESTS_SIDE === 'right' ? '-left-8' : '-right-8',
          )}
          onClick={(event) => {
            // A press on the bin is no press on its block.
            event.stopPropagation();
            view.removeAgent(id);
          }}
        >
          <Trash2 size={13} />
        </button>
      )}
      {addingHere && <AddHere id={id} />}
    </div>
  );
}

/** The short line that joins a small thing in a block's row to what
 * stands before it: fine dots, as the line of an agent's tests is, and
 * the accent's dashes for one a draft added. */
function Join({
  joined,
  width,
  size,
  fresh,
}: {
  joined: NonNullable<DrawnThing['joined']>;
  /** How wide the thing's own box is, and its circle. */
  width: number;
  size: number;
  fresh: boolean;
}): ReactNode {
  const { length } = joined;
  return (
    <svg
      aria-hidden="true"
      width={length}
      height={4}
      className="pointer-events-none absolute"
      style={{
        top: size / 2 - 2,
        left: joined.to === 'left' ? (width - size) / 2 - length : (width + size) / 2,
      }}
    >
      <line
        x1={0}
        y1={2}
        x2={length}
        y2={2}
        stroke={fresh ? 'var(--accent)' : 'var(--border-strong)'}
        strokeWidth={fresh ? 1.4 : 1.9}
        strokeLinecap="round"
        strokeDasharray={fresh ? '6 4' : '0.1 5'}
      />
    </svg>
  );
}

/** The small block of a thing of an agent: a circle that holds its
 * picture, with its short name under it. One that hangs under its
 * agent, or under its agent's tests, is joined to them by a line of the
 * picture; one that stands in the agent's row, in the compact form, is
 * smaller and carries its own short line. */
export function ThingBlock({ id, data }: NodeProps<ThingNode>): ReactNode {
  const { thing: drawn } = data;
  const { thing } = drawn;
  const view = useMapView();
  const pulled = useConnection();
  const pulling = pulled.inProgress;
  const from = pulled.fromNode?.id ?? '';
  const takes = pulling && view.refusal(from, id) === undefined;
  const under = takes && pulled.toNode?.id === id;
  const inRow = drawn.joined !== undefined;
  const size = inRow ? SIZES.bead.circle : 36;
  const mock = thing.mock !== undefined;
  // A PLATFORM AGENT AMONG WHAT AN AGENT USES IS A TOOL, AND IS DRAWN AS
  // ONE: its own drawing in its colour on the light plate every other
  // thing stands on. A disc of colour is an agent's own picture, and a
  // tool drawn as one read as a small agent of the namespace. One that
  // has no drawing of its own carries the platform's.
  const Gives = thing.kind === 'platform' ? (GIVES[thing.entry] ?? Blocks) : undefined;
  // THE PICTURE OF THE THING, as its own site or its publisher shows
  // it, where the plane found one; the mark of its kind stands where it
  // found none. The package of the agent that uses it is told with it,
  // since an OpenAPI document's own words are read from the package; an
  // entry a draft added is in no package yet, and is asked by itself.
  const digest = thing.fresh ? undefined : view.packages.get(thing.owner);
  const picture = useThingPicture(thing.entry, { digest });
  const kind = partyKind(thing.entry);
  // An agent goes by the name its block would carry on the Map.
  const name =
    thing.kind === 'agent'
      ? (view.names.get(thing.entry) ?? thingName(thing.entry))
      : thingName(thing.entry);
  return (
    <div
      title={
        drawn.serving
          ? `${thing.entry} is the default for ${thing.owner}`
          : mock
            ? `${thing.entry}: the tests replace it with a mock`
            : thing.entry
      }
      className={cx(
        'relative flex flex-col items-center font-sans',
        inRow ? 'gap-[3px]' : 'gap-1',
        (pulling ? !takes : drawn.faded) && 'opacity-25',
        // Laid over the picture, a thing stands on a plate of the
        // ground's own colour: what lies behind it is not read through it.
        drawn.over && 'map-over',
      )}
      style={{ width: drawn.box.width, height: drawn.over ? drawn.box.height : undefined }}
    >
      <Handle
        id="top"
        type="target"
        position={Position.Top}
        className={POINT}
        isConnectable={false}
      />
      <Handle
        id="drop"
        type="target"
        position={Position.Top}
        isConnectableStart={false}
        className="map-drop"
        style={{ pointerEvents: pulling ? 'all' : 'none' }}
      />
      {drawn.joined !== undefined && (
        <Join joined={drawn.joined} width={drawn.box.width} size={size} fresh={thing.fresh} />
      )}
      <span
        className={cx(
          'relative inline-flex shrink-0 items-center justify-center rounded-full border text-white',
          under
            ? 'border-accent'
            : drawn.chosen
              ? 'border-ink'
              : thing.fresh
                ? 'border-dashed border-accent'
                : 'border-line-strong',
          // A logo is drawn for a light ground: its plate is light in the dark
          // look too. Every drawing of the page's own, a platform agent's, the
          // mark of a kind and a file's, stands on the look's own plate.
          picture === undefined ? 'bg-surface' : 'bg-white',
        )}
        style={{
          width: size,
          height: size,
          ...(drawn.chosen ? { boxShadow: '0 0 0 1px var(--ink)' } : {}),
          // The colour a name is written in stands on either ground, as a disc's own does not.
          ...(Gives === undefined
            ? {}
            : { color: `var(--ui-name-${String(toneOf(thing.entry))})` }),
        }}
      >
        {under && (
          <span className="pointer-events-none absolute -inset-[4px] rounded-full border-2 border-accent" />
        )}
        {Gives !== undefined ? (
          <Gives size={inRow ? 15 : 18} strokeWidth={1.9} />
        ) : picture !== undefined ? (
          <ThingImage src={picture} size={inRow ? 17 : 22} className="rounded-[3px]" />
        ) : thing.kind === 'agent' ? (
          // AN AGENT OF THE NAMESPACE, OUTSIDE THE PREFIXES THE MAP IS
          // NARROWED TO, is drawn as itself: its own disc, small.
          <Avatar agentId={thing.entry} size={inRow ? 22 : 30} />
        ) : kind === 'agent' ? null : (
          <KindMark kind={kind} size={inRow ? 16 : 20} />
        )}
        {drawn.serving && (
          <span className="absolute -top-[7px] left-1/2 inline-flex items-center gap-1 rounded-sm border border-line-strong bg-ground px-[3px] text-[9px] leading-[12px] font-medium text-ink-secondary">
            {inRow && <span aria-hidden="true" className="size-[5px] rotate-45 bg-current" />}
            default
          </span>
        )}
        {/* A PLATFORM AGENT THE TESTS REPLACE says so on its circle, as the
            line to an agent says it beside itself. */}
        {mock && (
          <span
            className={cx(
              'absolute -top-[7px] left-[62%] rounded-sm border bg-ground px-[3px] text-[8.5px] leading-[11px] font-medium',
              thing.mock === 'draft'
                ? 'border-accent text-accent-text'
                : 'border-line-strong text-ink-secondary',
            )}
          >
            mock
          </span>
        )}
      </span>
      <span
        className={cx(
          'flex max-w-full items-center justify-center gap-1 text-[11px] leading-[14px] text-ink-secondary',
          thing.kind !== 'platform' && thing.kind !== 'agent' && 'mono text-[10.5px]',
        )}
      >
        {/* WHAT KIND OF THING IT IS, WHERE ITS OWN PICTURE STANDS IN THE
            CIRCLE: a logo does not say whether the thing is a package, a
            server or a document, so the mark of its kind stands before
            its name. A thing with no picture of its own shows that mark
            as its circle, and does not say it twice. */}
        {picture !== undefined && kind !== 'agent' && (
          <span className="map-thing-kind inline-flex shrink-0">
            <KindMark kind={kind} size={inRow ? 11 : 12} />
          </span>
        )}
        <span className="min-w-0 truncate">{name}</span>
      </span>
      {/* A thing in a block's row has no line of the picture to carry
          the press that takes it away: it stands over the thing itself. */}
      {inRow && drawn.chosen && !pulling && view.writes && (
        <NodeToolbar isVisible position={Position.Top} offset={5}>
          <button
            type="button"
            title="Remove"
            aria-label={`Remove ${thing.entry}`}
            className="sheet inline-flex size-6 items-center justify-center rounded-full text-ink-secondary hover:text-ink"
            onClick={(event) => {
              // A press on it is no press on the thing it stands over.
              event.stopPropagation();
              view.removeThing(thing);
            }}
          >
            <X size={13} />
          </button>
        </NodeToolbar>
      )}
    </div>
  );
}

/** An agent's tests, as a block beside it. What they use is drawn as
 * what the agent uses is: their lines leave their lower edge, each from
 * a point of its own, and their + stands on that edge. Pressed, it
 * opens the field that adds what the tests use; pulled onto a block,
 * the tests use that block. */
export function TestsBlock({ id, data }: NodeProps<TestsNode>): ReactNode {
  const { tests } = data;
  const view = useMapView();
  const pulled = useConnection();
  const pulling = pulled.inProgress;
  const from = pulled.fromNode?.id ?? '';
  const addingHere = view.adding?.at === 'block' && view.adding.id === id;
  const shown = tests.chosen || addingHere || (pulling && from === id);
  return (
    <div
      title={`The tests of ${tests.agent.id}`}
      style={{
        width: SIZES.tests.width,
        height: SIZES.tests.height,
        ...(tests.chosen ? { boxShadow: '0 0 0 1px var(--ink), var(--ui-shadow)' } : {}),
      }}
      className={cx(
        'map-tests relative flex items-center gap-1.5 rounded-md border bg-surface px-2 font-sans text-[12px] text-ink',
        // The + stands over the points under it, and they are not drawn meanwhile.
        shown && view.writes && 'map-plus-on',
        (!view.writes || (pulling && from !== id)) && 'map-plus-off',
        tests.chosen ? 'border-ink' : 'border-line-strong',
        (pulling ? from !== id : tests.faded) && 'opacity-25',
        tests.over && 'map-over',
      )}
    >
      <FlaskConical size={13} strokeWidth={1.75} className="shrink-0 text-ink-secondary" />
      <span className="flex-1">Tests</span>
      {tests.passed ? (
        // The check is the deployed package's: a draft's tests have not
        // run, and its check is drawn quiet.
        <Check
          size={13}
          strokeWidth={2.5}
          style={{ color: tests.agent.draft ? 'var(--ink-muted)' : 'var(--ui-green)' }}
        />
      ) : (
        <span className="size-2 rounded-full bg-accent" />
      )}
      <Handle
        id="out"
        type="source"
        position={TOWARDS_AGENT}
        className={POINT}
        isConnectable={false}
      />
      {/* Where each line of the tests leaves: a ring on their lower edge. */}
      {tests.outs.map((out) => (
        <Out key={out.line} out={out} />
      ))}
      <Handle
        id="bottom"
        type="source"
        position={Position.Bottom}
        className={POINT}
        isConnectable={false}
      />
      {view.writes && (
        <Handle
          id="plus"
          type="source"
          position={Position.Bottom}
          isConnectableEnd={false}
          aria-label={`Add to the tests of ${tests.agent.id}`}
          className={cx(
            'map-plus map-plus-under',
            shown && 'map-plus-shown',
            pulling && from !== id && 'map-plus-away',
          )}
          onClick={(event) => {
            // A press on the + is no press on the tests.
            event.stopPropagation();
            view.toggleAdd(id);
          }}
        >
          <Plus size={12} strokeWidth={2.25} className="pointer-events-none" />
        </Handle>
      )}
      {addingHere && <AddHere id={id} />}
    </div>
  );
}

/** An agent a source names that the namespace does not hold: the
 * connection that is missing, drawn. */
export function AbsentBlock({ id, data }: NodeProps<AbsentNode>): ReactNode {
  const { absent } = data;
  const view = useMapView();
  const pulled = useConnection();
  return (
    <div
      title={`${id}: the plane does not have this agent`}
      style={{ width: absent.box.width, height: absent.box.height }}
      className={cx(
        'flex flex-col justify-center rounded-lg border border-dashed border-line-strong bg-ground px-2.5 font-sans',
        (pulled.inProgress || absent.faded) && 'opacity-25',
      )}
    >
      <Handle
        id="top"
        type="target"
        position={Position.Top}
        className={POINT}
        isConnectable={false}
      />
      <span className="truncate text-[12px] leading-[16px] text-ink-secondary">
        {view.names.get(id) ?? id}
      </span>
      <span className="truncate text-[10.5px] leading-[14px] text-ink-muted">
        The plane does not have it
      </span>
    </div>
  );
}
