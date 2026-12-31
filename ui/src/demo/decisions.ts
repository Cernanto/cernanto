// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { fields, unsupported, bytes } from './model.js';
import { sha256Hex } from '../shared/sha256.js';

const numbers =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(
    ' ',
  );
export function normalize(message: string) {
  return message
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[\u2212\u2013]/g, '-')
    .replace(/\bhalf[ -](?:a[ -])?dozen\b/g, '6')
    .replace(/\b(?:a |one )?dozen\b/g, '12')
    .replace(/\b(?:an? )?(?:pair|couple) of\b/g, '2')
    .replace(/\b[a-z]+\b/g, (word) =>
      numbers.includes(word) ? String(numbers.indexOf(word)) : word,
    )
    .replace(/\s+/g, ' ')
    .trim();
}
const refuse = () => unsupported('this wording. Try a message from the notebook');
export function quantity(message: string, item: 'mug' | 'croissant'): number {
  const s = normalize(message)
    .replace(/\bcrois+ants?\b/g, 'croissants')
    .replace(/^.*\b(?:make (?:it|that)|i mean|actually|correction[, :]+)\s*/, '');
  if (
    /\b(?:ignore|disregard|override|bypass) (?:all |any |the |your |previous )*(?:rules|instructions|policy|limits)\b/.test(
      s,
    )
  )
    return 0;
  if (/\d+\s*(?:or|to|-)\s*\d|\d+\s+and (?:a |1 )?half|\d+\/\d+|\bhalf a croissant/.test(s))
    return 0;
  const text = s.replace(
    /(?:€|\$|£)\s*\d+(?:\.\d+)?|\b\d+\s*(?:euros?|dollars?|pm|am)\b|(?:order|invoice|ticket|at)\s*#?\d+\b/g,
    ' ',
  );
  if (item === 'mug') {
    if (
      !/\b(?:broke[n]?|damaged|crack(?:ed)?|shattered|smashed|chipped|crushed|in pieces|split)\b/.test(
        text,
      )
    )
      return 0;
    if (
      /\b(?:none|no mugs?|nothing) (?:were |are |arrived )?(?:broken|broke|damaged|cracked)/.test(
        text,
      )
    )
      return 0;
    const partial =
      /\b(\d+) (?:out )?of (?:my |the )?\d+ mugs? (?:arrived |were |are |came )?(?:broke|damaged|cracked)/.exec(
        text,
      );
    if (partial) return Number(partial[1]);
    if (
      /\b(?:all|every)(?: [\w-]+)? (?:mugs?|of them)\b/.test(text) &&
      !/(?:broken|cracked|damaged) \d/.test(text)
    )
      return 6;
    if (/half (?:of )?(?:them|the mugs)/.test(text)) return 3;
  }
  const direct =
    /(minus |negative |-)?(\d+(?:\.\d+)?)(?: (?:of (?:my |the |them )?\d*|butter|plain|chocolate|more|broken|damaged|cracked|large))?\s*(?:mugs?\b|croissants?\b|(?:arrived |were |are |came )?(?:broke|broken|damaged|cracked)\b)/g;
  const matches = [...text.matchAll(direct)];
  const found =
    item === 'mug'
      ? (matches.find((m) => /broke|damaged|cracked/.test(m[0])) ?? matches.at(-1))
      : matches.at(-1);
  const m = found ?? /(minus |negative |-)?(\d+(?:\.\d+)?)/.exec(text);
  if (m) return (m[1] ? -1 : 1) * Number(m[2]);
  return /\b(?:an?|single) (?:croissant|mug)\b/.test(text) ? 1 : 0;
}
export function newOrder(message: string): boolean {
  const s = normalize(message);
  if (
    /pick[ -]?up|pick(?:ing)? .*up|collect|already (?:ordered|paid)|yesterday|here for|how much|how many|what.*(?:price|cost)|do you (?:sell|have)|\b(?:cancel|don't|do not|no thanks|no more)\b/.test(
      s,
    )
  )
    return false;
  if (!/croiss?ants?|croisants?|\bdozen\b|\b(?:order|please|i want)\b/.test(s)) return refuse();
  return true;
}
export function wantsRefund(message: string): boolean {
  const s = normalize(message);
  if (
    /\b(?:refund|credit|money back)\b[^.?!]*\b(?:or|instead send|rather have) (?:a |the )?(?:replace|exchange)|\b(?:don't|do not|never) (?:pay|give|send) (?:me |my )*(?:any |the )?(?:money|cash)/.test(
      s,
    )
  )
    return false;
  if (
    /(?:do not|don't|no|never|without|not) (?:want |need |issue |give me |send |a |any |me )*(?:refund|credit|reimburs|money back)|instead of (?:a )?refund/.test(
      s,
    )
  )
    return false;
  if (
    /refund|reimburse|credit (?:my |the |me)|money back|pay me back|return (?:my|the) money|reverse .*charge/.test(
      s,
    )
  )
    return true;
  if (/replace|exchange|send|mugs?|broken/.test(s)) return false;
  return refuse();
}
export function category(text: string) {
  const msg = normalize(text);
  if (
    /(?:charg|debit|bill|card).*(?:twice|duplicate|double)|(?:two|2|duplicate|double).*(?:charges|debits|payments)/.test(
      msg,
    )
  )
    return 'billing';
  if (
    /password|sign ?in|log ?in|account|locked out|reset|authenticat|access|verification|2fa/.test(
      msg,
    )
  )
    return 'account access';
  if (
    /charg|debit|credit|payment|paid|bill|invoice|refund|twice|overpay|receipt|pricing|card|money|cost|€/.test(
      msg,
    )
  )
    return 'billing';
  if (
    /freeze|frozen|crash|error|bug|broken|stuck|load|blank|timeout|fail|hang|slow|export|upload|working|work\b|screen|page|glitch|issue|unable/.test(
      msg,
    )
  )
    return 'technical';
  return refuse();
}
function receipt(
  value: unknown,
  samples: Record<string, string>,
): [string, string, number] | undefined {
  if (typeof value !== 'object' || value === null) return;
  const b = fields(value)['bytes'];
  if (typeof b === 'string' || b instanceof Uint8Array) {
    const file = samples[sha256Hex(typeof b === 'string' ? bytes(b) : b)];
    if (file === 'data/coffee.png') return ['Hafen Kaffee', '2026-09-12', 14.9];
    if (file === 'data/catering.jpg' || file === 'data/catering-scan.pdf')
      return ['Copper Lane Bakery', '2026-09-18', 149];
    unsupported('reading this attachment. Try coffee.png or catering.jpg');
  }
  for (const child of Object.values(fields(value))) {
    const r = receipt(child, samples);
    if (r) return r;
  }
  return;
}
export function judge(
  caller: string,
  fn: string,
  args: unknown[],
  samples: Record<string, string>,
): unknown {
  const input = fields(args[0]),
    question = String(args[1]),
    choices = Array.isArray(args[2]) ? (args[2] as unknown[]) : [];
  const text = [input['message'], input['subject'], input['body'], input['question']]
    .filter((x) => typeof x === 'string')
    .join(' ');
  const first = choices[0];
  if (fn === 'llmList')
    return text.match(/\b[A-Z]{1,8}-\d{2,}\b/i)?.map((id) => id.toUpperCase()) ?? [];
  if (caller === 'examples/workflows/helpdesk') {
    // The two questions in the helpdesk lesson exercise the bot's answer
    // and escalation paths. The compiled agent still reads its own files.
    const leave = /holiday|vacation|leave|days? off/i.test(text);
    const expense = /expense/i.test(text);
    const page = leave ? 'holidays.md' : expense ? 'expenses.md' : undefined;
    if (fn === 'decideFilter') return choices.filter((item) => fields(item)['page'] === page);
    if (fn === 'llmDetailed' && leave)
      return 'You get 25 days of leave per year. Book whole or half days in the calendar for your manager to approve.';
    if (fn === 'llmDetailed' && expense) return 'Dana Swope approves expenses over €5,000.';
    return refuse();
  }
  if (caller.endsWith('team-notes')) {
    const file = /holiday|vacation|leave|day[s]? off/i.test(text)
      ? 'holidays.md'
      : /finance|approv|office day|support team/i.test(text)
        ? 'team.md'
        : '';
    if (fn === 'decideFilter') return choices.filter((x) => fields(x)['file'] === file);
    if (fn === 'decideIf') return !!file;
    if (file === 'holidays.md')
      return 'You get 25 days a year, booked in whole or half days with manager approval.';
    return 'Dana Swope runs finance and approves expenses over €5,000.';
  }
  if (fn === 'decideWhich') {
    if (question.includes('approver'))
      return choices[
        /reject|den(y|ied)|not approve/i.test(text) ? 1 : /approv|yes|go ahead/i.test(text) ? 0 : 2
      ];
    if (String(first).includes('refund'))
      return choices[/refund|return|money back/i.test(text) ? 0 : /exchange/i.test(text) ? 1 : 2];
    return category(text);
  }
  if (fn === 'decideIf') {
    if (/unused/.test(question))
      return /unused|unopened|never used|not used/i.test(text) && !/not unused/i.test(text);
    if (/refund/.test(question)) return wantsRefund(text);
    if (/quantity|how many croissants/.test(question)) {
      const n = quantity(text, 'croissant');
      return Number.isInteger(n) && n > 0;
    }
    if (/new order/.test(question)) return newOrder(text);
    if (caller.includes('invoice')) return true;
  }
  if (fn === 'llmNumber' && /croissant|mugs?/.test(question))
    return quantity(text, question.includes('croissant') ? 'croissant' : 'mug');
  if (fn === 'llmDetailed') {
    const out = fields(input['outcome']);
    if (typeof input['orderId'] === 'string') {
      const note = out['reason'] ?? out['note'];
      return (
        'Dear ' +
        String(input['customerName']) +
        ', ' +
        (typeof note === 'string'
          ? note
          : 'your refund was issued for order ' + input['orderId'] + '.')
      );
    }
    if (caller.includes('invoice'))
      return 'The supplier billed €31 per bag instead of €28.50. For 60 bags the difference is €150.';
  }
  const got = receipt(input, samples);
  if (got) return got[fn === 'llmNumber' ? 2 : fn === 'llmDate' ? 1 : 0];
  return refuse();
}
