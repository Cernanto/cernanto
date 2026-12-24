// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { modelParts, modelSetting } from '@cernanto/package-format/browser';
import type { ModelChoice, ModelProvider, ModelProviders } from '@cernanto/package-format/browser';

// The form that chooses a model of a model API: where its fields start
// and the choice they make. The lists of providers, what a choice lacks
// and how one is kept are the client kit's, one rule for this screen
// and for the cli.

/** What is set of an agent that calls a model API, by the settings' names. */
export type ModelSettings = Readonly<Record<string, unknown>>;

/** What the fields hold. */
export interface ModelDraft {
  provider: ModelProvider;
  model: string;
  address: string;
  key: string;
}

/** The two parts of the model that is set, where one is. */
function partsOf({ model }: ModelSettings): ReturnType<typeof modelParts> {
  return typeof model === 'string' ? modelParts(model) : undefined;
}

/** The provider the form opens at: the one that is set, or the first offered. */
export function providerOf(providers: ModelProviders, standing: ModelSettings): ModelProvider {
  const set = partsOf(standing)?.provider;
  return providers.find((one) => one.id === set) ?? providers[0];
}

/**
 * The fields of a provider: what is set, on the provider that is set,
 * and on any other the provider's own example with no key. The models of
 * a server of the reader's own are theirs to name.
 */
export function draftOf(provider: ModelProvider, standing: ModelSettings): ModelDraft {
  const set = partsOf(standing);
  if (set?.provider !== provider.id) {
    return {
      provider,
      model: provider.key === 'optional' ? '' : provider.model,
      address: provider.address ?? '',
      key: '',
    };
  }
  const text = (name: string): string => {
    const value = standing[name];
    return typeof value === 'string' ? value : '';
  };
  return { provider, model: set.name, address: text('base-url'), key: text('api-key') };
}

/** Whether a provider is asked for an address: where it has none of its
 * own, and where one is set over its own. */
export function asksAddress(provider: ModelProvider, standing: ModelSettings): boolean {
  return provider.address !== undefined || draftOf(provider, standing).address !== '';
}

/** The choice the fields make: an empty field gives nothing. */
export function choiceOf({ provider, model, address, key }: ModelDraft): ModelChoice {
  return {
    provider,
    model,
    ...(address.trim() === '' ? {} : { address }),
    ...(key.trim() === '' ? {} : { key }),
  };
}

/** Whether the fields say something else than what is set. */
export function differs(draft: ModelDraft, standing: ModelSettings): boolean {
  const set = draftOf(draft.provider, standing);
  return (
    modelSetting(choiceOf(draft)) !== standing['model'] ||
    draft.address.trim() !== set.address ||
    draft.key.trim() !== set.key
  );
}
