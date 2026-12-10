import { describe, expect, it } from "vitest";
import {
  addCalendarMonths,
  getSubscriptionState,
  planNextPeriod,
  SUBSCRIPTION_PLANS,
  type SubscriptionPeriod,
} from "../src/lib/subscription";

/** Waktu dalam WIB (UTC+7). */
const wib = (iso: string) => new Date(`${iso}+07:00`);

const period = (
  plan: "MONTHLY" | "YEARLY",
  start: string,
  end: string,
  status: "ACTIVE" | "CANCELLED" = "ACTIVE"
): SubscriptionPeriod => ({ plan, status, startDate: wib(start), endDate: wib(end) });

describe("Tarif langganan pemain", () => {
  it("bulanan Rp10.000 untuk 1 bulan, tahunan Rp90.000 untuk 12 bulan", () => {
    expect(SUBSCRIPTION_PLANS.MONTHLY).toMatchObject({ price: 10_000, months: 1 });
    expect(SUBSCRIPTION_PLANS.YEARLY).toMatchObject({ price: 90_000, months: 12 });
  });
});

describe("addCalendarMonths", () => {
  const cases: Array<[string, string, number, string]> = [
    ["tanggal biasa", "2026-03-15T10:30:00", 1, "2026-04-15T10:30:00"],
    ["31 Jan dijepit ke akhir Februari", "2026-01-31T10:00:00", 1, "2026-02-28T10:00:00"],
    ["Februari kabisat", "2028-01-31T10:00:00", 1, "2028-02-29T10:00:00"],
    ["31 Mar ke bulan 30 hari", "2026-03-31T10:00:00", 1, "2026-04-30T10:00:00"],
    ["melewati tahun", "2026-12-15T10:00:00", 1, "2027-01-15T10:00:00"],
    ["setahun dari 29 Feb", "2028-02-29T10:00:00", 12, "2029-02-28T10:00:00"],
    // 1 Feb 00.30 WIB masih 31 Jan di UTC; hitungan harus mengikuti kalender WIB.
    ["tengah malam WIB", "2026-02-01T00:30:00", 1, "2026-03-01T00:30:00"],
  ];

  it.each(cases)("%s", (_name, from, months, expected) => {
    expect(addCalendarMonths(wib(from), months)).toEqual(wib(expected));
  });
});

describe("getSubscriptionState", () => {
  const monthly = period("MONTHLY", "2026-03-10T09:00:00", "2026-04-10T09:00:00");

  it("belum berlangganan", () => {
    expect(getSubscriptionState([], wib("2026-03-10T09:00:00"))).toEqual({ status: "NONE" });
  });

  it("aktif sejak detik mulai", () => {
    expect(getSubscriptionState([monthly], monthly.startDate)).toEqual({
      status: "ACTIVE",
      plan: "MONTHLY",
      startDate: monthly.startDate,
      endDate: monthly.endDate,
    });
  });

  it("kedaluwarsa tepat pada waktu berakhir", () => {
    expect(getSubscriptionState([monthly], monthly.endDate)).toMatchObject({
      status: "EXPIRED",
      endDate: monthly.endDate,
    });
  });

  it("periode yang dibatalkan diabaikan", () => {
    const cancelled = { ...monthly, status: "CANCELLED" as const };
    expect(getSubscriptionState([cancelled], monthly.startDate)).toEqual({ status: "NONE" });
  });

  it("periode bersambung: masa berlaku sampai ujung rantai, paket sesuai periode berjalan", () => {
    const next = period("YEARLY", "2026-04-10T09:00:00", "2027-04-10T09:00:00");
    expect(getSubscriptionState([next, monthly], wib("2026-03-20T00:00:00"))).toEqual({
      status: "ACTIVE",
      plan: "MONTHLY",
      startDate: monthly.startDate,
      endDate: next.endDate,
    });
  });
});

describe("planNextPeriod", () => {
  it("langganan pertama mulai sekarang", () => {
    expect(planNextPeriod([], "MONTHLY", wib("2026-03-10T09:00:00"))).toEqual({
      plan: "MONTHLY",
      startDate: wib("2026-03-10T09:00:00"),
      endDate: wib("2026-04-10T09:00:00"),
      priceAmount: 10_000,
    });
  });

  it("perpanjangan saat aktif disambung dari akhir periode", () => {
    const current = period("MONTHLY", "2026-03-10T09:00:00", "2026-04-10T09:00:00");
    expect(planNextPeriod([current], "YEARLY", wib("2026-03-20T00:00:00"))).toEqual({
      plan: "YEARLY",
      startDate: current.endDate,
      endDate: wib("2027-04-10T09:00:00"),
      priceAmount: 90_000,
    });
  });

  it("perpanjangan akhir bulan tidak bergeser: 31 Jan -> 28 Feb -> 31 Mar", () => {
    const first = period("MONTHLY", "2026-01-31T10:00:00", "2026-02-28T10:00:00");
    expect(planNextPeriod([first], "MONTHLY", wib("2026-02-01T00:00:00"))).toMatchObject({
      startDate: first.endDate,
      endDate: wib("2026-03-31T10:00:00"),
    });
  });

  it("setelah kedaluwarsa mulai lagi dari sekarang", () => {
    const old = period("MONTHLY", "2026-01-31T10:00:00", "2026-02-28T10:00:00");
    expect(planNextPeriod([old], "MONTHLY", wib("2026-05-05T08:00:00"))).toMatchObject({
      startDate: wib("2026-05-05T08:00:00"),
      endDate: wib("2026-06-05T08:00:00"),
    });
  });
});
