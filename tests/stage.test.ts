import { describe, expect, it } from "vitest";
import { paidTeamIds, isBracketFinished } from "../src/lib/bracket-engine";
import { FEES } from "../src/lib/constants";
import { calcSaasFee, calcSponsorDeal, calcTicket } from "../src/lib/fees";
import { RULESETS } from "../src/lib/rulesets";
import { groupSchedule, leagueSchedule, roundRobinRounds, splitGroups, swissSchedule } from "../src/lib/stage-schedule";
import { bracketToStandings, crossBracketFromGroups, standingsToCrossBracket } from "../src/lib/stage-transition";
import { computeStageView } from "../src/lib/stage-view";
import { calculateStandings } from "../src/lib/standings";

describe("Tarif komersial", () => {
  it("SaaS base Rp180.000 dan convenience fee solo Rp5.000", () => {
    expect(FEES.SAAS_BASE).toBe(180_000);
    expect(FEES.CONVENIENCE_FLAT).toBe(5_000);
    expect(calcSaasFee(16, 0).net).toBe(180_000);
    expect(calcSaasFee(16, 3).net).toBe(162_000);
    expect(calcTicket(50_000, true)).toEqual({ entryFee: 50_000, convenienceFee: 5_000, total: 55_000 });
    expect(calcTicket(50_000, false).convenienceFee).toBe(0);
  });

  it("success fee sponsor tetap 10%", () => {
    const { platformFee, netToOrganizer } = calcSponsorDeal(1_000_000);
    expect(platformFee).toBe(100_000);
    expect(netToOrganizer).toBe(900_000);
  });
});

describe("Preset aturan gim", () => {
  it("MLBB & Valorant memakai poin 3/1/0 dan head-to-head dulu", () => {
    for (const key of ["MLBB", "VALORANT", "EFOOTBALL"] as const) {
      expect(RULESETS[key].pointSystem).toEqual({ win: 3, draw: 1, loss: 0 });
      expect(RULESETS[key].tieBreakOrder[0]).toBe("POINTS");
      expect(RULESETS[key].tieBreakOrder[1]).toBe("HEAD_TO_HEAD_POINTS");
      expect(RULESETS[key].tieBreakOrder.at(-1)).toBe("LOT");
    }
  });

  it("PUBGM & Free Fire memakai skor kill lalu undian", () => {
    for (const key of ["PUBGM", "FREE_FIRE"] as const) {
      expect(RULESETS[key].mode).toBe("BATTLE_ROYALE");
      expect(RULESETS[key].tieBreakOrder.at(-1)).toBe("LOT");
    }
  });
});

