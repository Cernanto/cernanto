// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { createHash } from 'node:crypto';
import ts from 'typescript';
import { stripToJavaScript } from './strip.js';

/** Agent code, tests and target-side mocks identify the same source
 * position from a package-relative file name, independent of placement. */
export function boundSource(source: string, name: string, target: string, agent: string): string {
  if (name === target) return source;
  const code = stripToJavaScript(source, name);
  return target.endsWith('.cjs') ? code : bindInputs(code, agent + '/' + name);
}

// Resolve names in one stripped module. No imports, config, declarations
// or platform libraries are read. A program's own bindings always win.
const inputs = new Set([
  'Date',
  'Math',
  'performance',
  'crypto',
  'AbortSignal',
  'setTimeout',
  'setInterval',
  'setImmediate',
]);

/** Bind free agent inputs at materialization. A callback can run without
 * any user frame, long after the code that selected the function. */
export function bindInputs(code: string, place: string): string {
  if (
    !/\b(?:Date|Math|performance|crypto|AbortSignal|setTimeout|setImmediate|setInterval)\b/.test(
      code,
    )
  )
    return code;
  const file = 'agent.js';
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const options: ts.CompilerOptions = {
    allowJs: true,
    noResolve: true,
    noLib: true,
    types: [],
    target: ts.ScriptTarget.Latest,
  };
  const program = ts.createProgram([file], options, {
    getSourceFile: (name) => (name === file ? source : undefined),
    getDefaultLibFileName: () => '',
    writeFile: () => undefined,
    getCurrentDirectory: () => '',
    getDirectories: () => [],
    fileExists: (name) => name === file,
    readFile: (name) => (name === file ? code : undefined),
    getCanonicalFileName: (name) => name,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
  });
  const checker = program.getTypeChecker();
  let base = '__cernantoInput';
  while (code.includes(base)) base += '$';
  const declarations: string[] = [];
  const fragments: string[] = [];
  let offset = 0;
  function visit(node: ts.Node): void {
    if (ts.isIdentifier(node) && inputs.has(node.text)) {
      const parent = node.parent;
      if (
        ts.isPropertyAccessExpression(parent) &&
        parent.name === node &&
        !(
          ts.isIdentifier(parent.expression) &&
          parent.expression.text === 'globalThis' &&
          !checker.getSymbolAtLocation(parent.expression)?.declarations?.length
        )
      )
        return;
      if (
        (ts.isPropertyAssignment(parent) && parent.name === node) ||
        (ts.isBindingElement(parent) && parent.propertyName === node) ||
        ts.isImportSpecifier(parent) ||
        ts.isExportSpecifier(parent)
      )
        return;
      const shorthand = ts.isShorthandPropertyAssignment(parent);
      if (
        shorthand
          ? checker.getShorthandAssignmentValueSymbol(parent)
          : checker.getSymbolAtLocation(node)
      )
        return;
      if (!shorthand && !ts.isExpression(node)) return;
      // Preserve native operations such as Math.max and Date.parse.
      const ref = ts.isPropertyAccessExpression(parent) && parent.name === node ? parent : node;
      if (
        ts.isPropertyAccessExpression(ref.parent) &&
        ref.parent.expression === ref &&
        !['now', 'random', 'randomUUID', 'getRandomValues', 'timeout'].includes(
          ref.parent.name.text,
        )
      )
        return;
      const member =
        ts.isPropertyAccessExpression(ref.parent) && ref.parent.expression === ref
          ? ref.parent
          : ref;
      const call = member.parent;
      const direct =
        (ts.isCallExpression(call) || ts.isNewExpression(call)) && call.expression === member;
      const start = ref.getStart(source);
      // Preserve the journal's site exactly. Anonymous references share
      // the original object and have no call position until called.
      const site = direct
        ? createHash('sha256')
            .update(place + '@' + String(start))
            .digest('hex')
            .slice(0, 16)
        : '';
      const alias = base + String(declarations.length);
      declarations.push(`${alias}=${base}(${JSON.stringify(node.text)},${JSON.stringify(site)})`);
      fragments.push(code.slice(offset, start), shorthand ? node.text + ': ' + alias : alias);
      offset = ref.end;
      return;
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  if (declarations.length === 0) return code;
  fragments.push(code.slice(offset));
  const prefix = `import { agentInput as ${base} } from '@cernanto/runtime-lib/calls';const ${declarations.join(',')};`;
  const body = fragments.join('');
  const start = body.startsWith('#!') ? body.indexOf('\n') + 1 : 0;
  return body.slice(0, start) + prefix + body.slice(start);
}
