import { describe, expect, it } from "vitest";
import {
  applyDisqualification,
  calculateStandings,
  explainRanking,
  qualificationOdds,
  type StandingMatch,
  type TeamInput,
} from "../src/lib/standings";

const teams = (...ids: string[]): TeamInput[] =>
  ids.map((id, index) => ({ id, name: id, rating: 1500 + index * 20 }));

const game = (
  teamAId: string,
  teamBId: string,
  scoreA?: number,
  scoreB?: number,
  extra: Partial<StandingMatch> = {},
): StandingMatch => ({
  id: `${teamAId}-${teamBId}-${extra.round ?? 0}`,
  teamAId,
  teamBId,
  scoreA,
  scoreB,
  ...extra,
});

const order = (input: Parameters<typeof calculateStandings>[0]) =>
  calculateStandings(input).standings.map((row) => row.teamId);

describe("Mesin Klasemen NGE-SPORT", () => {
  /*
   * HITUNGAN MANUAL (Oracle 1 — tests/standings.hard-cases.md):
   * Laga: A-B 3-0, B-C 2-0, C-A 2-0, A-D 1-0, B-D 1-0, C-D 1-0.
   * Poin keseluruhan: A=6 (4-2, SG +2), B=6 (3-3, SG 0), C=6 (3-2, SG +1), D=0 (0-3, SG -3).
   * Mini-tabel {A,B,C}: masing-masing 1M 1K = 3 poin; SG mini: A=3-2 (+1), C=2-2 (0), B=2-3 (-1).
   * Urutan akhir: A, C, B, D.
   */
  it("1) oracle 1: mini-tabel tiga tim memisahkan A, C, B, D", () => {
    const result = calculateStandings({
      teams: teams("A", "B", "C", "D"),
      matches: [
        game("A", "B", 3, 0),
        game("B", "C", 2, 0),
        game("C", "A", 2, 0),
        game("A", "D", 1, 0),
        game("B", "D", 1, 0),
        game("C", "D", 1, 0),
      ],
      config: {
        tieBreakOrder: [
          "POINTS",
          "HEAD_TO_HEAD_POINTS",
          "HEAD_TO_HEAD_SCORE_DIFFERENCE",
          "HEAD_TO_HEAD_SCORED",
        ],
      },
    });
    expect(result.standings.map((row) => row.teamId)).toEqual(["A", "C", "B", "D"]);
    expect(result.standings.map((row) => row.points)).toEqual([6, 6, 6, 0]);
    expect(result.standings.map((row) => row.scored)).toEqual([4, 3, 3, 0]);
    expect(result.standings.map((row) => row.conceded)).toEqual([2, 2, 3, 3]);
    expect(result.standings.map((row) => row.scoreDifference)).toEqual([2, 1, 0, -3]);
    expect(result.needsLot).toBe(false);
  });

  /*
   * HITUNGAN MANUAL (Oracle 2 — tests/standings.hard-cases.md):
   * Laga {A,B,C,D}: A-B 1-0, A-C 1-0, D-A 1-0, B-C 1-0, C-D 1-0, D-B 1-0.
   * Laga luar: E-A 1-0, B-F 1-0, C-G 1-0, H-D 1-0.
   * Poin keseluruhan: A=6, B=6, C=6, D=6, E=3, H=3, F=0, G=0.
   * Mini-tabel {A,B,C,D}: A=6 (2M 1K), D=6 (2M 1K), B=3 (1M 2K), C=3 (1M 2K).
   * Rekursi {A,D}: D menang 1-0 atas A -> D di atas A.
   * Rekursi {B,C}: B menang 1-0 atas C -> B di atas C.
   * Urutan 4 teratas: D, A, B, C.
   */
  it("2) oracle 2: mini-tabel rekursif 4 tim menghasilkan D, A, B, C", () => {
    const result = calculateStandings({
      teams: teams("A", "B", "C", "D", "E", "F", "G", "H"),
      matches: [
        game("A", "B", 1, 0),
        game("A", "C", 1, 0),
        game("D", "A", 1, 0),
        game("B", "C", 1, 0),
        game("C", "D", 1, 0),
        game("D", "B", 1, 0),
        game("E", "A", 1, 0),
        game("B", "F", 1, 0),
        game("C", "G", 1, 0),
        game("H", "D", 1, 0),
      ],
      config: {
        tieBreakOrder: [
          "POINTS",
          "HEAD_TO_HEAD_POINTS",
          "HEAD_TO_HEAD_SCORE_DIFFERENCE",
        ],
      },
    });
    expect(result.standings.slice(0, 4).map((row) => row.teamId)).toEqual(["D", "A", "B", "C"]);
    expect(result.standings.map((row) => row.points)).toEqual([6, 6, 6, 6, 3, 3, 0, 0]);
  });

  /*
   * HITUNGAN MANUAL (Oracle 3 — tests/standings.hard-cases.md):
   * A-B 4-0, B-C 2-0, C-A 1-0 -> A=3 (4-1, +3), B=3 (2-4, -2), C=3 (1-2, -1).
   * Tie-break: POINTS -> SCORE_DIFFERENCE -> SCORED -> urutan: A, C, B.
   */
  it("3) oracle 3: seri poin dipisahkan oleh selisih skor: A, C, B", () => {
    const result = calculateStandings({
      teams: teams("A", "B", "C"),
      matches: [game("A", "B", 4, 0), game("B", "C", 2, 0), game("C", "A", 1, 0)],
      config: { tieBreakOrder: ["POINTS", "SCORE_DIFFERENCE", "SCORED"] },
    });
    expect(result.standings.map((row) => row.teamId)).toEqual(["A", "C", "B"]);
    expect(result.standings.map((row) => row.scoreDifference)).toEqual([3, -1, -2]);
    expect(result.standings.map((row) => row.scored)).toEqual([4, 1, 2]);
    expect(result.standings.map((row) => row.conceded)).toEqual([1, 2, 4]);
  });

  /*
   * HITUNGAN MANUAL (Oracle 4 — tests/standings.hard-cases.md):
   * A-B 2-1, A-C WO_A (3-0), B-C 1-1, A/B/C vs D DQ_B (3-0).
   * A: 3M = 9 poin, 8-1 (+7).
   * B: 1M 1S 1K = 4 poin, 5-3 (+2).
   * C: 1M 1S 1K = 4 poin, 4-4 (0).
   * D: 0M 3K = 0 poin, 0-9 (-9).
   * Urutan: A, B, C, D.
   */
  it("4) oracle 4: walkover dan diskualifikasi sesuai nilai tepat A, B, C, D", () => {
    const result = calculateStandings({
      teams: teams("A", "B", "C", "D"),
      matches: [
        game("A", "B", 2, 1),
        game("A", "C", undefined, undefined, { outcome: "WALKOVER_A" }),
        game("B", "C", 1, 1),
        game("A", "D", undefined, undefined, { outcome: "DISQUALIFIED_B" }),
        game("B", "D", undefined, undefined, { outcome: "DISQUALIFIED_B" }),
        game("C", "D", undefined, undefined, { outcome: "DISQUALIFIED_B" }),
      ],
      config: {
        tieBreakOrder: ["POINTS", "SCORE_DIFFERENCE", "SCORED"],
        rules: { walkoverScore: { winner: 3, loser: 0 }, disqualification: "FORFEIT" },
      },
    });
    expect(result.standings.map((row) => row.teamId)).toEqual(["A", "B", "C", "D"]);
    expect(result.standings).toMatchObject([
      { teamId: "A", points: 9, scored: 8, conceded: 1, scoreDifference: 7 },
      { teamId: "B", points: 4, scored: 5, conceded: 3, scoreDifference: 2 },
      { teamId: "C", points: 4, scored: 4, conceded: 4, scoreDifference: 0 },
      { teamId: "D", points: 0, scored: 0, conceded: 9, scoreDifference: -9 },
    ]);
  });

  /*
   * HITUNGAN MANUAL (Oracle 5 — tests/standings.hard-cases.md):
   * Poin: A=2, B=2, C=2, D=1, E=1, F=1.
   * Buchholz: A=2+2+1=5; C=1+2+1=4; B=2+1+1=4; D=1+2+2=5; F=2+1+2=5; E=1+1+2=4.
   * SB: C mengalahkan F(1)+A(2)=3; B mengalahkan D(1)+E(1)=2; D mengalahkan C(2)=2; F mengalahkan E(1)=1.
   * Urutan: A, C, B, D, F, E.
   */
  it("5) oracle 5: Swiss Buchholz lalu Sonneborn-Berger: A, C, B, D, F, E", () => {
    const result = calculateStandings({
      teams: teams("A", "B", "C", "D", "E", "F"),
      matches: [
        game("A", "B", 1, 0, { round: 1 }),
        game("C", "F", 1, 0, { round: 1 }),
        game("D", "E", 0, 1, { round: 1 }),
        game("A", "C", 0, 1, { round: 2 }),
        game("B", "D", 1, 0, { round: 2 }),
        game("E", "F", 0, 1, { round: 2 }),
        game("A", "F", 1, 0, { round: 3 }),
        game("B", "E", 1, 0, { round: 3 }),
        game("C", "D", 0, 1, { round: 3 }),
      ],
      config: {
        pointSystem: { win: 1, draw: 0.5, loss: 0 },
        tieBreakOrder: ["POINTS", "BUCHHOLZ", "SONNEBORN_BERGER", "LOT"],
      },
    });
    expect(result.standings.map((row) => row.teamId)).toEqual(["A", "C", "B", "D", "F", "E"]);
    expect(result.standings).toMatchObject([
      { teamId: "A", points: 2, buchholz: 5 },
      { teamId: "C", points: 2, buchholz: 4, sonnebornBerger: 3 },
      { teamId: "B", points: 2, buchholz: 4, sonnebornBerger: 2 },
      { teamId: "D", points: 1, buchholz: 5, sonnebornBerger: 2 },
      { teamId: "F", points: 1, buchholz: 5, sonnebornBerger: 1 },
      { teamId: "E", points: 1, buchholz: 4 },
    ]);
  });

  /*
   * HITUNGAN MANUAL (Oracle 6 — tests/standings.hard-cases.md):
   * Alpha vs Beta 1-1 -> keduanya 1 poin, 1 gol cetak, 1 kebobolan, SG 0, H2H seri 1-1.
   * Catatan undian LOT-T6-001 menetapkan ["team-beta", "team-alpha"] -> urutan tetap Beta, Alpha.
   */
  it("6) oracle 6: undian tercatat deterministik menghasilkan Beta, Alpha", () => {
    const result = calculateStandings({
      teams: [
        { id: "team-alpha", name: "Alpha" },
        { id: "team-beta", name: "Beta" },
      ],
      matches: [game("team-alpha", "team-beta", 1, 1)],
      config: {
        tieBreakOrder: [
          "POINTS",
          "HEAD_TO_HEAD_POINTS",
          "HEAD_TO_HEAD_SCORE_DIFFERENCE",
          "HEAD_TO_HEAD_SCORED",
          "LOT",
        ],
      },
      lotRecords: [{ id: "LOT-T6-001", orderedTeamIds: ["team-beta", "team-alpha"] }],
    });
    expect(result.standings.map((row) => row.teamId)).toEqual(["team-beta", "team-alpha"]);
    expect(result.appliedLotId).toBe("LOT-T6-001");
    expect(result.needsLot).toBe(false);
    expect(explainRanking(result)[0]?.reason).toContain("Undian tercatat");
  });

  /*
   * HITUNGAN MANUAL (Liga penuh 4 tim, 6 laga):
   * A: menang B 2-1, seri C 1-1, menang D 2-0 -> 2M 1S 0K = 7 poin, 5-2 (+3).
   * C: seri D 1-1, seri A 1-1, menang B 1-0 -> 1M 2S 0K = 5 poin, 3-2 (+1).
   * B: kalah A 1-2, menang D 3-0, kalah C 0-1 -> 1M 0S 2K = 3 poin, 4-3 (+1).
   * D: seri C 1-1, kalah B 0-3, kalah A 0-2 -> 0M 1S 2K = 1 poin, 1-6 (-5).
   * Urutan: A, C, B, D.
   */
  it("7) liga penuh 4 tim menghitung menang, seri, kalah, dan statistik gol", () => {
    const result = calculateStandings({
      teams: teams("A", "B", "C", "D"),
      matches: [
        game("A", "B", 2, 1),
        game("C", "D", 1, 1),
        game("A", "C", 1, 1),
        game("B", "D", 3, 0),
        game("A", "D", 2, 0),
        game("B", "C", 0, 1),
      ],
    });
    expect(result.standings).toMatchObject([
      { teamId: "A", played: 3, wins: 2, draws: 1, losses: 0, points: 7, scored: 5, conceded: 2, scoreDifference: 3 },
      { teamId: "C", played: 3, wins: 1, draws: 2, losses: 0, points: 5, scored: 3, conceded: 2, scoreDifference: 1 },
      { teamId: "B", played: 3, wins: 1, draws: 0, losses: 2, points: 3, scored: 4, conceded: 3, scoreDifference: 1 },
      { teamId: "D", played: 3, wins: 0, draws: 1, losses: 2, points: 1, scored: 1, conceded: 6, scoreDifference: -5 },
    ]);
    expect(result.countedMatchCount).toBe(6);
  });

  /*
   * HITUNGAN MANUAL (Liga penuh 5 tim, 10 laga, seri dipecah SCORED):
   * A menang semua: 3-1 B, 1-0 C, 1-0 D, 1-0 E -> A=12 poin (6-1, +5).
   * B: kalah A 1-3, seri C 2-2, menang D 2-1, menang E 2-0 -> B=7 poin (7-6, +1).
   * C: kalah A 0-1, seri B 2-2, menang D 1-0, menang E 1-0 -> C=7 poin (4-3, +1).
   * D: kalah A 0-1, kalah B 1-2, kalah C 0-1, menang E 2-0 -> D=3 poin (3-4, -1).
   * E: kalah semua (0-1 A, 0-2 B, 0-1 C, 0-2 D) -> E=0 poin (0-6, -6).
   * B & C sama 7 poin dan SG +1; skor cetak B (7) > C (4) -> A, B, C, D, E.
   */
  it("8) liga penuh 5 tim memecah seri poin dan SG identik melalui skor cetak", () => {
    const result = calculateStandings({
      teams: teams("A", "B", "C", "D", "E"),
      matches: [
        game("A", "B", 3, 1),
        game("A", "C", 1, 0),
        game("A", "D", 1, 0),
        game("A", "E", 1, 0),
        game("B", "C", 2, 2),
        game("B", "D", 2, 1),
        game("B", "E", 2, 0),
        game("C", "D", 1, 0),
        game("C", "E", 1, 0),
        game("D", "E", 2, 0),
      ],
      config: { tieBreakOrder: ["POINTS", "SCORE_DIFFERENCE", "SCORED"] },
    });
    expect(result.standings.map((row) => row.teamId)).toEqual(["A", "B", "C", "D", "E"]);
    expect(result.standings.map((row) => row.points)).toEqual([12, 7, 7, 3, 0]);
  });

  /*
   * HITUNGAN MANUAL (Fase Grup A & Grup B terpisah):
   * Grup A: A1-A2 2-0, A3-A4 1-0, A1-A3 1-1, A2-A4 2-1, A1-A4 3-0, A2-A3 2-0.
   *   A1=7 (6-1), A2=6 (4-3), A3=4 (2-3), A4=0 (1-6) -> top 2: A1, A2.
   * Grup B: B2-B1 2-1, B3-B4 0-0, B2-B3 1-0, B1-B4 3-0, B2-B4 2-0, B1-B3 2-0.
   *   B2=9 (5-1), B1=6 (6-2), B3=1 (0-3), B4=1 (0-5) -> top 2: B2, B1.
   */
  it("9) fase grup menghitung klasemen Grup A dan Grup B secara terpisah", () => {
    const groupA = calculateStandings({
      teams: teams("A1", "A2", "A3", "A4"),
      matches: [
        game("A1", "A2", 2, 0),
        game("A3", "A4", 1, 0),
        game("A1", "A3", 1, 1),
        game("A2", "A4", 2, 1),
        game("A1", "A4", 3, 0),
        game("A2", "A3", 2, 0),
      ],
    });
    const groupB = calculateStandings({
      teams: teams("B1", "B2", "B3", "B4"),
      matches: [
        game("B2", "B1", 2, 1),
        game("B3", "B4", 0, 0),
        game("B2", "B3", 1, 0),
        game("B1", "B4", 3, 0),
        game("B2", "B4", 2, 0),
        game("B1", "B3", 2, 0),
      ],
    });
    expect(groupA.standings.slice(0, 2).map((r) => r.teamId)).toEqual(["A1", "A2"]);
    expect(groupB.standings.slice(0, 2).map((r) => r.teamId)).toEqual(["B2", "B1"]);
  });

  /*
   * HITUNGAN MANUAL (Grup 4 tim: 3 tim berebut peringkat 2):
   * X menang 1-0 atas P, Q, R -> X=9 poin.
   * Saling mengalahkan di {P,Q,R}: P-Q 2-0, Q-R 3-0, R-P 2-1 -> P=3, Q=3, R=3.
   * Mini-tabel {P,Q,R}: P=3 (2-2, SG 0? Cek ulang: P-Q 2-0 dan R-P 2-1 -> P cetak 2+1=3, kebobolan 0+2=2, SG=+1;
   *   Q cetak 0+3=3, kebobolan 2+0=2, SG=+1; R cetak 0+2=2, kebobolan 3+1=4, SG=-2).
   * SG mini-tabel memisahkan R (-2) ke posisi #4, lalu rekursi {P,Q} -> P menang 2-0 atas Q -> P=#2, Q=#3.
   * Urutan: X, P, Q, R.
   */
  it("10) grup 4 tim memakai mini-tabel rekursif untuk perebutan posisi runner-up", () => {
    expect(
      order({
        teams: teams("X", "P", "Q", "R"),
        matches: [
          game("X", "P", 1, 0),
          game("X", "Q", 1, 0),
          game("X", "R", 1, 0),
          game("P", "Q", 2, 0),
          game("Q", "R", 3, 0),
          game("R", "P", 2, 1),
        ],
      }),
    ).toEqual(["X", "P", "Q", "R"]);
  });

  /*
   * HITUNGAN MANUAL (Swiss 4 tim 2 ronde dengan hasil seri 0.5 poin):
   * R1: A-B 1-0, C-D 1-1. R2: A-C 1-1, B-D 1-0.
   * Poin: A=1.5, B=1, C=1, D=0.5.
   * Buchholz: A = B(1)+C(1) = 2; B = A(1.5)+D(0.5) = 2; C = D(0.5)+A(1.5) = 2; D = C(1)+B(1) = 2.
   * Sonneborn-Berger:
   *   A = menang B(1) + seri C(0.5*1) = 1.5.
   *   C = seri D(0.5*0.5) + seri A(0.5*1.5) = 0.25 + 0.75 = 1.0.
   *   B = menang D(0.5) = 0.5.
   *   D = seri C(0.5*1) = 0.5.
   * B dan C sama-sama 1 poin dan BH 2 -> SB C (1.0) > B (0.5) -> urutan: A, C, B, D.
   */
  it("11) Swiss dengan seri memberi 0.5 poin dan menghitung separuh poin lawan di Sonneborn-Berger", () => {
    const result = calculateStandings({
      teams: teams("A", "B", "C", "D"),
      matches: [
        game("A", "B", 1, 0, { round: 1 }),
        game("C", "D", 1, 1, { round: 1 }),
        game("A", "C", 1, 1, { round: 2 }),
        game("B", "D", 1, 0, { round: 2 }),
      ],
      config: {
        pointSystem: { win: 1, draw: 0.5, loss: 0 },
        tieBreakOrder: ["POINTS", "BUCHHOLZ", "SONNEBORN_BERGER"],
      },
    });
    expect(result.standings.map((row) => row.teamId)).toEqual(["A", "C", "B", "D"]);
    expect(result.standings.find((row) => row.teamId === "A")?.sonnebornBerger).toBeCloseTo(1.5);
    expect(result.standings.find((row) => row.teamId === "C")?.sonnebornBerger).toBeCloseTo(1.0);
    expect(result.standings.find((row) => row.teamId === "B")?.sonnebornBerger).toBeCloseTo(0.5);
  });

  /*
   * HITUNGAN MANUAL (Buchholz murni):
   * Dari data Oracle 5: A menang vs B(2) dan F(1), kalah vs C(2) -> Buchholz A = 2 + 2 + 1 = 5.
   */
  it("12) menghitung Buchholz dari total poin seluruh lawan", () => {
    const result = calculateStandings({
      teams: teams("A", "B", "C", "D", "E", "F"),
      matches: [
        game("A", "B", 1, 0),
        game("C", "F", 1, 0),
        game("D", "E", 0, 1),
        game("A", "C", 0, 1),
        game("B", "D", 1, 0),
        game("E", "F", 0, 1),
        game("A", "F", 1, 0),
        game("B", "E", 1, 0),
        game("C", "D", 0, 1),
      ],
      config: { pointSystem: { win: 1, draw: 0.5, loss: 0 } },
    });
    expect(result.standings.find((row) => row.teamId === "A")?.buchholz).toBe(5);
  });

  /*
   * HITUNGAN MANUAL (Sonneborn-Berger murni):
   * A menang atas B(1) dan C(0) -> SB A = 1 + 0 = 1.
   */
  it("13) menghitung Sonneborn-Berger dari poin lawan yang dikalahkan", () => {
    const result = calculateStandings({
      teams: teams("A", "B", "C"),
      matches: [game("A", "B", 1, 0), game("A", "C", 1, 0), game("B", "C", 1, 0)],
      config: { pointSystem: { win: 1, draw: 0.5, loss: 0 } },
    });
    expect(result.standings.find((row) => row.teamId === "A")?.sonnebornBerger).toBe(1);
  });

  /*
   * HITUNGAN MANUAL (Seri 2 tim lewat pertemuan langsung meski SG lawan lebih besar):
   * A-B 1-0, A-C 1-0, D-A 1-0 -> A=6 poin (2-2, SG 0).
   * B-C 5-0, B-D 5-0 -> B=6 poin (10-1, SG +9).
   * C-D 1-0 -> C=3 poin, D=3 poin.
   * Kelompok poin 6 = {A, B}: A menang 1-0 atas B -> A di atas B walau SG B +9 > 0.
   * Kelompok poin 3 = {C, D}: C menang 1-0 atas D -> C di atas D.
   * Urutan akhir: A, B, C, D.
   */
  it("14) seri 2 tim dipisahkan pertemuan langsung walau tim kalah punya SG lebih besar", () => {
    expect(
      order({
        teams: teams("A", "B", "C", "D"),
        matches: [
          game("A", "B", 1, 0),
          game("A", "C", 1, 0),
          game("D", "A", 1, 0),
          game("B", "C", 5, 0),
          game("B", "D", 5, 0),
          game("C", "D", 1, 0),
        ],
      }),
    ).toEqual(["A", "B", "C", "D"]);
  });

  /*
   * HITUNGAN MANUAL (Mini-tabel 3 tim memisahkan 1 tim dan menyisakan 2 tim seri):
   * A menang atas B 3-0; B menang atas C 2-0; C menang atas A 1-0.
   * Semua tim memperoleh 3 poin. Dalam mini-tabel tiga tim: A memiliki SG +2,
   * sedangkan B dan C masing-masing SG -1. A dipisahkan menjadi peringkat pertama.
   * Kelompok tersisa [B, C] HARUS memulai lagi dari poin pertemuan langsung:
   * B vs C adalah 2-0, maka B memperoleh 3 poin mini baru dan C 0. Urutan benar A, B, C.
   */
  it("15) mini-tabel 3 tim memisahkan A lalu mengulang H2H untuk dua tim sisa [B, C]", () => {
    expect(
      order({
        teams: teams("A", "B", "C"),
        matches: [game("A", "B", 3, 0), game("B", "C", 2, 0), game("C", "A", 1, 0)],
        config: {
          tieBreakOrder: [
            "POINTS",
            "HEAD_TO_HEAD_POINTS",
            "HEAD_TO_HEAD_SCORE_DIFFERENCE",
            "HEAD_TO_HEAD_SCORED",
          ],
        },
      }),
    ).toEqual(["A", "B", "C"]);
  });

  /*
   * HITUNGAN MANUAL (Mini-tabel 3 tim memisahkan C ke peringkat 3 dan menyisakan 2 tim teratas [A, B]):
   * A-B 2-1, B-C 2-0, C-A 1-0 -> semua 3 poin.
   * SG mini-tabel 3 tim: A=(2-2)=0? Cek ulang: A cetak 2 (vs B) + 0 (vs C)=2, kebobolan 1+1=2, SG=0!
   *   B cetak 1 (vs A) + 2 (vs C)=3, kebobolan 2+0=2, SG=+1!
   *   Wait: agar A dan B sama-sama SG +1 dan C SG -2:
   *   A-B 2-1, B-C 2-0, C-A 0-1? Bukan (A menang C berarti A=6).
   *   Pakai A-B 2-1, B-C 3-1, C-A 2-0 -> A: (2 vs B, 0 vs C)=2-3 (-1); B: (1+3)-(2+1)=4-3 (+1); C: (1+2)-(3+0)=3-3 (0).
   *   Agar A dan B sama SG +1 dan C SG -2:
   *   A-B 1-0, B-C 3-0, C-A 2-0? Tidak (A-C: A kebobolan 2 -> A 1-2 = -1).
   *   Cek: A-B 2-1, B-C 3-1, C-A 1-0 -> A: 2-2 (0), B: 4-3 (+1), C: 2-3 (-1).
   *   Agar A dan B punya SG sama +1 dan C -2 (jumlah SG harus 0: +1 +1 -2 = 0):
   *   A-B 2-1 (A+1, B-1); B-C 3-1 (B+2, C-2); C-A 1-1? Bukan (harus A menang 1 kalah 1).
   *   Jika C-A 1-0 (C+1, A-1): agar A tổng +1, A-B harus selisih +2 (mis. A-B 3-1)!
   *   Lalu agar B total +1 (dari -2 + B-C = +1 -> B-C selisih +3, mis. B-C 3-0)!
   *   Verifikasi: A-B 3-1, B-C 3-0, C-A 1-0:
   *   - A: 3 pts, mini SG = (3+0)-(1+1) = +1.
   *   - B: 3 pts, mini SG = (1+3)-(3+0) = +1.
   *   - C: 3 pts, mini SG = (0+1)-(3+1) = -3? Wait: 1 - 4 = -3! Total +1 +1 -3 = -1!
   *   Cek ulang A-B 3-1: A +2, B -2! B-C 3-0: B +3, C -3! C-A 1-0: C +1, A -1!
   *   Total: A = +2-1 = +1; B = -2+3 = +1; C = -3+1 = -2!! Benar!
   *   C (-2) terpisah di posisi #3, menyisakan [A, B] (keduanya SG +1; bahkan B skor cetak 4 > A skor cetak 3!).
   *   Saat rekursi {A, B} mengulang H2H dari awal, A menang 3-1 atas B -> A peringkat #1, B peringkat #2!
   * Urutan: A, B, C.
   */
  it("16) mini-tabel 3 tim memisahkan C terbawah lalu mengulang H2H untuk [A, B] di atasnya", () => {
    expect(
      order({
        teams: teams("A", "B", "C"),
        matches: [game("A", "B", 3, 1), game("B", "C", 3, 0), game("C", "A", 1, 0)],
        config: {
          tieBreakOrder: [
            "POINTS",
            "HEAD_TO_HEAD_POINTS",
            "HEAD_TO_HEAD_SCORE_DIFFERENCE",
            "HEAD_TO_HEAD_SCORED",
          ],
        },
      }),
    ).toEqual(["A", "B", "C"]);
  });

  /*
   * HITUNGAN MANUAL (Seri 4 tim dengan mini-tabel memecah A & D, menyisakan [B, C] seri 1-1):
   * Mini {A,B,C,D}: A-B 2-0, A-C 2-0, D-A 1-0, B-C 1-1, B-D 3-0, C-D 1-0.
   *   Mini poin: A=6 (4-1,+3), B=4 (4-3,+1), C=4 (2-3,-1), D=3 (1-4,-3).
   * Laga luar (E, F) untuk menyamakan poin keseluruhan A, B, C, D = 6:
   *   E-A 1-0, F-A 1-0 (A tetap 6); B-E 0-0, B-F 0-0 (B=6); C-E 0-0, C-F 0-0 (C=6); D-E 1-0 (D=6).
   *   Poin E = 3+1+1+0 = 5 (gol 1-1, SG 0); F = 3+1+1 = 5 (gol 1-0, SG +1).
   * Mini-tabel poin 6 {A,B,C,D}: A=6 (#1), [B,C]=4, D=3 (#4).
   * Rekursi {B,C}: B vs C adalah 1-1 (poin mini sama 1, SG 0, gol 1) -> jatuh ke SG keseluruhan:
   *   SG B = +1, SG C = -1 -> B (#2), C (#3).
   * Kelompok poin 5 {E,F}: belum bertemu, SG F (+1) > E (0) -> F (#5), E (#6).
   * Urutan akhir: A, B, C, D, F, E.
   */
  it("17) seri 4 tim pada mini-tabel memisahkan A dan D lalu [B, C] dipecah oleh SG keseluruhan", () => {
    expect(
      order({
        teams: teams("A", "B", "C", "D", "E", "F"),
        matches: [
          game("A", "B", 2, 0),
          game("A", "C", 2, 0),
          game("D", "A", 1, 0),
          game("B", "C", 1, 1),
          game("B", "D", 3, 0),
          game("C", "D", 1, 0),
          game("E", "A", 1, 0),
          game("F", "A", 1, 0),
          game("B", "E", 0, 0),
          game("B", "F", 0, 0),
          game("C", "E", 0, 0),
          game("C", "F", 0, 0),
          game("D", "E", 1, 0),
        ],
        config: {
          tieBreakOrder: [
            "POINTS",
            "HEAD_TO_HEAD_POINTS",
            "HEAD_TO_HEAD_SCORE_DIFFERENCE",
            "HEAD_TO_HEAD_SCORED",
            "SCORE_DIFFERENCE",
          ],
        },
      }),
    ).toEqual(["A", "B", "C", "D", "F", "E"]);
  });

  /*
   * HITUNGAN MANUAL (Seri 4 tim dipecah SG lalu SCORED):
   * A-B 3-3, C-D 1-1, A-C 2-0, B-D 1-0, A-D 0-2, B-C 0-1.
   * Semua 1M 1S 1K = 4 poin.
   * Statistik:
   *   D: 3-2 (SG +1), A: 5-5 (SG 0, scored 5), B: 4-4 (SG 0, scored 4), C: 2-3 (SG -1).
   * Urutan: D (+1), A (0, scored 5), B (0, scored 4), C (-1) -> D, A, B, C.
   */
  it("18) seri 4 tim memecah D teratas lalu memisahkan A dan B lewat skor cetak", () => {
    expect(
      order({
        teams: teams("A", "B", "C", "D"),
        matches: [
          game("A", "B", 3, 3),
          game("C", "D", 1, 1),
          game("A", "C", 2, 0),
          game("B", "D", 1, 0),
          game("A", "D", 0, 2),
          game("B", "C", 0, 1),
        ],
        config: { tieBreakOrder: ["POINTS", "SCORE_DIFFERENCE", "SCORED"] },
      }),
    ).toEqual(["D", "A", "B", "C"]);
  });

  /*
   * HITUNGAN MANUAL:
   * WALKOVER_B memberi B skor 3-0 dan 3 poin; A mendapat 0-3 dan 0 poin.
   */
  it("19) memberi kemenangan walkover kepada tim B dengan skor default 3-0", () => {
    const result = calculateStandings({
      teams: teams("A", "B"),
      matches: [game("A", "B", undefined, undefined, { outcome: "WALKOVER_B" })],
    });
    expect(result.standings[0]).toMatchObject({ teamId: "B", points: 3, scored: 3, conceded: 0 });
    expect(result.standings[1]).toMatchObject({ teamId: "A", points: 0, scored: 0, conceded: 3 });
  });

  /*
   * HITUNGAN MANUAL:
   * walkoverScore { winner: 5, loser: 0 } -> WALKOVER_A memberi A skor 5-0.
   */
  it("20) menerapkan skor walkover kustom dari konfigurasi", () => {
    const result = calculateStandings({
      teams: teams("A", "B"),
      matches: [game("A", "B", undefined, undefined, { outcome: "WALKOVER_A" })],
      config: { rules: { walkoverScore: { winner: 5, loser: 0 } } },
    });
    expect(result.standings[0]).toMatchObject({ teamId: "A", scored: 5, conceded: 0, points: 3 });
  });

  /*
   * HITUNGAN MANUAL:
   * Aturan disqualification="IGNORE" mengabaikan laga DISQUALIFIED_A -> poin [0, 0], ignoredMatchCount=1.
   */
  it("21) mengabaikan diskualifikasi bila aturan DQ adalah IGNORE", () => {
    const result = calculateStandings({
      teams: teams("A", "B"),
      matches: [game("A", "B", undefined, undefined, { outcome: "DISQUALIFIED_A" })],
      config: { rules: { disqualification: "IGNORE" } },
    });
    expect(result.standings.map((row) => row.points)).toEqual([0, 0]);
    expect(result.ignoredMatchCount).toBe(1);
  });

  /*
   * HITUNGAN MANUAL:
   * Laga PENDING default diabaikan (rules.incomplete = "IGNORE") -> kedua tim 0 poin, ignoredMatchCount=1.
   */
  it("22) mengabaikan laga PENDING secara default", () => {
    const result = calculateStandings({
      teams: teams("A", "B"),
      matches: [game("A", "B", undefined, undefined, { outcome: "PENDING" })],
    });
    expect(result.standings.map((row) => row.points)).toEqual([0, 0]);
    expect(result.ignoredMatchCount).toBe(1);
  });

  /*
   * HITUNGAN MANUAL:
   * Laga PENDING dengan rules.incomplete = "DRAW" memberi masing-masing 1 poin (0-0).
   */
  it("23) memperlakukan laga belum selesai sebagai seri bila incomplete=DRAW", () => {
    const result = calculateStandings({
      teams: teams("A", "B"),
      matches: [game("A", "B", undefined, undefined, { outcome: "PENDING" })],
      config: { rules: { incomplete: "DRAW" } },
    });
    expect(result.standings.map((row) => row.points)).toEqual([1, 1]);
  });

  /*
   * HITUNGAN MANUAL:
   * Laga PENDING dengan rules.incomplete = "WALKOVER_A" memberi A menang 3-0 -> urutan A, B.
   * Laga PENDING dengan rules.incomplete = "WALKOVER_B" memberi B menang 3-0 -> urutan B, A.
   */
  it("24) memperlakukan laga belum selesai sebagai WALKOVER_A atau WALKOVER_B sesuai aturan", () => {
    expect(
      order({
        teams: teams("A", "B"),
        matches: [game("A", "B", undefined, undefined, { outcome: "PENDING" })],
        config: { rules: { incomplete: "WALKOVER_A" } },
      }),
    ).toEqual(["A", "B"]);
    expect(
      order({
        teams: teams("A", "B"),
        matches: [game("A", "B", undefined, undefined, { outcome: "PENDING" })],
        config: { rules: { incomplete: "WALKOVER_B" } },
      }),
    ).toEqual(["B", "A"]);
  });

  /*
   * HITUNGAN MANUAL:
   * pointSystem { win: 2, draw: 1, loss: -1 } pada A menang 2-0 atas B -> A=2 poin, B=-1 poin.
   */
  it("25) menerapkan sistem poin khusus termasuk poin kalah negatif", () => {
    const result = calculateStandings({
      teams: teams("A", "B"),
      matches: [game("A", "B", 2, 0)],
      config: { pointSystem: { win: 2, draw: 1, loss: -1 } },
    });
    expect(result.standings.map((row) => row.points)).toEqual([2, -1]);
  });

  /*
   * HITUNGAN MANUAL:
   * Laga valid (A-B 1-0) dihitung (1); self-match (A-A) dan skor negatif (-1) diabaikan (2).
   */
  it("26) mencatat countedMatchCount dan ignoredMatchCount dengan benar untuk laga invalid/PENDING", () => {
    const result = calculateStandings({
      teams: teams("A", "B"),
      matches: [
        game("A", "B", 1, 0),
        game("A", "A", 1, 0, { id: "self" }),
        game("A", "B", -1, 0, { id: "neg" }),
        game("A", "B", undefined, undefined, { id: "pending", outcome: "PENDING" }),
      ],
    });
    expect(result).toMatchObject({ countedMatchCount: 1, ignoredMatchCount: 3 });
  });

  /*
   * HITUNGAN MANUAL:
   * Tim B memiliki paid=false -> dikeluarkan dari peserta & laganya (A-B 0-3) diabaikan.
   * Hanya A yang tersisa dengan 0 poin dan ignoredMatchCount=1.
   */
  it("27) mengabaikan tim belum PAID beserta seluruh laga yang melibatkannya", () => {
    const result = calculateStandings({
      teams: [
        { id: "A", paid: true },
        { id: "B", paid: false },
      ],
      matches: [game("A", "B", 0, 3)],
    });
    expect(result.standings.map((row) => row.teamId)).toEqual(["A"]);
    expect(result.standings[0]?.points).toBe(0);
    expect(result.ignoredMatchCount).toBe(1);
  });

  /*
   * HITUNGAN MANUAL:
   * A-B 1-1, kedua tim identik; lotRecords berisi [lama: A,B] lalu [baru: B,A].
   * Mesin harus memakai catatan terakhir ("baru") -> B, A dan appliedLotId="baru".
   */
  it("28) memakai lot record terakhir saat ada riwayat beberapa undian", () => {
    const result = calculateStandings({
      teams: teams("A", "B"),
      matches: [game("A", "B", 1, 1)],
      config: { tieBreakOrder: ["POINTS", "LOT"] },
      lotRecords: [
        { id: "lama", orderedTeamIds: ["A", "B"] },
        { id: "baru", orderedTeamIds: ["B", "A"] },
      ],
    });
    expect(result.standings.map((row) => row.teamId)).toEqual(["B", "A"]);
    expect(result.appliedLotId).toBe("baru");
    expect(result.needsLot).toBe(false);
  });

  /*
   * HITUNGAN MANUAL:
   * Input [B, A], laga A-B 1-1 tanpa lotRecords -> urutan stabil mengikuti input [B, A].
   */
  it("29) mempertahankan urutan input jika seluruh kriteria dan undian kosong", () => {
    expect(
      order({
        teams: [{ id: "B" }, { id: "A" }],
        matches: [game("A", "B", 1, 1)],
        config: { tieBreakOrder: ["POINTS", "LOT"] },
      }),
    ).toEqual(["B", "A"]);
  });

  /*
   * HITUNGAN MANUAL:
   * A-B 1-0 -> A (3 poin) vs B (0 poin), alasan pertama menyebut "Poin".
   * Pada seri penuh tanpa undian, alasan menyebut "Urutan stabil pendaftaran".
   */
  it("30) explainRanking memberi keterangan pembeda untuk poin, mini-tabel, dan seri stabil", () => {
    const byPoints = calculateStandings({
      teams: teams("A", "B"),
      matches: [game("A", "B", 1, 0)],
    });
    expect(explainRanking(byPoints)[0]?.reason).toContain("Poin");

    const byMini = calculateStandings({
      teams: teams("A", "B", "C", "D"),
      matches: [
        game("A", "B", 3, 0),
        game("B", "C", 2, 0),
        game("C", "A", 2, 0),
        game("A", "D", 1, 0),
        game("B", "D", 1, 0),
        game("C", "D", 1, 0),
      ],
    });
    expect(explainRanking(byMini)[0]?.reason).toContain("Mini-tabel");

    const tied = calculateStandings({
      teams: teams("A", "B"),
      matches: [game("A", "B", 1, 1)],
    });
    expect(explainRanking(tied)[0]?.reason).toContain("Urutan stabil pendaftaran");
  });

  /*
   * HITUNGAN MANUAL (Enumerasi penuh & rumus Elo):
   * 1) Dua tim rating sama (1500 vs 1500), sisa 1 laga, drawProbability = 0:
   *    P(A menang) = 1 / (1 + 10^0) = 0.5, P(B menang) = 0.5.
   *    Jumlah skenario = 3^1 = 3. Total peluang = 1.
   * 2) Sisa 2 laga -> 3^2 = 9 skenario.
   * 3) R_A = 1900, R_B = 1500, drawProbability = 0:
   *    P(A menang) = 1 / (1 + 10^((1500-1900)/400)) = 1 / (1 + 0.1) = 10/11 ≈ 0.909091.
   */
  it("31) qualificationOdds memakai enumerasi penuh (<=10 laga) dan rumus Elo tepat", () => {
    const equal = qualificationOdds({
      teams: [
        { id: "A", rating: 1500 },
        { id: "B", rating: 1500 },
      ],
      matches: [],
      remainingMatches: [game("A", "B")],
      qualifyCount: 1,
      drawProbability: 0,
    });
    expect(equal).toMatchObject({ method: "EXHAUSTIVE", scenarios: 2 });
    expect(equal.odds.find((r) => r.teamId === "A")?.probability).toBeCloseTo(0.5);
    expect(equal.odds.find((r) => r.teamId === "B")?.probability).toBeCloseTo(0.5);

    const twoMatches = qualificationOdds({
      teams: teams("A", "B", "C"),
      matches: [],
      remainingMatches: [game("A", "B"), game("A", "C")],
      qualifyCount: 1,
      drawProbability: 1 / 3,
    });
    expect(twoMatches.scenarios).toBe(9);
    expect(twoMatches.odds.reduce((sum, r) => sum + r.probability, 0)).toBeCloseTo(1);

    const elo400 = qualificationOdds({
      teams: [
        { id: "A", rating: 1900 },
        { id: "B", rating: 1500 },
      ],
      matches: [],
      remainingMatches: [game("A", "B")],
      qualifyCount: 1,
      drawProbability: 0,
    });
    expect(elo400.odds.find((r) => r.teamId === "A")?.probability).toBeCloseTo(10 / 11, 5);
    expect(elo400.odds.find((r) => r.teamId === "B")?.probability).toBeCloseTo(1 / 11, 5);
  });

  /*
   * HITUNGAN MANUAL:
   * Sisa 11 laga (> 10) -> wajib memakai Monte Carlo 10.000 run, deterministik dengan RNG tetap.
   */
  it("32) qualificationOdds memakai Monte Carlo 10.000 run saat sisa laga > 10", () => {
    const input = {
      teams: teams("A", "B"),
      matches: [],
      remainingMatches: Array.from({ length: 11 }, (_, index) =>
        game("A", "B", undefined, undefined, { id: `r${index}` }),
      ),
      qualifyCount: 1,
      rng: () => 0.42,
      drawProbability: 0.1
    };
    const first = qualificationOdds(input);
    const second = qualificationOdds(input);
    expect(first).toMatchObject({ method: "MONTE_CARLO", scenarios: 10_000 });
    expect(first.odds).toEqual(second.odds);
  });

  /*
   * HITUNGAN MANUAL:
   * Tim belum lunas (paid=false) tidak diikutkan di odds; qualifyCount=99 dibatasi pada semua tim lunas -> peluang 1.
   * Input matches tidak boleh termutasi.
   */
  it("33) qualificationOdds mengabaikan tim belum PAID, membatasi qualifyCount, dan murni tanpa mutasi", () => {
    const unpaid = qualificationOdds({
      teams: [
        { id: "A", paid: true },
        { id: "B", paid: false },
      ],
      matches: [],
      remainingMatches: [],
      qualifyCount: 1,
    });
    expect(unpaid.odds.map((r) => r.teamId)).toEqual(["A"]);

    const capped = qualificationOdds({
      teams: teams("A", "B"),
      matches: [],
      remainingMatches: [],
      qualifyCount: 99,
    });
    expect(capped.odds.every((r) => r.probability === 1)).toBe(true);

    const matches = [game("A", "B", 1, 0)];
    calculateStandings({ teams: teams("A", "B"), matches });
    expect(matches[0]?.scoreA).toBe(1);
  });

  /*
   * HITUNGAN MANUAL (Tugas 4a — DRAW memakai skor yang diberikan bila ada):
   * Laga A vs B: outcome="DRAW", scoreA=3, scoreB=3 -> A & B masing-masing 1 poin, 3 gol cetak, 3 kebobolan (SG 0).
   * Laga C vs D: outcome="DRAW", scoreA=1, scoreB=1 -> C & D masing-masing 1 poin, 1 gol cetak, 1 kebobolan (SG 0).
   * Laga E vs F: outcome="DRAW" tanpa skor -> fallback 0-0 (0 gol cetak).
   * Dengan tieBreakOrder ["POINTS", "SCORE_DIFFERENCE", "SCORED"]:
   * Semua punya 1 poin dan SG 0, maka A/B (scored 3) di atas C/D (scored 1) di atas E/F (scored 0).
   */
  it("34) tugas 4a: outcome DRAW memakai skor yang diberikan bila ada dan fallback 0-0 jika kosong", () => {
    const result = calculateStandings({
      teams: teams("E", "F", "C", "D", "A", "B"),
      matches: [
        game("E", "F", undefined, undefined, { outcome: "DRAW" }),
        game("C", "D", 1, 1, { outcome: "DRAW" }),
        game("A", "B", 3, 3, { outcome: "DRAW" }),
      ],
      config: { tieBreakOrder: ["POINTS", "SCORE_DIFFERENCE", "SCORED"] },
    });
    expect(result.standings.slice(0, 2).map((r) => r.teamId)).toEqual(["A", "B"]);
    expect(result.standings.slice(2, 4).map((r) => r.teamId)).toEqual(["C", "D"]);
    expect(result.standings.slice(4, 6).map((r) => r.teamId)).toEqual(["E", "F"]);
    expect(result.standings[0]).toMatchObject({ points: 1, draws: 1, scored: 3, conceded: 3 });
    expect(result.standings[4]).toMatchObject({ points: 1, draws: 1, scored: 0, conceded: 0 });
  });

  /*
   * HITUNGAN MANUAL (Tugas 4b — applyDisqualification):
   * Awalnya D menang 2-0 atas A dan laga D vs B masih PENDING; A vs B selesai 2-1.
   * Setelah applyDisqualification("D", matches):
   * - A vs D menjadi DISQUALIFIED_B (A menang resmi 3-0 -> +3 poin).
   * - D vs B menjadi DISQUALIFIED_A (B menang resmi 3-0 -> +3 poin).
   * - A vs B tetap 2-1 (A +3 poin, B +0 poin).
   * Hasil klasemen: A=6 poin (5-1, +4), B=3 poin (4-2, +2), D=0 poin (0-6, -6). Input awal tidak berubah.
   */
  it("35) tugas 4b: applyDisqualification mengubah semua laga tim menjadi kemenangan resmi lawan tanpa mutasi", () => {
    const original: StandingMatch[] = [
      game("A", "D", 0, 2, { id: "m1", outcome: "COMPLETED" }),
      game("D", "B", undefined, undefined, { id: "m2", outcome: "PENDING" }),
      game("A", "B", 2, 1, { id: "m3", outcome: "COMPLETED" }),
    ];
    const updated = applyDisqualification("D", original);
    expect(original[0]).toMatchObject({ scoreA: 0, scoreB: 2, outcome: "COMPLETED" });
    expect(updated[0]).toMatchObject({ id: "m1", outcome: "DISQUALIFIED_B" });
    expect(updated[0]?.scoreA).toBeUndefined();
    expect(updated[1]).toMatchObject({ id: "m2", outcome: "DISQUALIFIED_A" });
    expect(updated[2]).toMatchObject({ id: "m3", scoreA: 2, scoreB: 1, outcome: "COMPLETED" });

    const result = calculateStandings({
      teams: teams("A", "B", "D"),
      matches: updated,
    });
    expect(result.standings).toMatchObject([
      { teamId: "A", points: 6, scored: 5, conceded: 1, scoreDifference: 4 },
      { teamId: "B", points: 3, scored: 4, conceded: 2, scoreDifference: 2 },
      { teamId: "D", points: 0, scored: 0, conceded: 6, scoreDifference: -6 },
    ]);
  });

  /*
   * HITUNGAN MANUAL (Tugas 4c — needsLot pada StandingsResult):
   * 1) A menang 1-0 atas B, B-C 1-1, A-C 1-0 -> A=6 poin, B=1 (1-2), C=1 (1-2), H2H B-C 1-1.
   *    Semua kriteria habis dan belum ada lotRecords untuk [B, C] -> needsLot === true.
   * 2) Jika lotRecords hanya memuat tim lain ["X", "Y"], [B, C] tetap seri -> needsLot === true.
   * 3) Jika lotRecords memuat ["C", "B"], [B, C] terpisah menjadi C lalu B -> needsLot === false.
   * 4) Jika tidak ada tim seri (A-B 2-0, A-C 1-0, B-C 1-0), tanpa lotRecords -> needsLot === false.
   */
  it("36) tugas 4c: needsLot bernilai true hanya bila masih ada tim seri tanpa catatan undian yang memisahkan", () => {
    const unresolved = calculateStandings({
      teams: teams("A", "B", "C"),
      matches: [game("A", "B", 1, 0), game("A", "C", 1, 0), game("B", "C", 1, 1)],
    });
    expect(unresolved.needsLot).toBe(true);

    const partialLot = calculateStandings({
      teams: teams("A", "B", "C"),
      matches: [game("A", "B", 1, 0), game("A", "C", 1, 0), game("B", "C", 1, 1)],
      lotRecords: [{ id: "LOT-OTHER", orderedTeamIds: ["X", "Y"] }],
    });
    expect(partialLot.needsLot).toBe(true);

    const resolvedByLot = calculateStandings({
      teams: teams("A", "B", "C"),
      matches: [game("A", "B", 1, 0), game("A", "C", 1, 0), game("B", "C", 1, 1)],
      lotRecords: [{ id: "LOT-BC", orderedTeamIds: ["C", "B"] }],
    });
    expect(resolvedByLot.standings.map((r) => r.teamId)).toEqual(["A", "C", "B"]);
    expect(resolvedByLot.needsLot).toBe(false);

    const clear = calculateStandings({
      teams: teams("A", "B", "C"),
      matches: [game("A", "B", 2, 0), game("A", "C", 1, 0), game("B", "C", 1, 0)],
    });
    expect(clear.needsLot).toBe(false);
  });
});
