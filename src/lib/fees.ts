import { FEES } from "./constants";

export type PackageTier = keyof typeof FEES.PACKAGES;

/** Biaya paket panitia untuk satu turnamen. */
export function calcSaasFee(tier: PackageTier): number {
  return FEES.PACKAGES[tier].price;
}

export function calcSponsorDeal(amount: number) {
  const platformFee = Math.round(amount * FEES.SUCCESS_RATE);
  return { platformFee, netToOrganizer: amount - platformFee };
}

/** Nomor referensi invoice resmi: INV/NSP/2026/XXXXXX */
export function invoiceNumber(seed?: number): string {
  const n = (seed ?? Math.floor(Math.random() * 1_000_000)) % 1_000_000;
  return `INV/NSP/2026/${String(n).padStart(6, "0")}`;
}
