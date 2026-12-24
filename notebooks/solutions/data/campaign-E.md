# E · Campaign policy

Source and generated program used in the recorded simulation.

- sourceHash `1e165d91020e5c298150a74027b2da6172c688e7ff5f68fa4cef6bf8365fca2a`
- policyDigest `sha256:86b6ded1a64705e60d55b4257e7d45f7d5d1fab4186d56f488724985fe2af266`
- replayDigest `sha256:0b06bea41f4d7500e3d01b3d16a042be315482587323269be86363ad15fbfa66`
- callId `campaign-trial-growth/solutions/campaign-optimization/replay:20144:c-8614087b-98af-444c-b402-6af13114d251-3`
- verified `2026-12-23T08:47:07.631Z`

## English

```text
# Campaign policy

Type: module

Review every campaign in the pool before allocating an increase.
Consider eligible increases in the priority order of the approved plan.
Break a tie by campaign ID in ascending literal order.
Accept an increase only when the entire amount fits.
If the whole increase does not fit, defer this campaign and consider the next one.
Explain every deferral. If an expected campaign is missing, grant no increases in that pool.

Work in whole EUR cents. Require complete unique membership and
distinct budgets. A duplicate, unknown budget, invalid setting,
unrecognized member or bad priority invalidates the pool. Report
missing IDs separately. The plan's decrease threshold lies above its
maximum CPA and its smallest amount at or below its largest. Count
every current setting including paused ones and subtract open holds once. Never spend a pending decrease.
Preserve a positive shortfall when over the limit.

Hold a frozen, cooling, ineligible, shared or restricted campaign, and
one whose current amount is zero. Preserve a supplied exclusion. Only an independently verified pause
of an otherwise eligible unavailable occurrence can propose a pause.
For amounts require on-sale inventory and a closed-through day no
earlier than the minimum closed day. Use consecutive calendar dates
ending on the closed-through day. Never skip a missing, duplicate,
incomplete or unqualified day. Require a source revision, integral
nonnegative costs and at least the positive plan minimum of qualified
orders on each required day. Compare exactly without rounding CPA.

Require all of the last three complete days to meet the target before raising the amount.
At or below the plan's maximum CPA qualifies. Raise by 10 percent.
When both latest days cost at least the plan's decrease threshold per
order lower by 10 percent. Otherwise keep the current amount. Round changes toward the original
setting to a whole cent. A signed exception can change magnitude
only in the supported direction and needs both approvals. When the plan
asks for a manual review, an ordinary change needs both approvals too. Never
substitute the ordinary target for a refused exception. Block a
change beyond 25 percent or a target outside the plan's smallest and
largest amount.
Compare the final representable amounts in integer arithmetic.
Reject unsafe units, bad inputs and overflow. Return decisions in
stable priority order including original amounts, ordinary and
selected settings, increment, room before and after and reasons.
Hold, keep and defer leave the amount unchanged.

For a box-office notice, pause a campaign only when the whole instruction asks to stop that performance and the reading, signed closure and campaign mapping agree.
The only executable wording is “Stop the MAT-17 listing for 17 October 2026 at 14:00.”
with the actual approved identifier, day and time in those places.
A single following “Keep the EVE-17 listing for 17 October 2026 at 19:30.”
is allowed when it names another performance the venue lists, with its
own day and time. Match the whole message.
Require stop_listing, a literal quote of the stop reference,
authorization, eligibility, final close and unavailable inventory.
A wrong candidate is target_mismatch. Refer all other prose.

## Tests

At €120.01 the 10 percent targets are €132.01 and €108.01.
An €80 and a €120 budget share €212. River needs €12 first
and North needs €8 second. Try the opposite row order, one cent
less room, an exact fit, a missing campaign and a late correction.
Under a plan whose decrease threshold is €15, two days at €12 per order
keep the amount. A campaign at €0 is held and the others are reviewed.
Under a plan that asks for a manual review the ordinary €132 needs approval.
Check both a true and a negated pause, including two closed shows, and
a Keep sentence that names a performance the venue does not list.

Increases now require three days while decreases still require only two.
At €9, €6 and €7, never raise. At €6, €6 and €7 the full change fits.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
```

## Compiled

