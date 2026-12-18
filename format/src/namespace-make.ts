// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// THE NAMESPACE A CLONE GOES INTO. A CLIENT MAKES IT, with the
// operations a person already has, as a client removes one: the git
// agent refuses a namespace that the plane does not have, so the one
// command that brings a repository into a namespace first asks the
// plane for its namespaces, and makes the one it names where none
// stands under that name. The step is here once, for the cli's verb
// and a notebook's cell alike. A namespace is its name and nothing
// more, so one that was made for a clone that then failed is left: the
// same command said again finds it.

/** What the making of a namespace speaks to: the plane's namespaces. */
export interface NamespaceMakePlane {
  namespaces(): Promise<readonly { name: string }[]>;
  namespaceCreate(name: string): Promise<unknown>;
}

/**
 * Makes a namespace where the plane has none of that name. One that
 * another hand made between the listing and the making is there, which
 * is the aim: it is told by what the plane lists then, and never by a
 * refusal's words.
 *
 * @param plane - The plane's namespaces.
 * @param name - The namespace.
 * @returns `made`, true where this call made it.
 * @example await ensureNamespace(plane, 'examples'); // => { made: true }
 */
export async function ensureNamespace(
  plane: NamespaceMakePlane,
  name: string,
): Promise<{ made: boolean }> {
  const stands = async (): Promise<boolean> =>
    (await plane.namespaces()).some((one) => one.name === name);
  if (await stands()) return { made: false };
  try {
    await plane.namespaceCreate(name);
  } catch (error) {
    if (await stands()) return { made: false };
    throw error;
  }
  return { made: true };
}
