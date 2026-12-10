/** Logika langganan pemain — pure function, tanpa database dan tanpa UI. */

export const SUBSCRIPTION_PLANS = {
  MONTHLY: { label: "Bulanan", price: 10_000, months: 1 },
  YEARLY: { label: "Tahunan", price: 90_000, months: 12 },
} as const;

export type SubscriptionPlanKey = keyof typeof SUBSCRIPTION_PLANS;

/** Satu periode yang pernah diaktifkan. Berlaku pada rentang [startDate, endDate). */
export interface SubscriptionPeriod {
  plan: SubscriptionPlanKey;
  status: "ACTIVE" | "CANCELLED";
  startDate: Date;
  endDate: Date;
}

export type SubscriptionState =
  | { status: "NONE" }
  | { status: "ACTIVE" | "EXPIRED"; plan: SubscriptionPlanKey; startDate: Date; endDate: Date };

// WIB selalu UTC+7 (tanpa DST), jadi kalender WIB = UTC yang digeser 7 jam.
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Tambah bulan kalender WIB. Tanggal yang tidak ada di bulan tujuan dijepit ke
 * akhir bulan (31 Jan + 1 bulan = 28/29 Feb), jam tidak berubah.
 */
export function addCalendarMonths(date: Date, months: number): Date {
  const local = new Date(date.getTime() + WIB_OFFSET_MS);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  local.setUTCFullYear(year, month, Math.min(local.getUTCDate(), lastDay));
  return new Date(local.getTime() - WIB_OFFSET_MS);
}

/** Rangkaian periode bersambung yang berakhir paling akhir, urut dari yang paling awal. */
function latestChain(periods: SubscriptionPeriod[]): SubscriptionPeriod[] {
  const sorted = periods
    .filter((p) => p.status === "ACTIVE")
    .sort((a, b) => a.endDate.getTime() - b.endDate.getTime());
  let first = sorted.length - 1;
  while (first > 0 && sorted[first - 1].endDate.getTime() === sorted[first].startDate.getTime()) {
    first--;
  }
  return sorted.slice(Math.max(first, 0));
}

export function getSubscriptionState(periods: SubscriptionPeriod[], now: Date): SubscriptionState {
  const chain = latestChain(periods);
  if (chain.length === 0) return { status: "NONE" };

  const endDate = chain[chain.length - 1].endDate;
  const current = chain.find((p) => now < p.endDate) ?? chain[chain.length - 1];
  return {
    status: now < endDate ? "ACTIVE" : "EXPIRED",
    plan: current.plan,
    startDate: chain[0].startDate,
    endDate,
  };
}

/**
 * Periode berikutnya bila pemain berlangganan sekarang. Saat masih aktif, periode
 * disambung dari akhir yang lama; akhirnya dihitung dari awal rangkaian supaya
 * tanggal akhir bulan tidak bergeser (31 Jan -> 28 Feb -> 31 Mar).
 */
export function planNextPeriod(periods: SubscriptionPeriod[], plan: SubscriptionPlanKey, now: Date) {
  const { price, months } = SUBSCRIPTION_PLANS[plan];
  const chain = latestChain(periods);
  const last = chain.at(-1);

  if (!last || now >= last.endDate) {
    return { plan, startDate: now, endDate: addCalendarMonths(now, months), priceAmount: price };
  }

  const usedMonths = chain.reduce((sum, p) => sum + SUBSCRIPTION_PLANS[p.plan].months, 0);
  return {
    plan,
    startDate: last.endDate,
    endDate: addCalendarMonths(chain[0].startDate, usedMonths + months),
    priceAmount: price,
  };
}
