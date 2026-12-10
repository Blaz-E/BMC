import { seedOrder } from "./bracket";
import { splitGroups } from "./stage-schedule";
import type { StandingRow } from "./standings";

export type KnockoutPair = { teamAId: string | null; teamBId: string | null };

function nextPowerOfTwo(n: number): number {
  let size = 2;
  while (size < n) size *= 2;
  return size;
}

/** Pasangkan satu pool peringkat ke bagan: 1 vs terakhir, 2 vs kedua-terakhir, sisanya BYE. */
export function standingsToCrossBracket(standings: Pick<StandingRow, "teamId">[]): KnockoutPair[] {
  const ids = standings.map((row) => row.teamId);
  if (ids.length < 2) return [];
  const size = nextPowerOfTwo(ids.length);
  const order = seedOrder(size);
  const slot = order.map((seed) => (seed <= ids.length ? ids[seed - 1]! : null));
  const pairs: KnockoutPair[] = [];
  for (let i = 0; i < slot.length; i += 2) {
    pairs.push({ teamAId: slot[i]!, teamBId: slot[i + 1]! });
  }
  return pairs;
}

/**
 * Pasangan silang antar grup: Juara A vs Runner-up B, Juara B vs Runner-up A.
 * Grup >2 dipasangkan bergilir, sisa 2 grup terakhir memakai pola silang.
 */
export function crossBracketFromGroups(groups: string[][]): KnockoutPair[] {
  const podium = groups.map((teams) => teams.slice(0, 2)).filter((teams) => teams.length > 0);
  if (podium.length === 0) return [];
  if (podium.length === 1) return standingsToCrossBracket((podium[0] ?? []).map((teamId) => ({ teamId })));
  const winners = podium.map((teams) => teams[0]!);
  const runners = podium.map((teams) => teams[1]).filter((id): id is string => Boolean(id));
  const pairs: KnockoutPair[] = [];
  const runnerOrder = [...runners.slice(1), ...runners.slice(0, 1)];
  winners.forEach((winner, index) => {
    pairs.push({ teamAId: winner, teamBId: runnerOrder[index] ?? null });
  });
  const leftover = podium.flatMap((teams) => teams.slice(2));
  if (leftover.length > 1) pairs.push(...standingsToCrossBracket(leftover.map((teamId) => ({ teamId }))));
  return pairs;
}

/** Babak 1 gugur dari peserta lolos (urut peringkat). Lawan BYE langsung lolos. */
export function firstRoundSlots(fromFormat: string, qualified: string[]) {
  if (qualified.length < 2) return [];
  // Silang antar grup hanya memuat 4 tim; selain itu pakai urutan peringkat agar tak ada tim hilang.
  const pairs =
    fromFormat === "GROUP" && qualified.length === 4
      ? crossBracketFromGroups(splitGroups(qualified, 2).map((group) => group.teamIds))
      : standingsToCrossBracket(qualified.map((teamId) => ({ teamId })));
  return pairs.map(({ teamAId, teamBId }, position) => {
    const isBye = !teamAId || !teamBId;
    return {
      teamAId,
      teamBId,
      round: 1,
      position,
      isBye,
      status: isBye ? ("DONE" as const) : ("READY" as const),
      winnerId: isBye ? (teamAId ?? teamBId) : null,
    };
  });
}

/** Pemenang bagan kualifikasi, diurutkan dari juara ke bawah, untuk diisi ke tahap liga/grup final. */
export function bracketToStandings(
  matches: Array<{ winnerId: string | null; round: number; position: number; nextMatchId: string | null }>
): string[] {
  const ranked: string[] = [];
  const seen = new Set<string>();
  const finalsFirst = [...matches].sort((a, b) => b.round - a.round || a.position - b.position);
  for (const match of finalsFirst) {
    if (!match.winnerId || seen.has(match.winnerId)) continue;
    seen.add(match.winnerId);
    ranked.push(match.winnerId);
  }
  return ranked;
}
