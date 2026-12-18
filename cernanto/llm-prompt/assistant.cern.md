# LLM Prompt Assistant

Type: module

Implements: cernanto/llm-prompt
Uses: cernanto/assistant

The prompt sent through the coding assistant the plane binds: bind
cernanto/assistant with no name, so the coding assistant `cernanto/assistant/default`
names answers, and delegate the one-shot whole, the prompt, every
setting and the attachments handed through as given, the answer as the
coding assistant gives it. A one-shot that names no model or effort runs on the
coding assistant's own one-shot defaults. This agent reads no setting itself, so
one binding, the coding assistant's, moves compiles, values and decisions
together.

A oneShot is one external operation. At entry call
`operation('write', {prompt, settings}, async input => ...)` from
`./os.js`. The runtime snapshots the inputs including all settings,
schema and bytes. Use only the callback's `input.prompt` and
`input.settings` for the entire request, including validation,
configuration, retries, refusals, timeouts and usage reporting.
Return a plain JSON object with the reply fields. For an optional
structured result, validate it as JSON (z.json()) and include the
field only when present. Keep all public types unchanged. A lost
reply after dispatch reports an unknown outcome. A replay reuses
the recorded response or refusal.

## Tests

Uses: npm:jimp

The coding assistant the plane binds must run. The picture the tests carry is
drawn by the tests themselves: a PNG of a few hundred pixels showing
the digits 42 in a large font on white. Every live one-shot of the
tests names no model and no effort, so the coding assistant the plane
binds answers on its own one-shot defaults.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
