import { describe, expect, it } from "vitest";
import { registrationBlock } from "../src/lib/registration";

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
