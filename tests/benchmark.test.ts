import { afterAll, describe, expect, it } from "vitest";
import {
  calculateStandings,
  qualificationOdds,
  type StandingMatch,
  type TeamInput,
} from "../src/lib/standings";

const rows: Array<{ skenario: string; tim: number; laga: number; ms: number }> = [];

function ligaPenuh(size: number): { teams: TeamInput[]; matches: StandingMatch[] } {
  const teams = Array.from({ length: size }, (_, index) => ({
    id: `T${index}`,
    rating: 1400 + index * 10,
  }));
  const matches: StandingMatch[] = [];
  for (let home = 0; home < size; home += 1) {
    for (let away = home + 1; away < size; away += 1) {
      matches.push({
        id: `${home}-${away}`,
        teamAId: `T${home}`,
        teamBId: `T${away}`,
        scoreA: (home * 3 + away) % 5,
        scoreB: (home + away * 2) % 5,
      });
    }
  }
  return { teams, matches };
}

describe("benchmark mesin klasemen", () => {
  for (const size of [8, 16, 32, 64]) {
    it(`calculateStandings liga penuh ${size} tim`, () => {
      const input = ligaPenuh(size);
      const started = performance.now();
      const result = calculateStandings(input);
      const elapsed = performance.now() - started;
      rows.push({
        skenario: "calculateStandings",
        tim: size,
        laga: input.matches.length,
        ms: Number(elapsed.toFixed(3)),
      });
      expect(result.standings).toHaveLength(size);
    });
  }

  it("qualificationOdds 16 tim tanpa seri (sisa 10 laga)", () => {
    const input = ligaPenuh(16);
    const played = input.matches.slice(0, -10);
    const remaining = input.matches.slice(-10).map(({ id, teamAId, teamBId }) => ({
      id,
      teamAId,
      teamBId,
    }));
    const started = performance.now();
    const result = qualificationOdds({
      teams: input.teams,
      matches: played,
      remainingMatches: remaining,
      qualifyCount: 4,
      drawProbability: 0,
    });
    const elapsed = performance.now() - started;
    rows.push({
      skenario: "qualificationOdds tanpa seri (10 sisa)",
      tim: 16,
      laga: remaining.length,
      ms: Number(elapsed.toFixed(3)),
    });
    expect(result.method).toBe("EXHAUSTIVE");
    expect(result.scenarios).toBe(2 ** 10);
    expect(result.odds).toHaveLength(16);
  }, 60_000);
});

afterAll(() => console.table(rows));
