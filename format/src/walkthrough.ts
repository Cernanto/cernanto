// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// THE READING OF A WALKTHROUGH: a markdown document of text and code
// blocks, whose commands are run as they are written. The examples lab
// runs a README by it and the web UI shows a notebook by it, so the
// program that proves a walkthrough and the page that runs one read the
// same file one way.
//
// TWO KINDS OF BLOCK HOLD COMMANDS, AND NO OTHER: a block opened by
// three back quotes with no tag, where a line that opens with `$ ` is a
// command and the lines after it are what it should show; and one
// opened by three back quotes tagged `sh` or `bash`, where every line
// that is not blank and no comment is a command. A block of any other
// tag, one opened by tildes and one opened by more than three back
// quotes are text, whatever their lines open with: that is how a
// document shows a block inside a block. A block stands alone: what
// lies between its opening and the run of the same character that
// closes it is its own, a fence written inside it among it.
//
// The marks are comments a reader of the rendered page does not see,
// each for the fenced block under it: `<!-- lab manual: reason -->` (the
// reader's own to run), `<!-- lab exercise -->` and `<!-- lab edit
// <file>` (a change of a source, then a deploy), `<!-- lab output -->`
// (the next block is what the command before it should show),
// `<!-- lab workspace <name> -->` and `<!-- lab file <path> -->` (a new
// project and its files). Every block under the heading `## The real
// form` needs the reader's own account.

/** One step of a block: a command, the place where a waiting command's
 * answer is due, or a line the command before it should show. */
export type WalkthroughStep =
  | {
      kind: 'command';
      command: string;
      /** Written after a `$ `, in a block with no tag. */
      prompted: boolean;
      /** It waits while the commands after it run. */
      background: boolean;
      startLine: number;
      endLine: number;
    }
  | { kind: 'await'; note: string; startLine: number; endLine: number }
  | { kind: 'shown'; text: string; startLine: number; endLine: number };

/** A change of a source that an exercise makes before its deploy. */
export interface WalkthroughEdit {
  file: string;
  from: string;
  to: string;
  line: number;
}

/** One block that holds commands, or a file of a new project. */
export interface WalkthroughBlock {
  /** The line of its opening fence, counted from 1. */
  line: number;
  /** The line of its closing fence. */
  endLine: number;
  steps: WalkthroughStep[];
  /** Tagged `sh` or `bash`: every line is a command. */
  plain: boolean;
  exercise: boolean;
  edit: WalkthroughEdit | null;
  /** The reason this fenced block is the reader's own to run, where it is. */
  manual: string | null;
  file: { path: string; text: string } | null;
  output: boolean;
  workspace: string | null;
  /** Under the heading `## The real form`. */
  real: boolean;
  raw: string[];
}

/** A walkthrough as it was read. */
export interface Walkthrough {
  /** The blocks that hold commands, and the files of new projects, in order. */
  blocks: WalkthroughBlock[];
  /** Every block the reading took, by its two fences' lines: the blocks
   * above, expected outputs and explicit Markdown cell boundaries. */
  taken: { line: number; endLine: number }[];
  /** The lines that are marks, which a rendered page does not draw. */
  marks: number[];
}

/** The fence a line opens, when it opens one. */
function fenceOf(line: string): { char: string; length: number; info: string } | undefined {
  const opened = /^(`{3,}|~{3,})(.*)$/.exec(line);
  if (opened === null) return undefined;
  const run = opened[1] ?? '';
  const info = (opened[2] ?? '').trim();
  // A run of back quotes with a back quote after it is no fence, by markdown's own rule.
  if (run.startsWith('`') && info.includes('`')) return undefined;
  return { char: run.charAt(0), length: run.length, info };
}

/** Whether a line closes the fence that is open. */
function closes(line: string, fence: { char: string; length: number }): boolean {
  const run = /^(`{3,}|~{3,})\s*$/.exec(line);
  if (run === null) return false;
  const closing = run[1] ?? '';
  return closing.charAt(0) === fence.char && closing.length >= fence.length;
}

/**
 * Reads a walkthrough: its blocks of commands with what each should
 * show, the blocks it took, and its marks.
 *
 * @param text - The document.
 * @returns What was read.
 * @example readWalkthrough('```\n$ cernanto call examples/basics/counter next\n1\n```\n').blocks.length; // => 1
 */
