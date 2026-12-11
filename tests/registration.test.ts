import { describe, expect, it } from "vitest";
import { fundingOpen, isUpcomingDate, registrationBlock } from "../src/lib/registration";
import { tanggalInput } from "../src/lib/format";

const open = { status: "OPEN", maxTeams: 8, taken: 3 };

describe("registrationBlock", () => {
  it("mengizinkan turnamen yang dibuka dan masih ada slot", () => {
    expect(registrationBlock(open, false)).toBeNull();
  });
  it("menolak daftar dobel", () => {
    expect(registrationBlock(open, true)).toBe("Sudah terdaftar");
  });
  it.each(["DRAFT", "ONGOING", "FINISHED"])("menolak status %s", (status) => {
    expect(registrationBlock({ ...open, status }, false)).toBe("Pendaftaran ditutup");
  });
  it("menolak saat slot penuh", () => {
    expect(registrationBlock({ ...open, taken: 8 }, false)).toBe("Slot penuh");
  });
});

describe("validasi turnamen selesai dan tanggal", () => {
  it("menutup pendanaan hanya untuk turnamen selesai", () => {
    expect(fundingOpen("FINISHED")).toBe(false);
    expect(["DRAFT", "OPEN", "ONGOING"].every(fundingOpen)).toBe(true);
  });
  it("menerima hari ini dan sesudahnya, menolak yang sudah lewat", () => {
    expect(isUpcomingDate(tanggalInput(-1))).toBe(false);
    expect(isUpcomingDate(tanggalInput())).toBe(true);
    expect(isUpcomingDate(tanggalInput(30))).toBe(true);
  });
});
