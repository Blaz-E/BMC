export type ScheduleSlot = {
  teamAId: string;
  teamBId: string;
  round: number;
  position: number;
  groupName?: string;
};

/** Metode lingkaran (circle method). Tim ganjil dapat libur satu laga per ronde. */
export function roundRobinRounds(teamIds: string[]): Array<Array<[string, string]>> {
  if (teamIds.length < 2) return [];
  const list: Array<string | "BYE"> = [...teamIds];
  if (list.length % 2 === 1) list.push("BYE");
  const n = list.length;
  const rounds: Array<Array<[string, string]>> = [];
  for (let r = 0; r < n - 1; r += 1) {
    const pairs: Array<[string, string]> = [];
    for (let i = 0; i < n / 2; i += 1) {
      const a = list[i]!;
      const b = list[n - 1 - i]!;
      if (a !== "BYE" && b !== "BYE") pairs.push([a, b]);
    }
    rounds.push(pairs);
    list.splice(1, 0, list.pop()!);
  }
  return rounds;
}

export function leagueSchedule(teamIds: string[]): ScheduleSlot[] {
  let position = 0;
  return roundRobinRounds(teamIds).flatMap((pairs, index) =>
    pairs.map(([teamAId, teamBId]) => ({ teamAId, teamBId, round: index + 1, position: position++ }))
  );
}

/** Bagi tim ke grup dengan pola snake agar kekuatan tiap grup seimbang. */
export function splitGroups(teamIds: string[], groupCount: number): Array<{ name: string; teamIds: string[] }> {
  const names = ["A", "B", "C", "D", "E", "F", "G", "H"].slice(0, Math.max(1, groupCount));
  const groups = names.map((name) => ({ name, teamIds: [] as string[] }));
  teamIds.forEach((id, index) => {
    const cycle = index % (groups.length * 2);
    const slot = cycle >= groups.length ? groups.length * 2 - 1 - cycle : cycle;
    groups[slot]!.teamIds.push(id);
  });
  return groups;
}

export function groupSchedule(teamIds: string[], groupCount: number): ScheduleSlot[] {
  const groups = splitGroups(teamIds, groupCount);
  const slots: ScheduleSlot[] = [];
  let roundOffset = 0;
  for (const group of groups) {
    const perRound = roundRobinRounds(group.teamIds);
    for (const [index, pairs] of perRound.entries()) {
      for (const [position, [teamAId, teamBId]] of pairs.entries()) {
        slots.push({
          teamAId,
          teamBId,
          round: roundOffset + index + 1,
          position,
          groupName: group.name,
        });
      }
    }
    roundOffset += perRound.length;
  }
  return slots;
}

/**
 * Swiss dijadwalkan sebagai ronde awal round-robin: tidak ada pasangan ulang,
 * dan ronde berikutnya ditambahkan setelah hasil ronde sebelumnya masuk.
 */
export function swissSchedule(teamIds: string[], rounds: number): ScheduleSlot[] {
  const all = roundRobinRounds(teamIds).slice(0, Math.max(1, rounds));
  let position = 0;
  return all.flatMap((pairs, index) =>
    pairs.map(([teamAId, teamBId]) => ({ teamAId, teamBId, round: index + 1, position: position++ }))
  );
}

/** Kelompokkan laga per ronde, urut nomor ronde; urutan laga di dalamnya tetap. */
export function groupByRound<T extends { round: number }>(matches: T[]): Array<[number, T[]]> {
  const rounds = new Map<number, T[]>();
  for (const match of matches) rounds.set(match.round, [...(rounds.get(match.round) ?? []), match]);
  return [...rounds].sort(([a], [b]) => a - b);
}
