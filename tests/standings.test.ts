import { describe, expect, it } from "vitest";
import {
  calculateStandings,
  explainRanking,
  qualificationOdds,
  type StandingMatch,
  type TeamInput,
} from "../src/lib/standings";

const teams = (...ids: string[]): TeamInput[] => ids.map((id, index) => ({ id, name: id, rating: 1500 + index * 20 }));
const game = (teamAId: string, teamBId: string, scoreA?: number, scoreB?: number, extra: Partial<StandingMatch> = {}): StandingMatch => ({
  id: `${teamAId}-${teamBId}-${extra.round ?? 0}`,
  teamAId,
  teamBId,
  scoreA,
  scoreB,
  ...extra,
});
const order = (input: Parameters<typeof calculateStandings>[0]) => calculateStandings(input).standings.map((row) => row.teamId);

describe("oracle manual standings", () => {
  it("1) memakai mini-tabel tiga tim: A, C, B, D", () => {
    expect(order({ teams: teams("A", "B", "C", "D"), matches: [game("A", "B", 3, 0), game("B", "C", 2, 0), game("C", "A", 2, 0), game("A", "D", 1, 0), game("B", "D", 1, 0), game("C", "D", 1, 0)], config: { tieBreakOrder: ["POINTS", "HEAD_TO_HEAD_POINTS", "HEAD_TO_HEAD_SCORE_DIFFERENCE"] } })).toEqual(["A", "C", "B", "D"]);
  });

  it("2) menerapkan mini-tabel rekursif: D, A, B, C", () => {
    const ranking = order({ teams: teams("A", "B", "C", "D", "E", "F", "G", "H"), matches: [game("A", "B", 1, 0), game("A", "C", 1, 0), game("D", "A", 1, 0), game("B", "C", 1, 0), game("C", "D", 1, 0), game("D", "B", 1, 0), game("E", "A", 1, 0), game("B", "F", 1, 0), game("C", "G", 1, 0), game("H", "D", 1, 0)], config: { tieBreakOrder: ["POINTS", "HEAD_TO_HEAD_POINTS"] } });
    expect(ranking.slice(0, 4)).toEqual(["D", "A", "B", "C"]);
  });

  it("3) memisahkan seri poin dengan selisih skor: A, C, B", () => {
    expect(order({ teams: teams("A", "B", "C"), matches: [game("A", "B", 4, 0), game("B", "C", 2, 0), game("C", "A", 1, 0)], config: { tieBreakOrder: ["POINTS", "SCORE_DIFFERENCE", "SCORED"] } })).toEqual(["A", "C", "B"]);
  });

  it("4) menerapkan walkover dan diskualifikasi: A, B, C, D", () => {
    expect(order({ teams: teams("A", "B", "C", "D"), matches: [game("A", "B", 2, 1), game("A", "C", undefined, undefined, { outcome: "WALKOVER_A" }), game("B", "C", 1, 1), game("A", "D", undefined, undefined, { outcome: "DISQUALIFIED_B" }), game("B", "D", undefined, undefined, { outcome: "DISQUALIFIED_B" }), game("C", "D", undefined, undefined, { outcome: "DISQUALIFIED_B" })], config: { tieBreakOrder: ["POINTS", "SCORE_DIFFERENCE", "SCORED"] } })).toEqual(["A", "B", "C", "D"]);
  });

  it("5) memakai Buchholz lalu Sonneborn-Berger Swiss: A, C, B, D, F, E", () => {
    expect(order({ teams: teams("A", "B", "C", "D", "E", "F"), matches: [game("A", "B", 1, 0, { round: 1 }), game("C", "F", 1, 0, { round: 1 }), game("D", "E", 0, 1, { round: 1 }), game("A", "C", 0, 1, { round: 2 }), game("B", "D", 1, 0, { round: 2 }), game("E", "F", 0, 1, { round: 2 }), game("A", "F", 1, 0, { round: 3 }), game("B", "E", 1, 0, { round: 3 }), game("C", "D", 0, 1, { round: 3 })], config: { pointSystem: { win: 1, draw: 0.5, loss: 0 }, tieBreakOrder: ["POINTS", "BUCHHOLZ", "SONNEBORN_BERGER", "LOT"] } })).toEqual(["A", "C", "B", "D", "F", "E"]);
  });

  it("6) memakai undian tercatat tanpa mengundi ulang: Beta, Alpha", () => {
    expect(order({ teams: [{ id: "team-alpha", name: "Alpha" }, { id: "team-beta", name: "Beta" }], matches: [game("team-alpha", "team-beta", 1, 1)], config: { tieBreakOrder: ["POINTS", "HEAD_TO_HEAD_POINTS", "HEAD_TO_HEAD_SCORE_DIFFERENCE", "HEAD_TO_HEAD_SCORED", "LOT"] }, lotRecords: [{ id: "LOT-T6-001", orderedTeamIds: ["team-beta", "team-alpha"] }] })).toEqual(["team-beta", "team-alpha"]);
  });

  /*
   * HITUNGAN MANUAL (harus dibaca sebelum implementasi):
   * A menang atas B 3–0; B menang atas C 2–0; C menang atas A 1–0.
   * Semua tim memperoleh 3 poin. Dalam mini-tabel tiga tim: A memiliki SG +2,
   * sedangkan B dan C masing-masing SG −1. A dipisahkan menjadi peringkat pertama.
   * Kelompok tersisa [B, C] HARUS memulai lagi dari poin pertemuan langsung:
   * B vs C adalah 2–0, maka B memperoleh 3 poin mini baru dan C 0. Urutan benar A, B, C.
   */
  it("mengulang pertemuan langsung untuk dua tim sisa setelah mini-tabel tiga tim", () => {
    expect(order({ teams: teams("A", "B", "C"), matches: [game("A", "B", 3, 0), game("B", "C", 2, 0), game("C", "A", 1, 0)], config: { tieBreakOrder: ["POINTS", "HEAD_TO_HEAD_POINTS", "HEAD_TO_HEAD_SCORE_DIFFERENCE", "HEAD_TO_HEAD_SCORED"] } })).toEqual(["A", "B", "C"]);
  });

  it("mengabaikan tim yang belum PAID", () => {
    expect(order({ teams: [{ id: "A", paid: true }, { id: "B", paid: false }], matches: [game("A", "B", 0, 3)] })).toEqual(["A"]);
  });

  it("mengabaikan laga PENDING secara default", () => {
    const result = calculateStandings({ teams: teams("A", "B"), matches: [game("A", "B", undefined, undefined, { outcome: "PENDING" })] });
    expect(result.standings.map((row) => row.points)).toEqual([0, 0]);
  });

  it("dapat memperlakukan laga belum selesai sebagai seri", () => {
    const result = calculateStandings({ teams: teams("A", "B"), matches: [game("A", "B", undefined, undefined, { outcome: "PENDING" })], config: { rules: { incomplete: "DRAW" } } });
    expect(result.standings.map((row) => row.points)).toEqual([1, 1]);
  });

  it("dapat memperlakukan laga belum selesai sebagai kemenangan tim A", () => {
    expect(order({ teams: teams("A", "B"), matches: [game("A", "B", undefined, undefined, { outcome: "PENDING" })], config: { rules: { incomplete: "WALKOVER_A" } } })).toEqual(["A", "B"]);
  });

  it("memberi kemenangan walkover kepada tim B", () => {
    const result = calculateStandings({ teams: teams("A", "B"), matches: [game("A", "B", undefined, undefined, { outcome: "WALKOVER_B" })] });
    expect(result.standings[0]).toMatchObject({ teamId: "B", points: 3, scored: 3, conceded: 0 });
  });

  it("mengabaikan diskualifikasi bila aturan DQ=IGNORE", () => {
    const result = calculateStandings({ teams: teams("A", "B"), matches: [game("A", "B", undefined, undefined, { outcome: "DISQUALIFIED_A" })], config: { rules: { disqualification: "IGNORE" } } });
    expect(result.standings.map((row) => row.points)).toEqual([0, 0]);
  });

  it("menerapkan skor walkover yang dapat diatur", () => {
    const result = calculateStandings({ teams: teams("A", "B"), matches: [game("A", "B", undefined, undefined, { outcome: "WALKOVER_A" })], config: { rules: { walkoverScore: { winner: 5, loser: 0 } } } });
    expect(result.standings[0]).toMatchObject({ teamId: "A", scored: 5 });
  });

  it("menerapkan sistem poin khusus", () => {
    const result = calculateStandings({ teams: teams("A", "B"), matches: [game("A", "B", 2, 0)], config: { pointSystem: { win: 2, draw: 1, loss: -1 } } });
    expect(result.standings.map((row) => row.points)).toEqual([2, -1]);
  });

  it("menggunakan skor cetak setelah poin dan SG", () => {
    expect(order({ teams: teams("A", "B", "C"), matches: [game("A", "B", 2, 1), game("B", "C", 3, 2), game("C", "A", 1, 0)], config: { tieBreakOrder: ["POINTS", "SCORE_DIFFERENCE", "SCORED"] } })).toEqual(["B", "C", "A"]);
  });

  it("mempertahankan urutan input jika semua kriteria dan lot habis", () => {
    expect(order({ teams: [{ id: "B" }, { id: "A" }], matches: [game("A", "B", 1, 1)], config: { tieBreakOrder: ["POINTS", "LOT"] } })).toEqual(["B", "A"]);
  });

  it("memakai lot record terakhir yang relevan", () => {
    expect(order({ teams: teams("A", "B"), matches: [game("A", "B", 1, 1)], config: { tieBreakOrder: ["POINTS", "LOT"] }, lotRecords: [{ id: "lama", orderedTeamIds: ["A", "B"] }, { id: "baru", orderedTeamIds: ["B", "A"] }] })).toEqual(["B", "A"]);
  });

  it("menghitung Buchholz dari poin semua lawan", () => {
    const result = calculateStandings({ teams: teams("A", "B", "C", "D", "E", "F"), matches: [game("A", "B", 1, 0), game("C", "F", 1, 0), game("D", "E", 0, 1), game("A", "C", 0, 1), game("B", "D", 1, 0), game("E", "F", 0, 1), game("A", "F", 1, 0), game("B", "E", 1, 0), game("C", "D", 0, 1)], config: { pointSystem: { win: 1, draw: 0.5, loss: 0 } } });
    expect(result.standings.find((row) => row.teamId === "A")?.buchholz).toBe(5);
  });

  it("menghitung Sonneborn-Berger dari poin lawan yang dikalahkan", () => {
    const result = calculateStandings({ teams: teams("A", "B", "C"), matches: [game("A", "B", 1, 0), game("A", "C", 1, 0), game("B", "C", 1, 0)], config: { pointSystem: { win: 1, draw: 0.5, loss: 0 } } });
    expect(result.standings.find((row) => row.teamId === "A")?.sonnebornBerger).toBe(1);
  });

  it("mencatat jumlah laga resmi dan laga yang diabaikan", () => {
    const result = calculateStandings({ teams: teams("A", "B"), matches: [game("A", "B", 1, 0), game("A", "B", undefined, undefined, { id: "pending", outcome: "PENDING" })] });
    expect(result).toMatchObject({ countedMatchCount: 1, ignoredMatchCount: 1 });
  });

  it("explainRanking menjelaskan pembeda poin dalam bahasa Indonesia", () => {
    const result = calculateStandings({ teams: teams("A", "B"), matches: [game("A", "B", 1, 0)] });
    expect(explainRanking(result)[0]?.reason).toContain("Poin");
  });

  it("explainRanking menjelaskan mini-tabel", () => {
    const result = calculateStandings({ teams: teams("A", "B", "C", "D"), matches: [game("A", "B", 3, 0), game("B", "C", 2, 0), game("C", "A", 2, 0), game("A", "D", 1, 0), game("B", "D", 1, 0), game("C", "D", 1, 0)], config: { tieBreakOrder: ["POINTS", "HEAD_TO_HEAD_POINTS", "HEAD_TO_HEAD_SCORE_DIFFERENCE"] } });
    expect(explainRanking(result)[0]?.reason).toContain("Mini-tabel");
  });

  it("explainRanking menjelaskan undian yang tercatat", () => {
    const result = calculateStandings({ teams: teams("A", "B"), matches: [game("A", "B", 1, 1)], config: { tieBreakOrder: ["POINTS", "LOT"] }, lotRecords: [{ id: "lot", orderedTeamIds: ["B", "A"] }] });
    expect(explainRanking(result)[0]?.reason).toContain("Undian tercatat");
  });

  it("mengembalikan peluang enumerasi penuh untuk satu laga", () => {
    const result = qualificationOdds({ teams: teams("A", "B"), matches: [], remainingMatches: [game("A", "B")], qualifyCount: 1, drawProbability: 1 / 3 });
    expect(result).toMatchObject({ method: "EXHAUSTIVE", scenarios: 3 });
    expect(result.odds.reduce((sum, row) => sum + row.probability, 0)).toBeCloseTo(1);
  });

  it("menggunakan 3^2 skenario pada enumerasi dua laga", () => {
    const result = qualificationOdds({ teams: teams("A", "B", "C"), matches: [], remainingMatches: [game("A", "B"), game("A", "C")], qualifyCount: 1, drawProbability: 1 / 3 });
    expect(result.scenarios).toBe(9);
  });

  it("menggunakan Monte Carlo 10.000 kali saat sisa laga lebih dari 10", () => {
    const result = qualificationOdds({ teams: teams("A", "B"), matches: [], remainingMatches: Array.from({ length: 11 }, (_, index) => game("A", "B", undefined, undefined, { id: `r${index}` })), qualifyCount: 1, rng: () => 0 });
    expect(result).toMatchObject({ method: "MONTE_CARLO", scenarios: 10_000 });
  });

  it("membuat Monte Carlo deterministik dengan RNG yang disuntik", () => {
    const rng = () => 0.42;
    const input = { teams: teams("A", "B"), matches: [], remainingMatches: Array.from({ length: 11 }, (_, index) => game("A", "B", undefined, undefined, { id: `r${index}` })), qualifyCount: 1, rng };
    expect(qualificationOdds(input).odds).toEqual(qualificationOdds(input).odds);
  });

  it("menghitung peluang Elo lebih tinggi dengan probabilitas lebih besar", () => {
    const result = qualificationOdds({ teams: [{ id: "A", rating: 2000 }, { id: "B", rating: 1000 }], matches: [], remainingMatches: [game("A", "B")], qualifyCount: 1 });
    expect(result.odds.find((row) => row.teamId === "A")!.probability).toBeGreaterThan(result.odds.find((row) => row.teamId === "B")!.probability);
  });

  it("tidak memberi peluang kepada tim belum PAID", () => {
    const result = qualificationOdds({ teams: [{ id: "A", paid: true }, { id: "B", paid: false }], matches: [], remainingMatches: [], qualifyCount: 1 });
    expect(result.odds.map((row) => row.teamId)).toEqual(["A"]);
  });

  it("membatasi jumlah peserta lolos pada jumlah tim", () => {
    const result = qualificationOdds({ teams: teams("A", "B"), matches: [], remainingMatches: [], qualifyCount: 99 });
    expect(result.odds.every((row) => row.probability === 1)).toBe(true);
  });

  it("tidak memutasi input pertandingan", () => {
    const matches = [game("A", "B", 1, 0)];
    calculateStandings({ teams: teams("A", "B"), matches });
    expect(matches[0]?.scoreA).toBe(1);
  });
});
