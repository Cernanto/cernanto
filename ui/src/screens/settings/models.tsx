// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  ASSISTANT_PROVIDERS,
  DECISION_MODEL,
  DECISION_PROVIDERS,
  keepModel,
  MODEL_ASSISTANT,
  modelLacks,
  PLATFORM_NAMESPACE,
} from '@cernanto/package-format/browser';
import type { ModelProviders } from '@cernanto/package-format/browser';

import { plane, unwrap, wordsOf } from '../../api/plane.js';
import { keys, useAssistant } from '../../api/queries.js';
import { checkAssistant } from '../../api/streams.js';
import { AssistantWord } from '../../components/assistant.js';
import { Button, ErrorLine, Field } from '../../components/ui.js';
import * as gateway from '../../gateway/sdk.gen.js';
import {
  asksAgreement,
  CHOOSABLE_ASSISTANTS,
  credentialFor,
  credentialsOf,
  MODEL_API,
} from '../../model/assistant.js';
import type { Assistant as AssistantName, Credential } from '../../model/assistant.js';
import { asksAddress, choiceOf, differs, draftOf, providerOf } from '../../model/model-api.js';
import type { ModelDraft } from '../../model/model-api.js';
import { useSettings } from '../agent/settings/config.js';
import { Choice, Line, Part } from './part.js';

// THE TWO PARTS THAT CHOOSE A MODEL: the coding assistant's and the
// decisions'. Each goes by what needs no setup or by a model API, and
// the model API is one form in both, over the settings of the agent
// that calls it.

/** The interface of the decisions, whose default the plane goes by. */
const DECISIONS = 'cernanto/decision';
/** The implementor that asks the coding assistant. */
const DECISION_BY_ASSISTANT = 'cernanto/decision/llm';

/** Writes one setting of a platform agent. */
async function writeSetting(agentId: string, name: string, value: unknown): Promise<void> {
  unwrap(
    await gateway.configSet({
      client: plane,
      query: { namespace: PLATFORM_NAMESPACE },
      body: { key: `${agentId}/${name}`, value },
    }),
    'the config',
  );
}

/** Reads one setting of a platform agent. */
async function readSetting(agentId: string, name: string): Promise<unknown> {
  return unwrap(
    await gateway.configGet({
      client: plane,
      query: { namespace: PLATFORM_NAMESPACE },
      body: { key: `${agentId}/${name}` },
    }),
    'the config',
  ).value;
}

/** An act of a part: what it says while it runs, and what it failed with. */
function useAct(): {
  busy: boolean;
  trouble: string | undefined;
  run: (act: () => Promise<unknown>) => void;
} {
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | undefined>(undefined);
  return {
    busy,
    trouble,
    run: (act) => {
      setBusy(true);
      setTrouble(undefined);
      void act()
        .catch((error: unknown) => {
          setTrouble(wordsOf(error));
        })
        .finally(() => {
          setBusy(false);
        });
    },
  };
}

/** The button that makes a part's choice the plane's own. */
function UseIt({
  disabled,
  word = 'Use it',
  trouble,
  onUse,
}: {
  disabled: boolean;
  word?: string;
  trouble: string | undefined;
  onUse: () => void;
}): ReactNode {
  return (
    <div className="mt-3 flex items-center gap-3">
      <Button look="main" disabled={disabled} onClick={onUse}>
        {word}
      </Button>
      {trouble !== undefined && <ErrorLine>{trouble}</ErrorLine>}
    </div>
  );
}

/**
 * The model API an agent calls: its provider, its model, and the address
 * and the key where the provider takes them, opened at what is set. The
 * model is asked once before it is kept, and one that does not answer
 * leaves the settings as they were.
 */
