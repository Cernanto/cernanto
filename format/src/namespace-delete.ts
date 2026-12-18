// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { CernantoError } from './errors.js';

// The removal of a namespace with everything in it. A CLIENT DOES IT, with the operations a person already has:
// the plane itself removes a namespace only when nothing stands under
// it, one write that takes the name off its list, and nothing runs on
// the plane in the background. So a removal is a run of steps: each
// agent listed is deleted, each setting, each login and each notebook
// listed is removed, and then the plane is asked to remove the name. A run that
// is stopped half way leaves a namespace that is half emptied, and the
// same run made again goes on. The steps are here once, for the cli's
// verb and the web UI's Settings alike.

/** What one namespace holds, as a removal reads and removes it. */
export interface NamespaceContents {
  /** The namespace's agents, each with the life it stands under. */
  entries(): Promise<readonly { agentId: string; life?: string | undefined }[]>;
  agentDelete(agentId: string, force: boolean, life: string | undefined): Promise<unknown>;
  /** The namespace's configuration: a mapping from each place to its settings. */
  configList(): Promise<{ configuration?: unknown }>;
  configSet(key: string, value: null): Promise<unknown>;
  auth(): Promise<{
    accounts: readonly { agent: string; name: string; provider: string }[];
  }>;
  authLogout(agent: string, name: string): Promise<unknown>;
  /** The namespace's notebooks, each by where it comes from, its name
   * and the revision it is at. */
  notebooks(): Promise<readonly { origin: string; name: string; revision: string }[]>;
  /** Files live independently of any one notebook. */
  workspaceFiles(): Promise<readonly { origin: string; path: string; sha256: string }[]>;
  workspaceFileRemove(path: string, expected: string): Promise<unknown>;
  /** Removes a notebook of the namespace's own at the revision named. */
  notebookRemove(name: string, expected: string): Promise<unknown>;
}

/** The origin of a notebook that is a namespace's own: the ones a
 * removal of the namespace removes. One that came with the release is
 * the release's, and stays. */
const OWN = 'namespace';

