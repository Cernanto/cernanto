# cernanto/schemas

Type: module

Uses: cernanto/documents, npm:typescript, npm:ts-json-schema-generator

Say an agent's contract as JSON Schema: for each function its name, its
words, the schema of its arguments and the schema of its answer, so a
list of tools and an API document are made from a contract with no
TypeScript read again.

## schemasOf

`schemasOf` takes `contracts`, a list of contract texts, each the
`contract.d.ts` of a package, and answers `{schemas}`, one entry per
text in the order given, `{contractHash, functions}`: `contractHash`
the sha256 hex of the text, and `functions` the functions the contract
declares, in its order, each

- `name`, the function's name;
- `description`, the words of its doc comment before the first tag,
  trimmed, an empty text when it has none;
- `returns`, the words of its `@returns` tag, when it has one;
- `throws`, the words of each `@throws` tag, in order, when it has any;
- `examples`, the text of each `@example` tag, in order, when it has
  any;
- `parameters`, its parameters' names in the order it declares them;
- `input`, the JSON Schema of its arguments as one object keyed by the
  parameters' names;
- `output`, the JSON Schema of its answer, the type inside its
  `Promise`, left out for a function that answers nothing (`void` or
  `undefined`) and for an answer that cannot be said as a schema;
- `inputError`, in place of `input`, the first line of why the
  arguments cannot be said as a schema;
- `outputError`, with no `output`, the first line of why the answer
  cannot be said as a schema, so that an answer of nothing and an
  answer that cannot be said are told apart;
- `secret: true`, beside the others, for a function whose parameters or
  answer name the type `Secret`, the plane's mark of a value no record
  keeps: such a function is said whole, its schemas those of the values
  the mark wraps, and whoever must not show it leaves it out by the
  mark;
- `stream: true`, beside its `input` and with no `output`, for a
  function that answers a stream: its answer's type, read through the
  type aliases the text declares, is an `AsyncIterable`, an
  `AsyncIterableIterator` or an `AsyncGenerator`.

A function is every `export declare function` of the text whose answer
is a `Promise`. Tell the consumer, in the contract, that the schemas
read as JSON Schema 2020-12, that an input takes no name it does not
declare while an answer may carry more than it declares, and that bytes
are base64 text and dates ISO text, as every call on the plane carries
them.

## schemasHeld

`schemasHeld` takes `contractHashes`, a list of sha256 hex texts, and
answers `{schemas}`: for each distinct hash a record stands for under
the mark, in the order given, its `{contractHash, functions}` as
`schemasOf` answers it, and nothing for a hash with no record, with a
record under another mark or with one that does not read as one. It
reads the records and turns no text: a caller that holds a contract's
hash asks here first, and hands `schemasOf` the texts of the hashes
this answer leaves out.

## What is kept

