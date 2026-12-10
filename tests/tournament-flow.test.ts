import { describe, expect, it } from "vitest";
import { isStandingsFinished } from "../src/lib/bracket-engine";
import { lfgView } from "../src/lib/lfg";
import { computeStageView } from "../src/lib/stage-view";

const done = { status: "DONE" };

describe("isStandingsFinished", () => {
  it("selesai hanya bila tahap terakhir dikunci dan semua laga tuntas", () => {
    expect(isStandingsFinished("COMPLETED", false, [done, done])).toBe(true);
    expect(isStandingsFinished("ACTIVE", false, [done])).toBe(false);
    expect(isStandingsFinished("COMPLETED", true, [done])).toBe(false);
    expect(isStandingsFinished("COMPLETED", false, [done, { status: "READY" }])).toBe(false);
    expect(isStandingsFinished("COMPLETED", false, [])).toBe(false);
  });
});

describe("peringatan LOT", () => {
  const teams = [
    { registrationId: "a", teamName: "A" },
    { registrationId: "b", teamName: "B" },
  ];
  const draw = (status: string) => [
    { id: "m1", teamAId: "a", teamBId: "b", scoreA: status === "DONE" ? 1 : null, scoreB: status === "DONE" ? 1 : null, round: 1, status },
  ];
  const view = (format: string, status: string) =>
    computeStageView({ stage: { format, rulesetKey: "MLBB", advanceCount: 1 }, teams, matches: draw(status) });

  it("muncul di klasemen yang tuntas dan tetap seri", () => {
    expect(view("LEAGUE", "DONE").standings.needsLot).toBe(true);
  });
  it("tidak muncul selagi masih ada laga", () => {
    expect(view("LEAGUE", "READY").standings.needsLot).toBe(false);
  });
  it("tidak pernah muncul di bagan gugur", () => {
    expect(view("SINGLE_ELIMINATION", "DONE").standings.needsLot).toBe(false);
  });
});

describe("lfgView", () => {
  const post = (status: string, invites: Array<{ fromUserId: string; accepted: boolean }> = []) => ({ status, userId: "pemilik", invites });

  it("klik AJAK menjadi menunggu, bukan tim terbentuk", () => {
    expect(lfgView(post("OPEN"), "tamu")).toBe("CAN_INVITE");
    expect(lfgView(post("OPEN", [{ fromUserId: "tamu", accepted: false }]), "tamu")).toBe("WAITING");
  });
  it("pemilik tidak bisa mengajak dirinya sendiri", () => {
    expect(lfgView(post("OPEN"), "pemilik")).toBe("OWNER");
  });
  it("terbentuk setelah posting ditutup", () => {
    expect(lfgView(post("TEAM_FORMED"), "pemilik")).toBe("FORMED");
  });
});
