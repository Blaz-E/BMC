import { FEES } from "./constants";

export function calcSaasFee(maxTeams: number, eventsHeldBefore: number) {
  const extra = maxTeams > 16 ? (maxTeams - 16) * FEES.SAAS_PER_TEAM_OVER_16 : 0;
  const gross = FEES.SAAS_BASE + extra;
  const discount =
    eventsHeldBefore >= FEES.LOYALTY_THRESHOLD
      ? Math.round(gross * FEES.LOYALTY_DISCOUNT)
      : 0;
  return { gross, discount, net: gross - discount };
}

export function calcSponsorDeal(amount: number) {
  const platformFee = Math.round(amount * FEES.SUCCESS_RATE);
  return { platformFee, netToOrganizer: amount - platformFee };
}

export function calcTicket(entryFee: number, isSolo: boolean) {
  const convenienceFee = isSolo ? FEES.CONVENIENCE_FLAT : 0;
  return { entryFee, convenienceFee, total: entryFee + convenienceFee };
}

/** Nomor referensi invoice resmi: INV/NSP/2026/XXXXXX */
export function invoiceNumber(seed?: number): string {
  const n = (seed ?? Math.floor(Math.random() * 1_000_000)) % 1_000_000;
  return `INV/NSP/2026/${String(n).padStart(6, "0")}`;
}
