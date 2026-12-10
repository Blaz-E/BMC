import { describe, expect, it } from "vitest";
import { advanceWinner } from "../src/lib/bracket";
import { bracketRounds, isBracketFinished, isStageComplete, nextRoundPairs, roundLabel } from "../src/lib/bracket-engine";
import { firstRoundSlots } from "../src/lib/stage-transition";

type M = ReturnType<typeof firstRoundSlots>[number] | {
  round: number; position: number; teamAId: string; teamBId: string; status: "READY" | "DONE"; winnerId: string | null; isBye: boolean;
};
const withIds = (slots: M[]) => slots.map((slot, i) => ({ ...slot, id: `m${i}`, status: slot.status as string }));

/** Mainkan sampai juara; tim A selalu menang. */
function play(fromFormat: string, teams: string[]) {
  const matches = withIds(firstRoundSlots(fromFormat, teams));
  for (let guard = 0; guard < 10; guard++) {
    for (const m of matches) {
      if (m.status === "READY") Object.assign(m, { status: "DONE", winnerId: m.teamAId });
    }
    const next = nextRoundPairs(matches);
    if (next.length === 0) break;
    for (const pair of next) {
      matches.push({ ...pair, id: `m${matches.length}`, status: "READY", winnerId: null, isBye: false });
    }
  }
  return matches;
}

describe("Gugur lanjutan", () => {
  it("4 tim: dua semifinal dulu, final baru ada setelah keduanya selesai", () => {
    const matches = withIds(firstRoundSlots("LEAGUE", ["a", "b", "c", "d"]));
    expect(matches.map((m) => [m.teamAId, m.teamBId])).toEqual([["a", "d"], ["b", "c"]]);
    expect(bracketRounds(matches)).toBe(2);
    expect(roundLabel(1, bracketRounds(matches))).toBe("SEMIFINAL");

    Object.assign(matches[0]!, { status: "DONE", winnerId: "a" });
    expect(nextRoundPairs(matches)).toEqual([]);
    Object.assign(matches[1]!, { status: "DONE", winnerId: "c" });
    expect(isBracketFinished(matches)).toBe(false);
    expect(isStageComplete("SINGLE_ELIMINATION", matches)).toBe(false);
    expect(nextRoundPairs(matches)).toEqual([
      { round: 2, position: 0, teamAId: "a", teamBId: "c", fromA: "m0", fromB: "m1" },
    ]);
  });

  it("2-16 tim dari liga/grup: tidak ada tim hilang, n-1 laga, satu final", () => {
    for (const format of ["LEAGUE", "GROUP"]) {
      for (let n = 2; n <= 16; n++) {
        const teams = Array.from({ length: n }, (_, i) => `t${i}`);
        const matches = play(format, teams);
        const played = matches.filter((m) => !m.isBye);
        expect(new Set(matches.flatMap((m) => [m.teamAId, m.teamBId]).filter(Boolean)).size).toBe(n);
        expect(played).toHaveLength(n - 1);
        expect(matches.filter((m) => m.round === bracketRounds(matches))).toHaveLength(1);
        expect(isBracketFinished(matches)).toBe(true);
      }
    }
  });

  it("koreksi semifinal dengan pemenang sama tidak membuka lagi final", () => {
    const base = { scoreA: 2, scoreB: 0, status: "DONE", nextMatchId: null, nextSlot: null };
    const next = advanceWinner(
      [
        { ...base, id: "s", teamAId: "a", teamBId: "d", winnerId: "a", nextMatchId: "f", nextSlot: "A" },
        { ...base, id: "f", teamAId: "a", teamBId: "c", winnerId: "a" },
      ],
      "s",
      3,
      1
    );
    expect(next[1]!.status).toBe("DONE");
  });
});