/** The namespace's own notebooks out of a listing, by name. */
function ownNotebooks(
  listed: readonly { origin: string; name: string; revision: string }[],
): { name: string; revision: string }[] {
  return listed
    .filter((one) => one.origin === OWN)
    .map((one) => ({ name: one.name, revision: one.revision }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** What a removal of a namespace speaks to: the plane's namespaces, and
 * what one namespace holds. */
export interface NamespaceDeletePlane {
  namespaces(): Promise<readonly { name: string; fixed?: boolean | undefined }[]>;
  namespaceDelete(name: string): Promise<unknown>;
  /** The client of one namespace. */
  of(namespace: string): NamespaceContents;
}

/** How long the last step asks the plane again while the deleted agents
 * are still ending, and the pause between two asks. */
const ENDING_PATIENCE_MS = 120_000;
const ENDING_PAUSE_MS = 1000;

/** The words of a failure, the plane's own when it gave some. */
function wordsOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Whether a failure is the plane's own refusal, told by its kind and
 * never by its words: the plane heard the ask and said no. Any other
 * failure (no answer, an answer that could not be read, a plane that
 * was away, a front that answered in its place) leaves it unknown
 * whether the ask was carried out. */
function refusedByThePlane(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { kind?: unknown }).kind === 'terminal'
  );
}

/** The words by which the plane says it is still letting a namespace's
 * agents go, the controller's own sentence: `the namespace "<name>" is
 * still letting go of <count> agent(s): ...; ask again in a moment`. */
const STILL_LETTING_GO = ' is still letting go of ';

/** Whether a refusal is the plane's word that the namespace's deleted
 * agents are still ending. THE REMOVAL IS ASKED AGAIN ON THAT WORD
 * ALONE: it is the one refusal that says the ask was heard, changed
 * nothing and will be taken a moment later. Any other refusal is the
 * plane's answer to give the person, and any other failure leaves it
 * unknown whether the name was removed. */
function stillLettingGo(error: unknown): boolean {
  return refusedByThePlane(error) && wordsOf(error).includes(STILL_LETTING_GO);
}

/** The settings a configuration's listing of one namespace holds, each
 * by its place and its name. A listing of another shape holds none. */
function settingsOf(configuration: unknown): { place: string; name: string }[] {
  if (typeof configuration !== 'object' || configuration === null) return [];
  const found: { place: string; name: string }[] = [];
  for (const [place, names] of Object.entries(configuration as Record<string, unknown>)) {
    if (typeof names !== 'object' || names === null) continue;
    for (const name of Object.keys(names)) found.push({ place, name });
  }
  return found.sort((a, b) =>
    a.place === b.place ? a.name.localeCompare(b.name) : a.place.localeCompare(b.place),
  );
}

/**
 * Removes a namespace and everything in it, a line said for each thing
 * removed, in four steps.
 *
 * 1. The plane's listing is read once: the namespace, its agents, each
 *    with the life it stands under, its settings, its logins and its
 *    own notebooks. A name
 *    the plane does not have, and one of the two that stand on every
 *    plane, is refused before anything is deleted.
 * 2. Each agent listed is deleted, forced, since all of them go, AND
 *    UNDER THE LIFE IT WAS LISTED WITH. An id is used again and a life
 *    never, so an agent deployed since the listing stands under another
 *    life: the plane refuses that delete, and the run stops there with
 *    nothing more removed. An agent that is gone by then needs none.
 * 3. The agents are read again. One that stands was deployed since the
 *    run began, and the run stops in words. Otherwise the settings,
 *    the logins and the notebooks listed are removed, one by one. A
 *    notebook that was saved since the listing is removed at the
 *    revision it is at by then: the namespace goes, and all of it.
 * 4. The plane is asked to remove the name. While the deleted agents
 *    are still ending it refuses, and it is asked again, for a while.
 *    AN ASK IS MADE AGAIN ONLY AFTER THE PLANE REFUSED IT. After an ask
 *    whose outcome is not known, the plane's list says what happened: a
 *    name that is gone was removed, and the run ends well; a name that
 *    stands is asked for no second time, since the first ask may have
 *    removed it and another hand made it again, and the run says so.
 *
 * @param plane - The plane's namespaces and the client of one namespace.
 * @param name - The namespace to remove.
 * @param say - Where each line goes, with its end.
 * @param clock - The pause and the moment, for the last step's patience.
 * @example await deleteNamespace(plane, 'staging', (line) => process.stdout.write(line));
 */
export async function deleteNamespace(
  plane: NamespaceDeletePlane,
  name: string,
  say: (line: string) => void,
  clock: { now: () => number; pause: (ms: number) => Promise<void> } = {
    now: Date.now,
    pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  },
): Promise<void> {
  // 1. The listing, read once.
  const listed = (await plane.namespaces()).find((one) => one.name === name);
  if (listed === undefined) {
    throw new CernantoError({ kind: 'terminal', message: `no namespace "${name}" on this plane` });
  }
  if (listed.fixed === true) {
    throw new CernantoError({
      kind: 'terminal',
      message: `the namespace "${name}" stands on every plane and is never removed`,
    });
  }
  const client = plane.of(name);
  const agents = await client.entries();
  const settings = settingsOf((await client.configList()).configuration);
  const logins = (await client.auth()).accounts.map((account) => ({
    agent: account.agent,
    name: account.name,
    provider: account.provider,
  }));
  const notebooks = ownNotebooks(await client.notebooks());
  const files = (await client.workspaceFiles()).filter((file) => file.origin === OWN);
  const width = Math.max(
    ...files.map((file) => file.path.length),
    0,
    ...agents.map((agent) => agent.agentId.length),
    ...settings.map((setting) => setting.place.length),
    ...logins.map((login) => login.agent.length),
    ...notebooks.map((notebook) => notebook.name.length),
  );
  const line = (first: string, ...rest: string[]): void => {
    say(`${[first.padEnd(width), ...rest].join('    ')}\n`);
  };

  // 2. Each agent listed, forced, under the life it was listed with.
  for (const agent of agents) {
    try {
      await client.agentDelete(agent.agentId, true, agent.life);
      line(agent.agentId, 'deleted');
    } catch (error) {
      // Gone already, by what the plane lists now and never by the
      // refusal's words: a module's standalone agent goes with its
      // module, and another run may have deleted the agent.
      const stands = (await client.entries()).some((one) => one.agentId === agent.agentId);
      if (!stands) continue;
      throw new CernantoError({
        kind: 'terminal',
        message: `${wordsOf(error)}; the delete of the namespace "${name}" stopped there, with nothing more removed`,
      });
    }
  }

  // 3. No agent may stand: one that does was deployed since the run began.
  const standing = (await client.entries()).map((agent) => agent.agentId).sort();
  if (standing.length > 0) {
    throw new CernantoError({
      kind: 'terminal',
      message: `${standing.join(', ')} ${standing.length === 1 ? 'was' : 'were'} deployed into the namespace "${name}" while it was being deleted; nothing more was removed: run the delete again to remove ${standing.length === 1 ? 'it' : 'them'} too`,
    });
  }
  for (const setting of settings) {
    await client.configSet(`${setting.place}/${setting.name}`, null);
    line(setting.place, setting.name, 'setting removed');
  }
  for (const login of logins) {
    try {
      await client.authLogout(login.agent, login.name);
      line(login.agent, login.provider, 'login forgotten');
    } catch (error) {
      // An account another hand forgot meanwhile is gone, which is the
      // aim: told by what the plane lists now.
      const held = (await client.auth()).accounts.some(
        (account) => account.agent === login.agent && account.name === login.name,
      );
      if (held) throw error;
    }
  }
  for (const notebook of notebooks) {
    try {
      await client.notebookRemove(notebook.name, notebook.revision);
    } catch (error) {
      // A notebook another hand removed meanwhile is gone, which is the
      // aim; one that was saved since is removed at the revision it is
      // at now, told by what the plane lists and never by the words.
      const held = ownNotebooks(await client.notebooks()).find((one) => one.name === notebook.name);
      if (held === undefined) continue;
      if (held.revision === notebook.revision) throw error;
      await client.notebookRemove(held.name, held.revision);
    }
    line(notebook.name, 'notebook removed');
  }

  for (const file of files) {
    await client.workspaceFileRemove(file.path, file.sha256);
    line(file.path, 'file removed');
  }

  // 4. The name, once the plane holds nothing under it: while the
  // deleted agents are still ending the plane refuses, and is asked again.
  const deadline = clock.now() + ENDING_PATIENCE_MS;
  let waited = false;
  for (;;) {
    try {
      await plane.namespaceDelete(name);
      break;
    } catch (error) {
      // What the plane lists now, before anything else: an ask whose
      // answer was lost may have removed the name.
      const stands = (await plane.namespaces()).some((one) => one.name === name);
      if (!stands) break;
      if (!refusedByThePlane(error)) {
        throw new CernantoError({
          kind: 'terminal',
          message: `${wordsOf(error)}; the plane did not say whether it removed the namespace "${name}", which stands now: run the delete again to remove it`,
        });
      }
      const again = (await client.entries()).map((agent) => agent.agentId).sort();
      if (again.length > 0) {
        throw new CernantoError({
          kind: 'terminal',
          message: `${again.join(', ')} ${again.length === 1 ? 'was' : 'were'} deployed into the namespace "${name}" while it was being deleted; the namespace stands: run the delete again to remove ${again.length === 1 ? 'it' : 'them'} too`,
        });
      }
      // Asked again on the plane's own word that its agents are still
      // ending, and on no other: any other refusal is the answer.
      if (!stillLettingGo(error)) throw error;
      if (clock.now() >= deadline) throw error;
      if (!waited) {
        say(
          agents.length === 0
            ? 'waiting for the plane to let the namespace go...\n'
            : `waiting for ${String(agents.length)} agent${agents.length === 1 ? '' : 's'} to finish ending...\n`,
        );
        waited = true;
      }
      await clock.pause(ENDING_PAUSE_MS);
    }
  }
  say(`namespace "${name}" removed\n`);
}