function ModelApi({
  agentId,
  providers,
  inUse,
  onTest,
  onUse,
}: {
  /** The agent that calls the model, whose settings these are. */
  agentId: string;
  providers: ModelProviders;
  /** Whether the plane goes by this agent already. */
  inUse: boolean;
  /** Asks the model once, and fails when it does not answer. */
  onTest: () => Promise<void>;
  /** Makes the agent the plane's own. */
  onUse: () => Promise<unknown>;
}): ReactNode {
  const client = useQueryClient();
  const settings = useSettings(agentId);
  const [typed, setTyped] = useState<ModelDraft | undefined>(undefined);
  const { busy, trouble, run } = useAct();
  if (settings.isError) return <ErrorLine>{wordsOf(settings.error)}</ErrorLine>;
  if (settings.data === undefined) return null;
  const standing = settings.data;
  const draft = typed ?? draftOf(providerOf(providers, standing), standing);
  const choice = choiceOf(draft);
  const field = (name: 'model' | 'address' | 'key', label: string): ReactNode => (
    <Line name={label}>
      <Field
        aria-label={label}
        className="mono"
        autoComplete="off"
        spellCheck={false}
        disabled={busy}
        value={draft[name]}
        onChange={(event) => {
          setTyped({ ...draft, [name]: event.target.value });
        }}
      />
    </Line>
  );
  return (
    <>
      <Line name="Provider">
        <select
          aria-label="Provider"
          value={draft.provider.id}
          disabled={busy}
          onChange={(event) => {
            const provider = providers.find((one) => one.id === event.target.value);
            if (provider !== undefined) setTyped(draftOf(provider, standing));
          }}
          className="h-8 w-full rounded-md border border-line-strong bg-sunken px-2 text-[13px] text-ink"
        >
          {providers.map((one) => (
            <option key={one.id} value={one.id}>
              {one.name}
            </option>
          ))}
        </select>
      </Line>
      {field('model', 'Model')}
      {asksAddress(draft.provider, standing) && field('address', 'Address')}
      {draft.provider.key !== 'none' && field('key', 'API key')}
      <UseIt
        disabled={busy || modelLacks(choice) !== undefined || (inUse && !differs(draft, standing))}
        word={busy ? 'Testing the model…' : 'Use it'}
        trouble={trouble}
        onUse={() => {
          run(async () => {
            try {
              await keepModel(
                {
                  read: (name) => readSetting(agentId, name),
                  write: (name, value) => writeSetting(agentId, name, value),
                },
                choice,
                onTest,
              );
              if (!inUse) await onUse();
              setTyped(undefined);
            } finally {
              await client.invalidateQueries({ queryKey: keys.config(agentId) });
            }
          });
        }}
      />
    </>
  );
}

/** The model a model API is set to, as a reader's line says it. */
function ModelWord({ agentId }: { agentId: string }): ReactNode {
  const model = useSettings(agentId).data?.['model'];
  return typeof model === 'string' ? (
    <span className="mono text-xs break-all">{model}</span>
  ) : (
    'no model set'
  );
}

/** The coding assistant that compiles on this plane, and how it is
 * credentialed, or the model API in its place. */
