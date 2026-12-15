import type { DspSelection } from "./dsp";

type Role = DspSelection["role"];
export type DspDraft = Record<string, Role | "out">;

/** Exclusions live only in the open form. Refreshes can add or remove eligible players. */
export function dspSquad(
  players: { id: string }[],
  saved: DspSelection[],
  draft: DspDraft,
  locked: boolean,
): Record<string, Role> {
  const previous = new Map(saved.map(({ playerId, role }) => [playerId, role]));
  if (locked) return Object.fromEntries(previous);
  const squad: Record<string, Role> = {};
  for (const { id } of players) {
    const role = draft[id] ?? previous.get(id) ?? "substitute";
    if (role !== "out") squad[id] = role;
  }
  return squad;
}

export function dspDraft(players: { id: string }[], squad: Record<string, Role>): DspDraft {
  return Object.fromEntries(players.map(({ id }) => [id, squad[id] ?? "out"]));
}