A contract is turned once on a plane: what was made of a text is kept
as the record `schemas/<contractHash>` through the plane's documents,
bound with no name, the JSON text of that contract's `{contractHash,
functions}` under the mark `v: 7`, written resting on absence, and a
write that found another's record there is no failure. Each asked text
is hashed first and answered from its record when one stands under the
mark; only the texts with none are turned. A record that does not read
as one is turned again and written over.

## How a contract is turned

The work is the TypeScript compiler's and the schema generator's, each
loaded at the first text that needs turning and at no other moment, so
an answer from the records alone loads neither. Reading TypeScript's
own library into a program is most of the work and of the memory, so
the texts that need turning are turned FIFTY AT A TIME AT MOST, as one
program: each batch in a folder of its own under the system's temporary
folder, removed when the batch is done, whatever came of it. Between
two batches, and between two texts of a batch once its program stands,
the turn of the process's event loop is given up, so whoever links this
module goes on serving while a long list is turned.

1. Parse each text with the TypeScript compiler. For each function, in
   order: its name, its doc comment (the last one before it) with its
   tags, its parameters (a parameter with no plain name is `arg<its
   place from zero>`; one with a question mark or a default is
   optional) each with the words of its `@param` tag, and its answer's
   type, the type argument of its `Promise`. The words of a `@param`
   are said without the hyphen and the blanks that lead them, and with
   every run of blanks and line ends as one blank. A type parameter of
   the function itself is written, wherever a parameter's type or the
   answer's names it, as its constraint in parentheses, `unknown` where
   it has none, so `options: O` of `<const O extends readonly string[]>`
   is `(readonly string[])` and an answer `O[number]` is `(readonly
   string[])[number]`. A secret function's lines are written as any
   function's.
2. Write each text of the batch as a file of its own, `c<n>.ts`, `n`
   its place in the batch from zero: the text itself with every type
   reference named `Uint8Array` or `Buffer` replaced by `__Bytes`, then
   the lines `/** @contentEncoding base64 */` and `export type __Bytes
   = string;`, then, where the text names the type `Secret` and
   declares none of that name, the line `type Secret<T> = T;`, the mark
   being a name for the value it wraps, then for each function an
   interface `__In_<n>_<name>`
   with one member per parameter, its name quoted, a `?` after an
   optional one, its type as the text spells it with the same
   replacement (`unknown` where it spells none), and before it a doc
   comment holding the parameter's `@param` words (an end of comment
   inside them written `* /`), and, unless the function answers
   nothing, the line `export type __Out_<n>_<name> = <the answer's
   type, the same replacement>;`. The number keeps every such name one
   in the program; the texts' own types stay each in its file, since a
   file that exports is a module of its own.
3. Write `tsconfig.json` beside them: `{compilerOptions: {strict: true,
   target: 'ES2023', module: 'NodeNext', moduleResolution: 'NodeNext',
   types: [], skipLibCheck: true}, files: [<every file of the
   batch>]}`.
4. Read the batch into one TypeScript program, once, over the path
   `<the folder>/*.ts` and that configuration, and make two generators
   over it, both with `skipTypeCheck: true`, `expose: 'all'`, `topRef:
   false`, `jsDoc: 'extended'` and `functions: 'comment'`: one with
   `additionalProperties: false`, asked for each `__In_<n>_<name>`, and
   one with `additionalProperties: true`, asked for each
   `__Out_<n>_<name>`. The generator library makes the program, the
   parser and the formatter apart, and the two generators are two
   parsers and two formatters over the one program.
5. Each schema is then made to read as JSON Schema 2020-12: its
   `$schema` member dropped, every `#/definitions/` in a reference
   written `#/$defs/`, its `definitions` member renamed `$defs`, an
   empty `$defs` dropped, and a tuple, wherever one stands in it, said
   the newer way: an `items` that is a list is written `prefixItems`,
   and the `additionalItems` beside it, when there is one, `items`.
   Every definition whose name begins `__In_` or `__Out_`, and
   `__Bytes` where nothing refers to it, is left out of a schema's
   `$defs`. NOTHING TRAVELS AS `null` WHERE JSON KEEPS ITS PLACE. An
   answer of nothing, and a member of a list that is nothing, are
   written `null` by JSON, while a member of an object that is nothing
   is left out; and the generator's word for no value at all, `{not:
   {}}`, takes no value, so a schema that says it there would refuse
   the `null`. THE PLACES OF NOTHING in an `__Out_` schema are its top
   and the items of every list in it, wherever the list stands, in a
   definition under `$defs` too: a list's `items` where that is one
   schema, and each member of its `prefixItems`. Each such place is
   read by one rule. A place that is an `anyOf` with a member that is
   that word has the member written `{type: 'null'}`: `Promise<Note |
   undefined>` reads the note or `null`, and `Promise<(string |
   undefined)[]>` a list whose items are a text or `null`. A place that
   is that word itself is `{type: 'null'}`. And THE SAME THROUGH A
   NAMED TYPE, as `type OptionalNote = Note | undefined`, or a generic
   one, `Maybe<Note>`: where the place carries a `$ref`, the reference
   is followed into the schema's `$defs` by the name it carries,
   PERCENT-DECODED ONCE, since the generator writes a name of other
   signs percent-encoded in a reference, `Maybe%3CNote%3E`, and as it
   is under `$defs`, a name that cannot be decoded being looked up as
   it came; and on through every definition that is itself a reference
   and nothing else, one met twice ending the following. Where the
   definition it ends at is such an `anyOf`, the place is written as
   that definition, its member of no value as `{type: 'null'}`, in the
   reference's place; where it ends at the word itself, the place is
   `{type: 'null'}`; and a reference that ends anywhere else stays the
   reference it was. The definition stays as it came under `$defs`,
   since a member of an object may be of that type too. A TYPE THAT
   HOLDS ITSELF, as `type Tree = string | undefined | Tree[]`, IS
   WRITTEN IN ONCE: inside a definition that is being written into a
   place, a place whose reference leads back to that same definition
   stays the reference it was, and that definition's own member of no
   value is then written `{type: 'null'}` under `$defs` too, since
   what it holds of itself can be nothing at any depth. A schema is
   walked by its keywords for this, the names under `properties` and
   under `$defs` being names. Nothing else of an answer's schema is
   touched, a member of an object keeping the schema it came with, and
   no input.
6. A generator that throws for an `__In_<n>_<name>` gives that function
   its `inputError`, the first line of the failure's message; one that
   throws for an `__Out_<n>_<name>` gives the function no `output` and
   its `outputError`, the first line of that failure's message. A
   text the compiler cannot parse, or that declares no function,
   answers no functions and takes no file of the batch. A batch whose
   program cannot be read at all is turned again one text at a time,
   each as a batch of one, so one bad text costs the others nothing.

## Tests

Turn small contracts written in the tests, each with a random word in a
comment so that no record of the plane answers for it: a function of
two parameters, one optional, gives an `input` whose `properties` are
the two names, `required` the first alone, `additionalProperties`
false, each property described by its `@param` words, with no hyphen
before them (`@param name - The name.` is `The name.`); its `output` is
the answer's object, open; a named interface used by a parameter stands
under `$defs` by its name with its own comment and its fields'
comments as descriptions; a parameter typed `Uint8Array` is a string
with `contentEncoding` `base64`; a function that answers `void` has no
`output`; a function that answers `Promise<{id: string} | undefined>`
has an `output` that is an `anyOf` of the object and `{type: 'null'}`,
with no `not` in it; a function that answers the same through a named
type, `type Found = {id: string} | undefined` and `Promise<Found>`, has
an `output` whose top is an `anyOf` that holds two schemas, one of them
`{type: 'null'}`, with no `$ref` and no `not` at its top; a function that
answers through a generic named type, `type Maybe<T> = T | undefined`
and `Promise<Maybe<{id: string}>>`, has the same: a top that is an
`anyOf` with `{type: 'null'}` among its members, with no `$ref` and no
`not` at its top; a function that answers a list whose members may be
nothing, `Promise<(string | undefined)[]>`, has an `output` whose
`items` is an `anyOf` with `{type: 'string'}` and `{type: 'null'}`
among its members and no `not`; a function that answers a type that
holds itself, `type Tree = string | undefined | Tree[]` and
`Promise<Tree>`, has an `output` whose top is an `anyOf` with `{type:
'null'}` among its members, and no `not` anywhere in that `output`; the `description`, `returns`, `throws` and `examples` are the
comment's; a function with a type parameter, `pick<const O extends
readonly string[]>(options: O): Promise<O[number]>`, gives an `input`
whose `options` is an array of strings and an `output` that is a
string; a function whose parameter is a `Secret<string>` and whose
answer is a `Secret<{id: string}>` is answered `secret: true` with an
`input` whose property of that name is a string and an `output` that
is the object, as the other functions of its contract are said, which
carry no `secret`; a function whose
answer is a type alias of `AsyncIterable<unknown>` is answered `stream:
true` with its `input` and no `output`; a parameter typed `[string,
number]` is an array with `prefixItems` of the two and no `items` that
is a list; two texts are
answered in the order given, each with the
sha256 hex of its text; the same text asked twice answers the same
both times; two texts that each declare a type `Order` of another
shape and a function `get` that answers it, asked together, keep each
its own `Order` in its own function's `output`; and a text that is no TypeScript answers no functions.

`schemasHeld` asked for the hash `schemasOf` just answered for one of
those contracts answers that contract's entry, the same `functions`;
asked for sixty-four random hex characters it answers no entry; and
asked for both it answers the one.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