export function Assistant(): ReactNode {
  const client = useQueryClient();
  const planeAssistant = useAssistant();
  const [assistant, setAssistant] = useState<AssistantName | undefined>(undefined);
  const [mode, setMode] = useState<Credential | undefined>(undefined);
  const [agreed, setAgreed] = useState(false);
  const { busy, trouble, run } = useAct();
  const current = planeAssistant.data;
  const chosen = assistant ?? current?.assistant ?? 'claude-code';
  const chosenMode = credentialFor(chosen, mode ?? current?.mode);
  const changed =
    chosen !== current?.assistant || chosenMode !== credentialFor(chosen, current.mode);
  // A login that carries the person's own setup of the tool into the
  // plane's judgments and searches is bound only on their yes.
  const asks = changed && asksAgreement(chosen, chosenMode);
  const use = async (body: { assistant: string; mode?: string }): Promise<void> => {
    unwrap(await gateway.assistantSet({ client: plane, body }), 'the coding assistant');
    setAssistant(undefined);
    setMode(undefined);
    setAgreed(false);
    await client.invalidateQueries({ queryKey: keys.assistant });
  };
  return (
    <Part
      title="Coding assistant"
      words="The coding assistant writes an agent's code and tests from its source at every compile. A model API needs no coding assistant on the machine: it runs on OpenCode, which is part of Cernanto."
    >
      {planeAssistant.isError && <ErrorLine>{wordsOf(planeAssistant.error)}</ErrorLine>}
      <Line name="Compiles with">
        {current === undefined ? (
          '…'
        ) : current === null ? (
          'None is connected'
        ) : (
          <>
            <AssistantWord assistant={current.assistant} />
            {' · '}
            {current.assistant === MODEL_API ? (
              <ModelWord agentId={MODEL_ASSISTANT} />
            ) : (
              `${credentialFor(current.assistant, current.mode)} · ${current.origin}`
            )}
          </>
        )}
      </Line>
      <Line name="Assistant">
        <Choice
          options={CHOOSABLE_ASSISTANTS.map(
            (option) => [option, <AssistantWord key={option} assistant={option} />] as const,
          )}
          chosen={chosen}
          onChoose={(option) => {
            setAssistant(option);
            setAgreed(false);
          }}
        />
      </Line>
      {chosen === MODEL_API ? (
        <ModelApi
          agentId={MODEL_ASSISTANT}
          providers={ASSISTANT_PROVIDERS}
          inUse={current?.assistant === MODEL_API}
          onTest={() => checkAssistant(MODEL_API)}
          onUse={() => use({ assistant: MODEL_API })}
        />
      ) : (
        <>
          <Line name="Credentialed by">
            <Choice
              options={(
                [
                  ['plan', "The machine's own login"],
                  ['api-key', 'An API key'],
                  ['bedrock', 'Bedrock'],
                ] as const
              ).filter(([option]) => credentialsOf(chosen).includes(option))}
              chosen={chosenMode}
              onChoose={(option) => {
                setMode(option);
                setAgreed(false);
              }}
            />
          </Line>
          {asks && (
            <Line name="Your own setup">
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(event) => {
                    setAgreed(event.target.checked);
                  }}
                />
                <span>
                  The plane's judgments and searches will run on this machine's{' '}
                  <AssistantWord assistant={chosen} /> login too, with your own rules for it.
                </span>
              </label>
            </Line>
          )}
          <UseIt
            disabled={!changed || busy || (asks && !agreed)}
            trouble={trouble}
            onUse={() => {
              run(() => use({ assistant: chosen, mode: chosenMode }));
            }}
          />
        </>
      )}
    </Part>
  );
}

/** What answers the plane's decisions: the coding assistant, or a model
 * made for decisions behind a model API. */
export function Decisions(): ReactNode {
  const client = useQueryClient();
  const standing = useSettings(DECISIONS);
  const [asked, setAsked] = useState<string | undefined>(undefined);
  const { busy, trouble, run } = useAct();
  const held = standing.data?.['default'];
  const current = typeof held === 'string' ? held : undefined;
  const chosen = asked ?? current ?? '';
  const use = async (implementor: string): Promise<void> => {
    await writeSetting(DECISIONS, 'default', implementor);
    setAsked(undefined);
    await client.invalidateQueries({ queryKey: keys.config(DECISIONS) });
  };
  return (
    <Part
      title="Decisions"
      words="A decision is a yes or no, a choice or a score that an agent's code asks for. The coding assistant answers it, or a model made for decisions does."
    >
      {standing.isError && <ErrorLine>{wordsOf(standing.error)}</ErrorLine>}
      <Line name="Decides with">
        {standing.data === undefined ? (
          '…'
        ) : current === DECISION_BY_ASSISTANT ? (
          'The coding assistant'
        ) : current === DECISION_MODEL ? (
          <>
            Decision model · <ModelWord agentId={DECISION_MODEL} />
          </>
        ) : (
          (current ?? 'None is chosen')
        )}
      </Line>
      <Line name="Use">
        <Choice
          options={[
            [DECISION_BY_ASSISTANT, 'The coding assistant'],
            [DECISION_MODEL, 'A decision model'],
          ]}
          chosen={chosen}
          onChoose={setAsked}
        />
      </Line>
      {chosen === DECISION_MODEL ? (
        <ModelApi
          agentId={DECISION_MODEL}
          providers={DECISION_PROVIDERS}
          inUse={current === DECISION_MODEL}
          onTest={async () => {
            const { answer } = unwrap(
              await gateway.decisionCheck({ client: plane, body: { decision: 'model' } }),
              "the model's test",
            );
            if (!answer)
              throw new Error('The model answered no to a question whose answer is yes.');
          }}
          onUse={() => use(DECISION_MODEL)}
        />
      ) : (
        <UseIt
          disabled={busy || chosen === '' || chosen === current}
          trouble={trouble}
          onUse={() => {
            run(() => use(chosen));
          }}
        />
      )}
    </Part>
  );
}
