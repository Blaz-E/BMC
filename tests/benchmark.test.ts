import { afterAll, describe, expect, it } from "vitest";
import { calculateStandings, type StandingMatch, type TeamInput } from "../src/lib/standings";

const rows: Array<{ tim: number; laga: number; ms: number }> = [];

function ligaPenuh(size: number): { teams: TeamInput[]; matches: StandingMatch[] } {
  const teams = Array.from({ length: size }, (_, index) => ({ id: `T${index}`, rating: 1400 + index * 10 }));
  const matches: StandingMatch[] = [];
  for (let home = 0; home < size; home += 1) {
    for (let away = home + 1; away < size; away += 1) {
      matches.push({ id: `${home}-${away}`, teamAId: `T${home}`, teamBId: `T${away}`, scoreA: (home * 3 + away) % 5, scoreB: (home + away * 2) % 5 });
    }
  }
  return { teams, matches };
}

describe("benchmark klasemen liga penuh", () => {
  for (const size of [8, 16, 32, 64]) {
    it(`${size} tim`, () => {
      const input = ligaPenuh(size);
      const started = performance.now();
      const result = calculateStandings(input);
      const elapsed = performance.now() - started;
      rows.push({ tim: size, laga: input.matches.length, ms: Number(elapsed.toFixed(3)) });
      expect(result.standings).toHaveLength(size);
    });
  }
});

afterAll(() => console.table(rows));
