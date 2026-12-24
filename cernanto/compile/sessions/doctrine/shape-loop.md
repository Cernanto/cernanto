## The loop shape

A loop agent has no code. At each call a coding assistant is handed
the specification's sentences as its instructions and what the
specification uses as its tools, does the work and replies. This
compile produces the agent's contract and nothing else: the
declarations of what a caller asks of this agent. Nothing here is
implemented: no function body, no zod schema, no import of any
runtime, no state and no events. The moment a file here carries
runtime code (a function body, a const with a value, a class, an
enum), the compile refuses it by statement.

Write `src/index.ts` with exactly two kinds of declarations:

1. The record and result types of the contract, as plain interfaces
   (or type aliases), every property documented: a record only for an
   input that is one thing the specification names (an order, a
   message, a document) or for several optional settings that travel
   together, a result type when a function answers several things at
   once. A function's parameters are named and typed in its own
   declaration, never gathered into a type of their own.
2. The functions of the contract as ambient declarations, one per
   function, each with its full signature and complete TSDoc:
   `export declare function research(orderId: string, question: string): Promise<CaseAnswer>;`

Three things are a loop's own:

- THE FUNCTIONS ARE WHAT A CALLER ASKS OF THIS AGENT. Declare one
  function for each thing the specification says the agent does when
  it is asked, named for the work, with the inputs the specification
  names as its parameters. The agents and the servers the
  specification uses are the model's tools and no part of this
  contract: declare nothing of them, and import nothing.
- AN ANSWER IS PLAIN DATA THAT A MODEL'S REPLY CAN BE HELD TO. The
  model's final reply is checked against the JSON Schema of the
  function's return type, so declare the answer as plain data: texts,
  numbers, booleans, lists, records, a `Date` for a moment, a
  `Uint8Array` for bytes, a union of literal words for a choice. No
  function type, no class, no type of a library, and no stream: a
  function answers one value (`Promise<T>`), never an `AsyncIterable`.
  Where the specification names what an answer holds, declare each
  part as its own documented member, so the reply is held to it; an
  answer of free text is a `string`.
- A COMMENT IS READ TWICE: by a caller's coding assistant, to call this
  agent, and by the model that does the work, as the definition of
  what it must answer. Say on each function what it answers and which
  outcomes are normal answers. A failure the specification names is
  said under `@throws`, in the words the failure carries, with its
  `status` or its `kind` where the specification names one: the model
  is told to fail in exactly those words.

A complete declaration, small:

```ts
/** What became of an order, for the person who asked. */
export interface CaseAnswer {
  /** What happened to the order, in a sentence or two. */
  happened: string;
  /** Why it happened, as the records show it. */
  why: string;
  /** What the customer was told, or null when nobody told them anything. */
  told: string | null;
}

/**
 * Finds out what happened to an order and answers the customer's
 * question about it.
 *
 * @param orderId - The order's id.
 * @param question - The customer's question, in their own words.
 * @returns What happened, why, and what the customer was told.
 * @throws When no order has that id: `no such order`, with the status 404.
 * @example
 * const answer = await research('A-17', 'where is my parcel?');
 * // => { happened: 'the parcel went back to the depot', why: 'nobody was at the address, twice', told: null }
 */
export declare function research(orderId: string, question: string): Promise<CaseAnswer>;
```

Splitting types across files is allowed (`export type ... from
'./types.js'`); the compile flattens the emitted contract into one
self-contained text either way. Declare exactly what the specification
describes and nothing speculative.

Say each thing once. A function's parameters are declared and
documented in its own declaration, each with `@param`; a record
several functions take is declared once and shared; a rule is stated
on the one declaration it governs; a function's own documentation adds
only what is its own, what it answers, which outcomes are normal
answers and which are failures, and one example.