<!-- prettier-ignore -->
```ts
import { debuglog, inspect } from 'node:util';
import { z } from 'zod';

const debug = debuglog('agent');

/** One local day of a campaign's results. */
export interface Day {date: string; costCents: number; qualifiedOrders: number; complete: boolean; revision: string;}
/** One campaign of a pool: its daily amount, its days and the facts that can hold it. */
export interface Member {id:string; budgetId:string; name:string; currentCents:number; priority:number; days:Day[]; eligible:boolean; dedicated:boolean; frozen:boolean; cooling:boolean; inventory:'on_sale'|'unavailable'|'blocked'|'unknown'; exclusion?:string; verifiedPause?:boolean; exceptionCents?:number;}
/**
 * One approved plan at one cutoff, with every campaign it expects and the limits the company set.
 * `maximumCpaCents` is the most an order may cost for an increase, `lowerCpaCents` the least it costs
 * for a decrease, and a new amount lies between `minimumTargetCents` and `maximumTargetCents`.
 * With `manualReview` every change needs approval, an ordinary one too.
 */
export interface Pool {allocationId:string;accountId:string;currency:string;timeZone:string;asOf:string;closedThrough:string;minimumClosedDay:string;snapshotId:string;planId:string;settingsLimitCents:number;openHoldsCents:number;maximumCpaCents:number;lowerCpaCents:number;minimumTargetCents:number;maximumTargetCents:number;minimumOrders:number;manualReview?:boolean;expectedCampaignIds:string[];campaigns:Member[];}
/** What a review decided for one campaign. */
export interface Decision {id:string;budgetId:string;priority:number;currentCents:number;ordinaryCents:number;targetCents:number;increaseCents:number;action:'raise'|'lower'|'keep'|'hold'|'defer'|'pause';reason:string;roomBeforeCents:number;roomAfterCents:number;approvalRequired:boolean;}
/** One complete review of a pool. */
export interface Plan {decisions:Decision[];missing:string[];complete:boolean;currentCents:number;proposedCents:number;roomCents:number;shortfallCents:number;}

/** One performance the venue lists. */
export interface Listing {eventId:string;day:string;time:string;}
/** One notice with its proposed reading, the approved performance, the venue's listed performances and the independent witnesses. */
export interface Notice {text:string;candidate:string;intent:string;quote:string;eventId:string;day:string;time:string;listings:Listing[];authorized:boolean;closed:boolean;eligible:boolean;inventory:string;}

const noticeSchema: z.ZodType<Notice> = z.object({
  text: z.string(),
  candidate: z.string(),
  intent: z.string(),
  quote: z.string(),
  eventId: z.string(),
  day: z.string(),
  time: z.string(),
  listings: z.array(z.object({ eventId: z.string(), day: z.string(), time: z.string() })),
  authorized: z.boolean(),
  closed: z.boolean(),
  eligible: z.boolean(),
  inventory: z.string(),
});

const daySchema = z.object({
  date: z.string(),
  costCents: z.number(),
  qualifiedOrders: z.number(),
  complete: z.boolean(),
  revision: z.string(),
});

const memberSchema = z.object({
  id: z.string(),
  budgetId: z.string(),
  name: z.string(),
  currentCents: z.number(),
  priority: z.number(),
  days: z.array(daySchema),
  eligible: z.boolean(),
  dedicated: z.boolean(),
  frozen: z.boolean(),
  cooling: z.boolean(),
  inventory: z.enum(['on_sale', 'unavailable', 'blocked', 'unknown']),
  exclusion: z.string().optional(),
  verifiedPause: z.boolean().optional(),
  exceptionCents: z.number().optional(),
});

const poolSchema = z.object({
  allocationId: z.string(),
  accountId: z.string(),
  currency: z.string(),
  timeZone: z.string(),
  asOf: z.string(),
  closedThrough: z.string(),
  minimumClosedDay: z.string(),
  snapshotId: z.string(),
  planId: z.string(),
  settingsLimitCents: z.number(),
  openHoldsCents: z.number(),
  maximumCpaCents: z.number(),
  lowerCpaCents: z.number(),
  minimumTargetCents: z.number(),
  maximumTargetCents: z.number(),
  minimumOrders: z.number(),
  manualReview: z.boolean().optional(),
  expectedCampaignIds: z.array(z.string()),
  campaigns: z.array(memberSchema),
});

type ParsedMember = z.output<typeof memberSchema>;
type ParsedPool = z.output<typeof poolSchema>;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** An ISO date written as the notice wording writes it; any other text as it is. */
function spokenDay(day: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined;
  return match && month !== undefined ? `${Number(match[3])} ${month} ${match[1]}` : day;
}

function judgeNotice(notice: Notice): { pause: boolean; reason: string } {
  const refer = { pause: false, reason: 'refer' };
  const stop = `Stop the ${notice.eventId} listing for ${spokenDay(notice.day)} at ${notice.time}.`;
  const text = notice.text.trim();
  if (notice.eventId === '' || !text.startsWith(stop)) return refer;
  const rest = text.slice(stop.length);
  if (rest !== '') {
    const sentence = rest.trimStart();
    const keepsListed = notice.listings.some(
      (listing) =>
        listing.eventId !== notice.eventId &&
        sentence === `Keep the ${listing.eventId} listing for ${spokenDay(listing.day)} at ${listing.time}.`,
    );
    if (sentence === rest || !keepsListed) return refer;
  }
  if (notice.candidate !== notice.eventId) return { pause: false, reason: 'target_mismatch' };
  const quoted = notice.quote.includes(notice.eventId) && stop.includes(notice.quote);
  const agreed =
    notice.intent === 'stop_listing' &&
    quoted &&
    notice.authorized &&
    notice.eligible &&
    notice.closed &&
    notice.inventory === 'unavailable';
  return agreed ? { pause: true, reason: 'stop_listing' } : refer;
}

/**
 * Whether the original instruction and independent witnesses agree.
 *
 * A campaign is paused only when the whole instruction asks to stop that
 * performance and the reading, signed closure and campaign mapping agree.
 * The only executable wording is “Stop the MAT-17 listing for 17 October 2026
 * at 14:00.” with the actual approved identifier, day and time in those places.
 * A single following “Keep the EVE-17 listing for 17 October 2026 at 19:30.”
 * is allowed when it names another performance the venue lists, with its own
 * day and time. The whole message is matched. The judgment rests on the notice
 * alone.
 *
 * @param notice - `text` is the original message; `candidate`, `intent` and
 *   `quote` are the reading of it (`quote` a literal quote of the stop
 *   reference, naming the identifier); `eventId`, `day` (`2026-10-17` or
 *   `17 October 2026`) and `time` are the approved performance; `listings` are
 *   the performances the venue lists (`day` written in either form);
 *   `authorized`, `closed` (final close), `eligible` and `inventory` (must be
 *   `unavailable`) are the witnesses.
 * @returns `pause` true with reason `stop_listing` when everything agrees;
 *   otherwise `pause` false with reason `target_mismatch` for a wrong
 *   candidate, or `refer` for all other prose and any other disagreement.
 * @example
 * const verdict = await checkNotice({ text: 'Stop the MAT-17 listing for 17 October 2026 at 14:00.', candidate: 'MAT-17', intent: 'stop_listing', quote: 'MAT-17 listing', eventId: 'MAT-17', day: '2026-10-17', time: '14:00', listings: [{ eventId: 'MAT-17', day: '2026-10-17', time: '14:00' }], authorized: true, closed: true, eligible: true, inventory: 'unavailable' });
 * // => { pause: true, reason: 'stop_listing' }
 */
export async function checkNotice(notice:Notice):Promise<{pause:boolean;reason:string}> {
  const parsed = noticeSchema.parse(notice);
  debug('checkNotice arguments: %s', inspect(parsed, { depth: null }));
  const verdict = judgeNotice(parsed);
  debug('checkNotice verdict: %s', inspect(verdict, { depth: null }));
  return verdict;
}

function isUnits(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function safeSum(total: number, value: number): number {
  const sum = total + value;
  if (!Number.isSafeInteger(sum)) throw new Error('invalid pool: amounts overflow safe whole cents');
  return sum;
}

/** The time of a `YYYY-MM-DD` calendar date, undefined when it is not one. */
function calendarTime(date: string): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const time = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== date) return undefined;
  return time;
}

function invalid(what: string): never {
  throw new Error(`invalid pool: ${what}`);
}

function validatePool(pool: ParsedPool): void {
  if (pool.currency !== 'EUR') invalid(`currency ${pool.currency} is not EUR`);
  if (!isUnits(pool.settingsLimitCents)) invalid('invalid setting settingsLimitCents');
  if (!isUnits(pool.openHoldsCents)) invalid('invalid setting openHoldsCents');
  if (!isUnits(pool.maximumCpaCents) || pool.maximumCpaCents === 0) invalid('invalid setting maximumCpaCents');
  if (!isUnits(pool.lowerCpaCents) || pool.lowerCpaCents <= pool.maximumCpaCents) invalid('invalid setting lowerCpaCents');
  if (!isUnits(pool.minimumTargetCents)) invalid('invalid setting minimumTargetCents');
  if (!isUnits(pool.maximumTargetCents) || pool.maximumTargetCents < pool.minimumTargetCents) {
    invalid('invalid setting maximumTargetCents');
  }
  if (!isUnits(pool.minimumOrders) || pool.minimumOrders === 0) invalid('invalid setting minimumOrders');
  if (calendarTime(pool.closedThrough) === undefined) invalid('invalid setting closedThrough');
  if (calendarTime(pool.minimumClosedDay) === undefined) invalid('invalid setting minimumClosedDay');
  const expected = new Set(pool.expectedCampaignIds);
  if (expected.size !== pool.expectedCampaignIds.length) invalid('duplicate expected campaign ID');
  if (expected.has('')) invalid('empty expected campaign ID');
  const ids = new Set<string>();
  const budgets = new Set<string>();
  for (const member of pool.campaigns) {
    if (!expected.has(member.id)) invalid(`unrecognized member ${member.id}`);
    if (ids.has(member.id)) invalid(`duplicate campaign ${member.id}`);
    if (member.budgetId.trim() === '') invalid(`unknown budget of campaign ${member.id}`);
    if (budgets.has(member.budgetId)) invalid(`duplicate budget ${member.budgetId}`);
    if (!isUnits(member.currentCents)) invalid(`invalid setting of campaign ${member.id}`);
    if (member.exceptionCents !== undefined && !isUnits(member.exceptionCents)) {
      invalid(`invalid exception setting of campaign ${member.id}`);
    }
    if (!isUnits(member.priority) || member.priority === 0) invalid(`bad priority of campaign ${member.id}`);
    ids.add(member.id);
    budgets.add(member.budgetId);
  }
}

/** The `count` qualified consecutive days ending on the closed-through day, undefined when any is not. */
function requiredDays(member: ParsedMember, pool: ParsedPool, count: number): ParsedMember['days'] | undefined {
  const end = calendarTime(pool.closedThrough);
  if (end === undefined) return undefined;
  const dates = Array.from({ length: count }, (_, back) => new Date(end - back * 86_400_000).toISOString().slice(0, 10));
  const days: ParsedMember['days'] = [];
  for (const date of dates) {
    const [day, duplicate] = member.days.filter((entry) => entry.date === date);
    if (
      day === undefined ||
      duplicate !== undefined ||
      !day.complete ||
      day.revision.trim() === '' ||
      !isUnits(day.costCents) ||
      !isUnits(day.qualifiedOrders) ||
      day.qualifiedOrders < pool.minimumOrders
    ) {
      return undefined;
    }
    days.push(day);
  }
  return days;
}

interface Proposal {
  action: Decision['action'];
  reason: string;
  ordinaryCents: number;
  targetCents: number;
  approvalRequired: boolean;
}

/** What one member asks for, before room and pool completeness are considered. */
function propose(member: ParsedMember, pool: ParsedPool): Proposal {
  const current = member.currentCents;
  const unchanged = (action: 'hold' | 'keep' | 'pause', reason: string, ordinaryCents: number = current): Proposal => ({
    action,
    reason,
    ordinaryCents,
    targetCents: current,
    approvalRequired: false,
  });
  if (member.exclusion !== undefined) return unchanged('hold', member.exclusion || 'excluded');
  if (member.frozen) return unchanged('hold', 'frozen');
  if (member.cooling) return unchanged('hold', 'cooling');
  if (!member.eligible) return unchanged('hold', 'ineligible');
  if (!member.dedicated) return unchanged('hold', 'shared');
  if (current === 0) return unchanged('hold', 'zero_budget');
  if (member.inventory === 'unavailable') {
    return member.verifiedPause === true ? unchanged('pause', 'verified_pause') : unchanged('hold', 'unavailable');
  }
  if (member.inventory === 'blocked') return unchanged('hold', 'restricted');
  if (member.inventory === 'unknown') return unchanged('hold', 'unknown_inventory');
  if (pool.closedThrough < pool.minimumClosedDay) return unchanged('hold', 'stale_data');
  const latest = requiredDays(member, pool, 2);
  if (latest === undefined) return unchanged('hold', 'unqualified_days');

  const maximum = BigInt(pool.maximumCpaCents);
  const onTarget = (day: ParsedMember['days'][number]): boolean =>
    BigInt(day.costCents) <= maximum * BigInt(day.qualifiedOrders);
  const costly = latest.every((day) => BigInt(day.costCents) >= BigInt(pool.lowerCpaCents) * BigInt(day.qualifiedOrders));
  let meets = latest.every(onTarget);
  // Only a raise depends on the third day.
  if (meets) {
    const raising = requiredDays(member, pool, 3);
    if (raising === undefined) return unchanged('hold', 'unqualified_days');
    meets = raising.every(onTarget);
  }
  const direction = meets ? 1 : costly ? -1 : 0;
  // A tenth floored rounds the change toward the original setting.
  const tenth = Number(BigInt(current) / 10n);
  const ordinary = safeSum(current, direction * tenth);
  const exception = member.exceptionCents;
  if (exception !== undefined && (direction === 0 || Math.sign(exception - current) !== direction)) {
    return unchanged('hold', 'exception_refused', ordinary);
  }
  const target = exception ?? ordinary;
  if (target === current) return unchanged('keep', 'performance', ordinary);
  const beyondQuarter = BigInt(Math.abs(target - current)) * 4n > BigInt(current);
  if (beyondQuarter || target < pool.minimumTargetCents || target > pool.maximumTargetCents) {
    return unchanged('hold', 'change_blocked', ordinary);
  }
  return {
    action: target > current ? 'raise' : 'lower',
    reason: target > current ? 'selected' : 'performance',
    ordinaryCents: ordinary,
    targetCents: target,
    approvalRequired: exception !== undefined || pool.manualReview === true,
  };
}

/**
 * Calculate every member and the pooled result. Use reasons selected, capacity,
 * performance and incomplete_pool for the four reference outcomes, and
 * zero_budget for a campaign whose current amount is zero.
 *
 * Every campaign in the pool is reviewed before an increase is allocated.
 * Eligible increases are considered in the priority order of the approved plan
 * (lowest number first), a tie broken by campaign ID in ascending literal
 * order. An increase is accepted only when the entire amount fits; otherwise
 * this campaign is deferred (`defer`, `capacity`) and the next one considered.
 * Every deferral is explained. If an expected campaign is missing, no increase
 * is granted in that pool (`hold`, `incomplete_pool`).
 *
 * Amounts are whole EUR cents. Membership must be complete and unique and
 * budgets distinct. The plan's decrease threshold lies above its maximum CPA
 * and its smallest amount at or below its largest. Every current setting counts,
 * paused ones included, and open holds are subtracted once. A pending decrease
 * is never spent. A positive shortfall is preserved when over the limit.
 *
 * A frozen, cooling, ineligible, shared or restricted campaign is held, as is
 * one whose current amount is zero, and a supplied exclusion is preserved (it is
 * the reason). Only an independently
 * verified pause (`verifiedPause`) of an otherwise eligible unavailable
 * occurrence proposes a pause. Amounts require on-sale inventory and a
 * closed-through day no earlier than the minimum closed day. The required days
 * are consecutive calendar dates ending on the closed-through day; a missing,
 * duplicate, incomplete or unqualified day is never skipped. Each needs a
 * source revision, integral nonnegative costs and at least the positive plan
 * minimum of qualified orders. CPA is compared exactly, without rounding.
 *
 * All of the last three complete days must meet the target before the amount is
 * raised, by a raising exception too: at or below the plan's maximum CPA
 * qualifies, and the raise is 10 percent. When both latest days cost at least
 * the plan's decrease threshold per order the amount is lowered by 10 percent,
 * which rests on those two days alone. Otherwise it is kept.
 * Changes are rounded toward the original setting to a whole cent. A signed
 * exception (`exceptionCents`, the selected setting) can change magnitude only
 * in the supported direction and needs both approvals (`approvalRequired`). When
 * the plan asks for a manual review (`manualReview`), an ordinary change needs
 * both approvals too. The ordinary target is never substituted for a refused
 * exception. A change beyond
 * 25 percent or a target outside the plan's smallest and largest amount is
 * blocked. Hold, keep, defer and pause leave the amount unchanged.
 *
 * @param pool - The approved plan, its limit and holds, and the campaigns.
 *   Dates are `YYYY-MM-DD`; priorities are positive whole numbers.
 * @returns Decisions in stable priority order with original amount, ordinary and
 *   selected settings, increase (zero unless raised), room before and after and
 *   a reason: `selected`, `capacity`, `performance` (lower or keep),
 *   `incomplete_pool`, `verified_pause`, the exclusion, `frozen`, `cooling`,
 *   `ineligible`, `shared`, `zero_budget`, `unavailable`, `restricted`, `unknown_inventory`,
 *   `stale_data`, `unqualified_days`, `exception_refused` or `change_blocked`.
 *   `missing` lists expected IDs without a campaign, `complete` is true when
 *   there are none, `currentCents` and `proposedCents` sum the current and
 *   selected settings, `roomCents` is the room left (never negative) and
 *   `shortfallCents` how far current settings and holds exceed the limit.
 * @throws When the pool is invalid: a duplicate, unknown budget, invalid
 *   setting (a decrease threshold not above the maximum CPA and a smallest
 *   amount above the largest included), unrecognized member, bad priority,
 *   non-EUR currency, unsafe amount or overflow.
 * @example
 * const plan = await allocatePool(pool);
 * // plan.decisions[0] => { action: 'raise', reason: 'selected', currentCents: 10000, targetCents: 11000, increaseCents: 1000, ... }
 */
export async function allocatePool(pool:Pool):Promise<Plan> {
  const parsed = poolSchema.parse(pool);
  debug('allocatePool arguments: %s', inspect(parsed, { depth: null }));
  validatePool(parsed);

  const present = new Set(parsed.campaigns.map((member) => member.id));
  const missing = parsed.expectedCampaignIds.filter((id) => !present.has(id)).sort();
  const complete = missing.length === 0;
  const currentCents = parsed.campaigns.reduce((total, member) => safeSum(total, member.currentCents), 0);
  const committed = safeSum(currentCents, parsed.openHoldsCents);
  let room = Math.max(0, parsed.settingsLimitCents - committed);
  const shortfallCents = Math.max(0, committed - parsed.settingsLimitCents);

  const ordered = [...parsed.campaigns].sort(
    (a, b) => a.priority - b.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const decisions = ordered.map((member): Decision => {
    let proposal = propose(member, parsed);
    const roomBeforeCents = room;
    if (proposal.action === 'raise') {
      const increase = proposal.targetCents - member.currentCents;
      if (!complete || increase > room) {
        proposal = {
          ...proposal,
          action: complete ? 'defer' : 'hold',
          reason: complete ? 'capacity' : 'incomplete_pool',
          targetCents: member.currentCents,
          approvalRequired: false,
        };
      } else {
        room -= increase;
      }
    }
    return {
      id: member.id,
      budgetId: member.budgetId,
      priority: member.priority,
      currentCents: member.currentCents,
      ordinaryCents: proposal.ordinaryCents,
      targetCents: proposal.targetCents,
      increaseCents: Math.max(0, proposal.targetCents - member.currentCents),
      action: proposal.action,
      reason: proposal.reason,
      roomBeforeCents,
      roomAfterCents: room,
      approvalRequired: proposal.approvalRequired,
    };
  });

  const plan: Plan = {
    decisions,
    missing,
    complete,
    currentCents,
    proposedCents: decisions.reduce((total, decision) => safeSum(total, decision.targetCents), 0),
    roomCents: room,
    shortfallCents,
  };
  debug('allocatePool result: %s', inspect(plan, { depth: null }));
  return plan;
}
```

