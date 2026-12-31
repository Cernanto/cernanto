// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// The kit's entry a browser can load: what reads a source's labels, an
// id, a version and a contract, the registry's public read side
// (where its files stand, their shapes, and the one ranking every
// client shares), and the readers of the other public lists a
// source's grants are searched in, with no module of Node's. The
// kit's reader of packages needs Node's hashing and its buffers, so it
// is not here: a browser asks the plane for what a package holds.
export * from './naming.js';
export * from './agent-map.js';
export * from './agent-selection.js';
export { deleteNamespace } from './namespace-delete.js';
export type { NamespaceContents, NamespaceDeletePlane } from './namespace-delete.js';
export { ensureNamespace } from './namespace-make.js';
export type { NamespaceMakePlane } from './namespace-make.js';
export * from './version.js';
export * from './mcp-registry.js';
export * from './mcp-setup.js';
export * from './model-provider.js';
export * from './openapi-directory.js';
export * from './npm-search.js';
export {
  packageIndexSchema,
  packagesSummarySchema,
  parsePackageRef,
  REGISTRY_INDEX_DEFAULT,
  REGISTRY_SUMMARY_PATH,
  registryIndexPath,
  searchAgents,
  searchSummary,
} from './registry.js';
export type { PackageIndex, PackagesSummary, SearchedAgent, SummaryEntry } from './registry.js';
export { describeSource } from './describe.js';
export {
  base64Length,
  callOverBound,
  contentTypeOfName,
  fileAttachment,
  fileOverBound,
  GATEWAY_BODY_BYTES,
  textOfFile,
} from './argument-files.js';
export type { FileAttachment } from './argument-files.js';
export {
  argsOf,
  attachmentMember,
  argumentsWithFiles,
  base64OfBytes,
  callArguments,
  callBase,
  callFileSteps,
  callBodyBytes,
  fileURL,
  fileNameOf,
  takesAttachment,
  withRemoteFiles,
  givenFile,
} from './call-arguments.js';
export type { ContractRead, FileSource, GivenFile } from './call-arguments.js';
export * from './cli-commands.gen.js';
export * from './walkthrough.js';
export * from './notebook.js';
export * from './inline-source.js';
export * from './import-file.js';
export { isOmitted, omittedNote, omittedPlaces, placeWords, traceOmissions } from './omitted.js';
export type { PlaceStep } from './omitted.js';
export { parseSourceLabels } from './source-labels.js';
export type {
  SourceLabelIssue,
  SourceLabelName,
  SourceLabels,
  SourceLabelSection,
} from './source-labels.js';
export {
  docSections,
  functionParameters,
  parameterFields,
  parametersOf,
  parseContract,
  plainParameter,
  plainTypeOf,
  recordParameter,
  wordOf,
} from './card-reader.js';
export type {
  ContractField,
  Declared,
  DeclaredAlias,
  DeclaredInterface,
  FunctionView,
  ParameterReading,
  ParameterView,
  ParsedContract,
  PlainField,
  PlainType,
} from './card-reader.js';
