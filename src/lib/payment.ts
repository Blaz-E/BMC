import { db } from "@/lib/db";
import { FEES } from "./constants";
import { calcSaasFee, invoiceNumber } from "./fees";
import { fundingOpen } from "./registration";

export type InvoiceKind = "REG" | "DEAL" | "AD" | "SAAS";

export interface InvoiceDetail {
  kind: InvoiceKind;
  id: string;
  ref: string;
  title: string;
  subtitle: string;
  lines: Array<{ label: string; amount: number }>;
  total: number;
  paid: boolean;
}

export async function getInvoiceDetail(kind: InvoiceKind, id: string): Promise<InvoiceDetail | null> {
  const hash = id.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const ref = invoiceNumber(hash);

  if (kind === "REG") {
    const reg = await db.registration.findUnique({
      where: { id },
      include: { tournament: true },
    });
    if (!reg) return null;
    return {
      kind,
      id,
      ref,
      title: `Pendaftaran ${reg.tournament.title}`,
      subtitle: `Tim: ${reg.teamName} (${reg.isSoloPlayer ? "Solo Player" : "Tim"})`,
      lines: [{ label: "Tiket Pendaftaran", amount: reg.tournament.entryFee }],
      total: reg.tournament.entryFee,
      paid: reg.paymentStatus === "PAID",
    };
  }

  if (kind === "DEAL") {
    const deal = await db.sponsorDeal.findUnique({
      where: { id },
      include: { proposal: { include: { tournament: true } } },
    });
    if (!deal || (deal.status !== "PAID" && !fundingOpen(deal.proposal.tournament.status))) return null;
    return {
      kind,
      id,
      ref,
      title: `Pendanaan Sponsor: ${deal.proposal.title}`,
      subtitle: `${deal.proposal.tournament.title} · Fee 10% otomatis dipotong untuk platform`,
      lines: [
        { label: "Nominal Pendanaan Sponsor", amount: deal.amount },
        { label: "Fee Platform (10% dipotong dari panitia)", amount: deal.platformFee },
      ],
      total: deal.amount,
      paid: deal.status === "PAID",
    };
  }

  if (kind === "AD") {
    const booking = await db.adBooking.findUnique({
      where: { id },
      include: { slot: { include: { tournament: true } } },
    });
    if (!booking || (booking.paymentStatus !== "PAID" && !fundingOpen(booking.slot.tournament.status))) return null;
    const price = booking.amount > 0 ? booking.amount : booking.slot.price;
    return {
      kind,
      id,
      ref,
      title: `Booking Slot Iklan Stream`,
      subtitle: `${booking.slot.tournament.title} · Slot ${booking.slot.placement.replace("_", " ")}`,
      lines: [{ label: `Sewa Slot Iklan (${booking.brandName})`, amount: price }],
      total: price,
      paid: booking.paymentStatus === "PAID",
    };
  }

  if (kind === "SAAS") {
    const tournament = await db.tournament.findUnique({ where: { id } });
    if (!tournament) return null;
    const fee = calcSaasFee(tournament.packageTier);
    return {
      kind,
      id,
      ref,
      title: `Tagihan SaaS Panitia`,
      subtitle: `${tournament.title} (${tournament.maxTeams} tim)`,
      lines: [{ label: `Paket ${FEES.PACKAGES[tournament.packageTier].label}`, amount: fee }],
      total: fee,
      paid: tournament.saasFeePaid,
    };
  }

  return null;
}