## Tests

<!-- prettier-ignore -->
```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { allocatePool, checkNotice } from './agents/solutions-campaign-optimization-policy.js';
import type { Day, Decision, Member, Notice, Plan, Pool } from './agents/solutions-campaign-optimization-policy.js';

// Five qualified orders a day: 4000 is exactly the €8 maximum, 6000 is exactly €12.
// Costs run oldest first and end on the closed-through day, 15 October.
function history(...costs: number[]): Day[] {
  const dates = ['2026-10-13', '2026-10-14', '2026-10-15'].slice(-costs.length);
  return dates.map((date, i) => ({
    date, costCents: costs[i] ?? 0, qualifiedOrders: 5, complete: true, revision: 'r1',
  }));
}

function days(costCents: number): Day[] {
  return history(costCents, costCents, costCents);
}

function member(id: string, currentCents: number, priority: number, history: Day[] = days(4000)): Member {
  return {
    id, budgetId: `budget-${id}`, name: id, currentCents, priority, days: history,
    eligible: true, dedicated: true, frozen: false, cooling: false, inventory: 'on_sale',
  };
}

function pool(campaigns: Member[], settingsLimitCents: number): Pool {
  return {
    allocationId: 'allocation-1', accountId: 'account-1', currency: 'EUR', timeZone: 'Europe/Tallinn',
    asOf: '2026-10-16T09:00:00Z', closedThrough: '2026-10-15', minimumClosedDay: '2026-10-15',
    snapshotId: 'snapshot-1', planId: 'plan-1', settingsLimitCents, openHoldsCents: 0,
    maximumCpaCents: 800, lowerCpaCents: 1200, minimumTargetCents: 1000, maximumTargetCents: 100000,
    minimumOrders: 5,
    expectedCampaignIds: campaigns.map((c) => c.id), campaigns,
  };
}

// River (€120) is first in priority, North (€80) second; together they share the limit.
const river = member('river', 12000, 1);
const north = member('north', 8000, 2);

function decision(plan: Plan, id: string): Decision {
  const found = plan.decisions.find((d) => d.id === id);
  assert.ok(found, `no decision for ${id}: ${JSON.stringify(plan)}`);
  return found;
}

function assertRiverSelectedNorthDeferred(plan: Plan): void {
  const raw = JSON.stringify(plan);
  assert.deepEqual(plan.decisions.map((d) => d.id), ['river', 'north'], `priority order: ${raw}`);
  const first = decision(plan, 'river');
  assert.equal(first.action, 'raise', `River is raised: ${raw}`);
  assert.equal(first.reason, 'selected', `River reason: ${raw}`);
  assert.equal(first.targetCents, 13200, `River target: ${raw}`);
  assert.equal(first.approvalRequired, false, `without a manual review the ordinary change needs no approval: ${raw}`);
  assert.equal(first.increaseCents, 1200, `River needs €12: ${raw}`);
  assert.equal(first.roomBeforeCents, 1200, `room before River: ${raw}`);
  assert.equal(first.roomAfterCents, 0, `exact fit leaves no room: ${raw}`);
  const second = decision(plan, 'north');
  assert.equal(second.action, 'defer', `North is deferred: ${raw}`);
  assert.equal(second.reason, 'capacity', `North deferral is explained: ${raw}`);
  assert.equal(second.ordinaryCents, 8800, `North needs €8: ${raw}`);
  assert.equal(second.targetCents === 8000 || second.targetCents === 8800, true, `North selected setting: ${raw}`);
  assert.equal(plan.complete, true, `pool is complete: ${raw}`);
  assert.deepEqual(plan.missing, [], `nothing is missing: ${raw}`);
  assert.equal(plan.currentCents, 20000, `current settings: ${raw}`);
  assert.equal(plan.proposedCents, 21200, `proposed settings: ${raw}`);
  assert.equal(plan.shortfallCents, 0, `no shortfall: ${raw}`);
}

describe('Campaign policy: allocating increases', () => {
  it('at €120.01 the 10 percent targets are €132.01 and €108.01', async () => {
    const plan = await allocatePool(pool(
      [member('up', 12001, 1, days(4000)), member('down', 12001, 2, history(6000, 6000))],
      100000,
    ));
    const raw = JSON.stringify(plan);
    const up = decision(plan, 'up');
    assert.equal(up.action, 'raise', `at or below the maximum CPA raises: ${raw}`);
    assert.equal(up.ordinaryCents, 13201, `raise rounds toward the original: ${raw}`);
    assert.equal(up.targetCents, 13201, `raise target: ${raw}`);
    assert.equal(up.increaseCents, 1200, `raise increment: ${raw}`);
    const down = decision(plan, 'down');
    assert.equal(down.action, 'lower', `only two days are needed: both at €12 per order lower: ${raw}`);
    assert.equal(down.ordinaryCents, 10801, `lower rounds toward the original: ${raw}`);
    assert.equal(down.targetCents, 10801, `lower target: ${raw}`);
  });

  it('accepts an exact fit for River first and defers North for capacity', async () => {
    assertRiverSelectedNorthDeferred(await allocatePool(pool([river, north], 21200)));
  });

  it('keeps the priority order with the opposite row order', async () => {
    assertRiverSelectedNorthDeferred(await allocatePool(pool([north, river], 21200)));
  });

  it('with one cent less room defers River whole and considers North next', async () => {
    const plan = await allocatePool(pool([river, north], 21199));
    const raw = JSON.stringify(plan);
    const first = decision(plan, 'river');
    assert.equal(first.action, 'defer', `River does not fit: ${raw}`);
    assert.equal(first.reason, 'capacity', `River deferral is explained: ${raw}`);
    assert.equal(first.roomBeforeCents, 1199, `room before River: ${raw}`);
    assert.equal(first.roomAfterCents, 1199, `no partial increase: ${raw}`);
    const second = decision(plan, 'north');
    assert.equal(second.action, 'raise', `North is considered next: ${raw}`);
    assert.equal(second.reason, 'selected', `North reason: ${raw}`);
    assert.equal(second.increaseCents, 800, `North increment: ${raw}`);
    assert.equal(second.roomAfterCents, 399, `room after North: ${raw}`);
    assert.equal(plan.proposedCents, 20800, `proposed settings: ${raw}`);
  });

  it('grants no increases when an expected campaign is missing', async () => {
    const plan = await allocatePool({
      ...pool([river, north], 100000),
      expectedCampaignIds: ['river', 'north', 'harbor'],
    });
    const raw = JSON.stringify(plan);
    assert.equal(plan.complete, false, `pool is incomplete: ${raw}`);
    assert.deepEqual(plan.missing, ['harbor'], `missing IDs are reported: ${raw}`);
    for (const id of ['river', 'north']) {
      const d = decision(plan, id);
      assert.notEqual(d.action, 'raise', `no increase for ${id}: ${raw}`);
      assert.equal(d.reason, 'incomplete_pool', `${id} is explained: ${raw}`);
    }
    assert.equal(plan.proposedCents, plan.currentCents, `nothing is added: ${raw}`);
  });

  it('a late correction above the maximum CPA keeps River for performance', async () => {
    const corrected = days(4000).map((d) => (
      d.date === '2026-10-15' ? { ...d, costCents: 4001, revision: 'r2' } : d
    ));
    const plan = await allocatePool(pool([member('river', 12000, 1, corrected), north], 21200));
    const raw = JSON.stringify(plan);
    const first = decision(plan, 'river');
    assert.equal(first.action, 'keep', `one day above the maximum, without rounding CPA: ${raw}`);
    assert.equal(first.reason, 'performance', `River reason: ${raw}`);
    assert.equal(first.targetCents, 12000, `keep leaves the amount unchanged: ${raw}`);
    const second = decision(plan, 'north');
    assert.equal(second.action, 'raise', `North takes the room: ${raw}`);
    assert.equal(second.increaseCents, 800, `North increment: ${raw}`);
    assert.equal(plan.proposedCents, 20800, `proposed settings: ${raw}`);
  });

  it('under a decrease threshold of €15 two days at €12 per order keep the amount', async () => {
    const plan = await allocatePool({
      ...pool([member('river', 12000, 1, history(6000, 6000))], 100000),
      lowerCpaCents: 1500,
    });
    const raw = JSON.stringify(plan);
    const only = decision(plan, 'river');
    assert.equal(only.action, 'keep', `below the decrease threshold keeps: ${raw}`);
    assert.equal(only.targetCents, 12000, `keep leaves the amount unchanged: ${raw}`);
    assert.equal(only.increaseCents, 0, `no increment: ${raw}`);
    assert.equal(plan.proposedCents, 12000, `proposed settings: ${raw}`);
  });

  it('under a plan that asks for a manual review the ordinary €132 needs approval', async () => {
    const plan = await allocatePool({ ...pool([river], 100000), manualReview: true });
    const raw = JSON.stringify(plan);
    const only = decision(plan, 'river');
    assert.equal(only.ordinaryCents, 13200, `ordinary amount: ${raw}`);
    assert.equal(only.approvalRequired, true, `an ordinary change needs approval: ${raw}`);
  });

  it('increases require three days: at €9, €6 and €7 never raises, at €6, €6 and €7 the full change fits', async () => {
    const plan = await allocatePool(pool(
      [
        member('spiked', 12000, 1, history(4500, 3000, 3500)),
        member('short', 12000, 2, history(4000, 4000)),
        member('steady', 12000, 3, history(3000, 3000, 3500)),
      ],
      37200,
    ));
    const raw = JSON.stringify(plan);
    for (const id of ['spiked', 'short']) {
      const d = decision(plan, id);
      assert.notEqual(d.action, 'raise', `no raise for ${id}: ${raw}`);
      assert.equal(d.targetCents, 12000, `${id} amount is unchanged: ${raw}`);
      assert.equal(d.increaseCents, 0, `no increment for ${id}: ${raw}`);
    }
    const steady = decision(plan, 'steady');
    assert.equal(steady.action, 'raise', `all three days meet the target: ${raw}`);
    assert.equal(steady.targetCents, 13200, `full 10 percent: ${raw}`);
    assert.equal(steady.increaseCents, 1200, `the full change fits: ${raw}`);
    assert.equal(steady.roomAfterCents, 0, `room after the full change: ${raw}`);
    assert.equal(plan.proposedCents, 37200, `proposed settings: ${raw}`);
  });

  it('holds a campaign at €0 and reviews the others', async () => {
    const plan = await allocatePool(pool([member('zero', 0, 1), river, north], 21200));
    const raw = JSON.stringify(plan);
    const zero = decision(plan, 'zero');
    assert.equal(zero.action, 'hold', `a zero amount is held: ${raw}`);
    assert.equal(zero.reason, 'zero_budget', `zero reason: ${raw}`);
    assert.equal(zero.targetCents, 0, `hold leaves the amount unchanged: ${raw}`);
    assert.equal(zero.increaseCents, 0, `no increment: ${raw}`);
    assert.equal(decision(plan, 'river').action, 'raise', `River is reviewed and raised: ${raw}`);
    assert.equal(decision(plan, 'north').action, 'defer', `North is reviewed and deferred: ${raw}`);
    assert.equal(plan.proposedCents, 21200, `proposed settings: ${raw}`);
  });
});

const stop = 'Stop the MAT-17 listing for 17 October 2026 at 14:00.';
const keep = 'Keep the EVE-17 listing for 17 October 2026 at 19:30.';

function notice(text: string, candidate = 'MAT-17'): Notice {
  return {
    text, candidate, intent: 'stop_listing', quote: 'MAT-17', eventId: 'MAT-17',
    day: '17 October 2026', time: '14:00',
    listings: [
      { eventId: 'MAT-17', day: '17 October 2026', time: '14:00' },
      { eventId: 'EVE-17', day: '17 October 2026', time: '19:30' },
    ],
    authorized: true, closed: true,
    eligible: true, inventory: 'unavailable',
  };
}

describe('Campaign policy: box-office notice', () => {
  it('pauses when the whole instruction asks to stop that performance', async () => {
    const result = await checkNotice(notice(stop));
    assert.equal(result.pause, true, JSON.stringify(result));
  });

  it('does not pause on a negated instruction', async () => {
    const result = await checkNotice(notice(`Do not ${stop.replace('Stop', 'stop')}`));
    assert.equal(result.pause, false, JSON.stringify(result));
  });

  it('with two closed shows pauses the stopped one when the other is to be kept', async () => {
    const result = await checkNotice(notice(`${stop} ${keep}`));
    assert.equal(result.pause, true, JSON.stringify(result));
  });

  it('does not pause when the Keep sentence names a performance the venue does not list', async () => {
    const result = await checkNotice(notice(`${stop} Keep the LATE-17 listing for 17 October 2026 at 22:00.`));
    assert.equal(result.pause, false, JSON.stringify(result));
  });

  it('with two closed shows a wrong candidate is target_mismatch', async () => {
    const result = await checkNotice(notice(`${stop} ${keep}`, 'EVE-17'));
    assert.equal(result.pause, false, JSON.stringify(result));
    assert.equal(result.reason, 'target_mismatch', JSON.stringify(result));
  });
});
```