export function readWalkthrough(text: string): Walkthrough {
  const blocks: WalkthroughBlock[] = [];
  const taken: { line: number; endLine: number }[] = [];
  const marks: number[] = [];
  let block: WalkthroughBlock | null = null;
  let fence: { char: string; length: number } | null = null;
  /** A block that is text: its lines are passed over until it closes. */
  let inert: { char: string; length: number } | null = null;
  let exercise = false;
  let edit: WalkthroughEdit | null = null;
  let manual: string | null = null;
  let file: string | null = null;
  let output = false;
  let workspace: string | null = null;
  let real = false;
  const lines = text.split('\n');
  const invalid = (line: number, why: string): SyntaxError =>
    new SyntaxError(`Line ${String(line)}: ${why}.`);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    if (inert !== null) {
      if (closes(line, inert)) inert = null;
      continue;
    }
    if (block !== null && fence !== null && closes(line, fence)) {
      block.endLine = i + 1;
      if (block.output) {
        const previous = blocks.at(-1);
        if (previous === undefined || !previous.steps.some((s) => s.kind === 'command')) {
          throw invalid(block.line, 'a lab output block needs a preceding command');
        }
        const first = block.line;
        previous.steps.push(
          ...block.raw.map((shown, index): WalkthroughStep => ({
            kind: 'shown',
            text: shown,
            startLine: first + index + 1,
            endLine: first + index + 1,
          })),
        );
        taken.push({ line: block.line, endLine: block.endLine });
      } else if (block.file !== null) {
        block.file.text = `${block.raw.join('\n')}\n`;
        blocks.push(block);
        taken.push({ line: block.line, endLine: block.endLine });
      } else if (block.steps.some((s) => s.kind === 'command')) {
        blocks.push(block);
        taken.push({ line: block.line, endLine: block.endLine });
      }
      block = null;
      fence = null;
      continue;
    }
    if (block === null) {
      const opened = fenceOf(line);
      if (opened !== undefined) {
        const tag = /^[^\s{]*/.exec(opened.info)?.[0] ?? '';
        const plain = tag === 'sh' || tag === 'bash';
        // A block of commands is opened by three back quotes, bare or
        // tagged as a shell's. A block the marks give to a command's
        // output or to a file is taken whatever it is tagged.
        const holds =
          opened.char === '`' &&
          opened.length === 3 &&
          (tag === '' || plain || output || file !== null);
        if (holds) {
          fence = { char: opened.char, length: opened.length };
          block = {
            line: i + 1,
            endLine: i + 1,
            steps: [],
            plain,
            exercise: exercise || workspace !== null,
            edit,
            manual,
            file: file === null ? null : { path: file, text: '' },
            output,
            workspace,
            real,
            raw: [],
          };
        } else {
          inert = { char: opened.char, length: opened.length };
        }
        exercise = false;
        edit = null;
        manual = null;
        file = null;
        output = false;
        continue;
      }
      // A boundary splits adjacent Markdown cells without changing their
      // rendered prose. A marker inside a fence remains literal.
      if (line.trim() === '<!-- notebook: cell -->') {
        taken.push({ line: i + 1, endLine: i + 1 });
        continue;
      }
      if (/^## /.test(line)) real = /^## The real form\s*$/.test(line);
      if (/^<!-- lab exercise -->\s*$/.test(line)) {
        exercise = true;
        marks.push(i + 1);
      }
      if (/^<!-- lab output -->\s*$/.test(line)) {
        output = true;
        marks.push(i + 1);
      }
      const manualMarker = /^<!-- lab manual: (.+) -->\s*$/.exec(line);
      if (manualMarker !== null) {
        manual = manualMarker[1] ?? null;
        marks.push(i + 1);
      }
      const workspaceMarker = /^<!-- lab workspace ([a-z][a-z0-9-]*) -->\s*$/.exec(line);
      if (workspaceMarker !== null) {
        workspace = workspaceMarker[1] ?? null;
        marks.push(i + 1);
      }
      const fileMarker = /^<!-- lab file (\S+) -->\s*$/.exec(line);
      if (fileMarker !== null) {
        const path = fileMarker[1] ?? '';
        if (
          workspace === null ||
          path.includes('\\') ||
          path.split('/').some((part) => part === '' || part === '.' || part === '..')
        ) {
          throw invalid(i + 1, 'a lab file needs a named workspace and a relative path within it');
        }
        file = path;
        marks.push(i + 1);
      }
      const marker = /^<!-- lab edit (\S+)\s*$/.exec(line);
      if (marker !== null) {
        const editStart = i + 1;
        const from: string[] = [];
        const to: string[] = [];
        let target = from;
        marks.push(i + 1);
        for (i += 1; i < lines.length && !/^-->\s*$/.test(lines[i] ?? ''); i += 1) {
          marks.push(i + 1);
          if (/^=>\s*$/.test(lines[i] ?? '')) target = to;
          else target.push(lines[i] ?? '');
        }
        if (i === lines.length) throw invalid(editStart, 'an unclosed lab edit');
        marks.push(i + 1);
        exercise = true;
        edit = { file: marker[1] ?? '', from: from.join('\n'), to: to.join('\n'), line: i + 1 };
      }
      continue;
    }
    if (block.output || block.file !== null) {
      block.raw.push(line);
      continue;
    }
    if (!block.plain && /^\$\s*#/.test(line)) {
      block.steps.push({
        kind: 'await',
        note: line.replace(/^\$\s*#\s*/, '').trim(),
        startLine: i + 1,
        endLine: i + 1,
      });
      continue;
    }
    if (block.plain || /^\$ /.test(line)) {
      if (line.trim() === '' || /^\s*#/.test(line)) continue;
      const startLine = i + 1;
      let command = block.plain ? line.trim() : line.slice(2).trim();
      while (command.endsWith('\\')) {
        const next = lines[i + 1];
        if (next === undefined || (fence !== null && closes(next, fence))) {
          throw invalid(startLine, 'a shell continuation needs another command line');
        }
        i += 1;
        command = `${command.slice(0, -1).trimEnd()} ${next.trim()}`;
      }
      const background = command.endsWith('&') || /^\s*#\s*parks/.test(lines[i + 1] ?? '');
      block.steps.push({
        kind: 'command',
        command: command.endsWith('&') ? command.slice(0, -1).trimEnd() : command,
        prompted: !block.plain,
        background,
        startLine,
        endLine: i + 1,
      });
      continue;
    }
    if (/^\s*#/.test(line)) continue;
    block.steps.push({ kind: 'shown', text: line, startLine: i + 1, endLine: i + 1 });
  }
  if (block !== null) throw invalid(block.line, 'an unclosed code block');
  // Where two or more commands stand before the place a waiting
  // command's answer is due and none is marked as waiting, the first is
  // the one that waits.
  for (const b of blocks) {
    let start = 0;
    b.steps.forEach((s, at) => {
      if (s.kind !== 'await') return;
      const stretch = b.steps.slice(start, at).filter((x) => x.kind === 'command');
      const [first] = stretch;
      if (stretch.length > 1 && first !== undefined && !stretch.some((x) => x.background)) {
        first.background = true;
      }
      start = at + 1;
    });
  }
  return { blocks, taken, marks };
}

/**
 * The blocks of a walkthrough that hold commands, with what each
 * command should show: what the examples lab runs.
 *
 * @param text - The document.
 * @returns Its blocks, in order.
 * @example scenariosOf('```sh\ncernanto ls\n```\n').length; // => 1
 */
export function scenariosOf(text: string): WalkthroughBlock[] {
  return readWalkthrough(text).blocks;
}

// THE STORY CHECK. A walkthrough's first shown line after a command is
// what the command should answer. Judgments vary and ids drift, so the
// check reads the story words alone: the fields `outcome`, `decision`,
// `category`, `verdict` and `answered` of a JSON object, and a bare
// one-word string or boolean answer (`"approved"`, `true`); numbers,
// sentences, lists and elided lists (`[... `) are not compared.

const STORY_FIELDS = ['outcome', 'decision', 'category', 'verdict', 'answered'] as const;

/**
 * The first line of a text that is not empty, as JSON.
 *
 * @param text - What a command answered or what a walkthrough shows.
 * @returns The value, or undefined when the line is no JSON.
 * @example firstJson('{"outcome":"refund"}\n'); // => { outcome: 'refund' }
 */
export function firstJson(text: string): unknown {
  const line = text
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l !== '');
  if (line === undefined || line.startsWith('[...')) return undefined;
  try {
    return JSON.parse(line) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * A walkthrough's shown answer in the conversation's form (what a
 * terminal prints: `Outcome: escalated` lines, a `→ reply` line before
 * them, a bare word alone) as the value it stands for: an object of its
 * top-level fields with camelCase keys, a bare word, a boolean.
 *
 * @param text - The shown lines.
 * @returns The value, or undefined when the text is neither that nor JSON.
 * @example shownValue('Outcome: escalated'); // => { outcome: 'escalated' }
 */
export function shownValue(text: string): unknown {
  const json = firstJson(text);
  if (json !== undefined) return json;
  const lines = text.split('\n').filter((l) => l.trim() !== '' && !/^\s*→ reply/.test(l));
  if (lines.length === 0) return undefined;
  const indent = Math.min(...lines.map((l) => l.length - l.trimStart().length));
  const top = lines.filter((l) => l.length - l.trimStart().length === indent).map((l) => l.trim());
  const field = /^([A-Z][A-Za-z ]*):(?:\s(.*))?$/;
  const [only] = top;
  if (top.length === 1 && only !== undefined && !field.test(only)) {
    if (only === 'true' || only === 'false') return only === 'true';
    return only.length <= 30 && /^[a-z][a-z .-]*$/.test(only) ? only : undefined;
  }
  const value: Record<string, unknown> = {};
  for (const entry of top) {
    const m = field.exec(entry);
    if (m === null) continue;
    const key = (m[1] ?? '')
      .split(' ')
      .map((w, i) => (i === 0 ? w.toLowerCase() : w.charAt(0) + w.slice(1).toLowerCase()))
      .join('');
    const raw = m[2]?.trim();
    value[key] =
      raw === undefined || raw === '|'
        ? undefined
        : raw === 'true'
          ? true
          : raw === 'false'
            ? false
            : raw;
  }
  return Object.keys(value).length === 0 ? undefined : value;
}

/**
 * The shown text right after the step at `index`: the shown lines up to
 * the next command or the next place an answer is due, joined.
 *
 * @param steps - A block's steps.
 * @param index - The step.
 * @returns The text, or undefined when there is none.
 * @example shownAfter([{ kind: 'shown', text: '1', startLine: 2, endLine: 2 }], -1); // => '1'
 */
export function shownAfter(steps: readonly WalkthroughStep[], index: number): string | undefined {
  const lines: string[] = [];
  for (let i = index + 1; i < steps.length; i += 1) {
    const step = steps[i];
    if (step === undefined || step.kind !== 'shown') break;
    lines.push(step.text);
  }
  return lines.length === 0 ? undefined : lines.join('\n');
}

/**
 * The shown text right before the step at `index`: the shown lines back
 * to the previous command or place an answer is due, joined (a waiting
 * command's answer that a walkthrough shows at the top of a later
 * stretch).
 *
 * @param steps - A block's steps.
 * @param index - The step.
 * @returns The text, or undefined when there is none.
 * @example shownBefore([{ kind: 'shown', text: '1', startLine: 2, endLine: 2 }], 1); // => '1'
 */
export function shownBefore(steps: readonly WalkthroughStep[], index: number): string | undefined {
  const lines: string[] = [];
  for (let i = index - 1; i >= 0; i -= 1) {
    const step = steps[i];
    if (step === undefined || step.kind !== 'shown') break;
    lines.unshift(step.text);
  }
  return lines.length === 0 ? undefined : lines.join('\n');
}

/**
 * How an answer's story differs from the one a walkthrough shows, in
 * words.
 *
 * @param result - What the command answered, as text.
 * @param shown - What the walkthrough shows for it.
 * @returns The difference, or undefined when there is none or the two
 *   are not comparable.
 * @example storyMismatch('{"outcome":"denied"}', '{"outcome":"refund"}'); // => 'outcome "denied", the README shows "refund"'
 */
export function storyMismatch(result: string, shown: string | undefined): string | undefined {
  if (shown === undefined) return undefined;
  const got = firstJson(result);
  const want = shownValue(shown);
  if (got === undefined || want === undefined) return undefined;
  const bareWord = (value: unknown): boolean =>
    typeof value === 'boolean' ||
    (typeof value === 'string' && value.length <= 30 && /^[a-z][a-z .-]*$/.test(value));
  if (bareWord(want)) {
    return got === want
      ? undefined
      : `answered ${JSON.stringify(got)}, the README shows ${JSON.stringify(want)}`;
  }
  const isRecord = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === 'object' && !Array.isArray(value);
  if (!isRecord(want) || !isRecord(got)) return undefined;
  const differing = STORY_FIELDS.filter((name) => name in want && want[name] !== got[name]);
  if (differing.length === 0) return undefined;
  return differing
    .map(
      (name) =>
        `${name} ${JSON.stringify(got[name])}, the README shows ${JSON.stringify(want[name])}`,
    )
    .join('; ');
}