describe("Generator jadwal", () => {
  it("liga 4 tim menghasilkan 6 laga tanpa pasangan ulang", () => {
    const slots = leagueSchedule(["a", "b", "c", "d"]);
    expect(slots).toHaveLength(6);
    const keys = slots.map((slot) => [slot.teamAId, slot.teamBId].sort().join("-"));
    expect(new Set(keys).size).toBe(6);
  });

  it("tim ganjil tetap dapat jadwal (satu tim libur per ronde)", () => {
    const rounds = roundRobinRounds(["a", "b", "c"]);
    expect(rounds).toHaveLength(3);
    expect(rounds.flat()).toHaveLength(3);
  });

  it("grup membagi tim seimbang (snake) dan menjadwalkan tiap grup", () => {
    const groups = splitGroups(["1", "2", "3", "4", "5", "6"], 2);
    expect(groups.map((group) => group.teamIds.length)).toEqual([3, 3]);
    const slots = groupSchedule(["1", "2", "3", "4", "5", "6"], 2);
    expect(slots).toHaveLength(6);
    expect(new Set(slots.map((slot) => slot.groupName))).toEqual(new Set(["A", "B"]));
  });

  it("swiss hanya memakai ronde awal dan tanpa pasangan ulang", () => {
    const slots = swissSchedule(["a", "b", "c", "d", "e", "f"], 2);
    expect(new Set(slots.map((slot) => slot.round))).toEqual(new Set([1, 2]));
    const keys = slots.map((slot) => [slot.teamAId, slot.teamBId].sort().join("-"));
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("Transisi tahap", () => {
  it("klasemen 1 liga dipasangkan silang 1v4 dan 2v3", () => {
    const pairs = standingsToCrossBracket([{ teamId: "a" }, { teamId: "b" }, { teamId: "c" }, { teamId: "d" }]);
    expect(pairs).toEqual([
      { teamAId: "a", teamBId: "d" },
      { teamAId: "b", teamBId: "c" },
    ]);
  });

  it("jumlah tim bukan pangkat 2 menghasilkan BYE", () => {
    const pairs = standingsToCrossBracket([{ teamId: "a" }, { teamId: "b" }, { teamId: "c" }]);
    expect(pairs.flatMap((pair) => [pair.teamAId, pair.teamBId]).filter((id) => id === null).length).toBe(1);
  });

  it("2 grup dipasangkan silang: juara A vs runner-up B", () => {
    const pairs = crossBracketFromGroups([["a1", "a2"], ["b1", "b2"]]);
    expect(pairs).toEqual([
      { teamAId: "a1", teamBId: "b2" },
      { teamAId: "b1", teamBId: "a2" },
    ]);
  });

  it("pemenang bagan diurutkan dari juara", () => {
    const ranked = bracketToStandings([
      { winnerId: "a", round: 1, position: 0, nextMatchId: "m2" },
      { winnerId: "b", round: 1, position: 1, nextMatchId: "m2" },
      { winnerId: "b", round: 2, position: 0, nextMatchId: null },
    ]);
    expect(ranked).toEqual(["b", "a"]);
  });
});

describe("Filter peserta & klasemen tahap", () => {
  it("hanya PAID yang masuk bagan", () => {
    const ids = paidTeamIds([
      { id: "a", paymentStatus: "PAID" },
      { id: "b", paymentStatus: "UNPAID" },
      { id: "c", paymentStatus: "PAID" },
    ]);
    expect(ids).toEqual(["a", "c"]);
  });

  it("klasemen tahap mengabaikan laga belum selesai dan memberi peluang lolos", () => {
    const view = computeStageView({
      stage: { format: "GROUP", rulesetKey: "MLBB", advanceCount: 2 },
      teams: [
        { registrationId: "a", teamName: "Alpha" },
        { registrationId: "b", teamName: "Bravo" },
        { registrationId: "c", teamName: "Charlie" },
        { registrationId: "d", teamName: "Delta" },
      ],
      matches: [
        { id: "m1", teamAId: "a", teamBId: "b", scoreA: 2, scoreB: 0, round: 1, status: "DONE" },
        { id: "m2", teamAId: "c", teamBId: "d", scoreA: 1, scoreB: 1, round: 1, status: "DONE" },
        { id: "m3", teamAId: "a", teamBId: "c", scoreA: null, scoreB: null, round: 2, status: "READY" },
      ],
    });
    expect(view.standings.standings[0]!.teamId).toBe("a");
    expect(view.standings.countedMatchCount).toBe(2);
    expect(view.remainingCount).toBe(1);
    expect(Object.keys(view.odds)).toHaveLength(4);
    expect(view.isKnockout).toBe(false);
  });

  it("tim UNPAID tidak dihitung meski ada di daftar", () => {
    const result = calculateStandings({
      teams: [
        { id: "a", name: "Alpha", paid: true },
        { id: "b", name: "Bravo", paid: false },
      ],
      matches: [{ id: "m1", teamAId: "a", teamBId: "b", scoreA: 3, scoreB: 0 }],
    });
    expect(result.standings.map((row) => row.teamId)).toEqual(["a"]);
    expect(result.ignoredMatchCount).toBe(1);
  });

  it("bagan dianggap selesai saat final DONE", () => {
    expect(
      isBracketFinished([
        { round: 1, status: "DONE" },
        { round: 2, status: "DONE" },
      ])
    ).toBe(true);
    expect(
      isBracketFinished([
        { round: 1, status: "DONE" },
        { round: 2, status: "READY" },
      ])
    ).toBe(false);
  });
});
