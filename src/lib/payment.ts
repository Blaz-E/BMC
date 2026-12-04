import { db } from "@/lib/db";
import { calcSaasFee, calcTicket, invoiceNumber } from "./fees";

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
    const ticket = calcTicket(reg.tournament.entryFee, reg.isSoloPlayer);
    return {
      kind,
      id,
      ref,
      title: `Pendaftaran ${reg.tournament.title}`,
      subtitle: `Tim: ${reg.teamName} (${reg.isSoloPlayer ? "Solo Player" : "Tim"})`,
      lines: [
        { label: "Tiket Pendaftaran", amount: reg.tournament.entryFee },
        { label: "Convenience Fee (Solo Player)", amount: ticket.convenienceFee },
      ],
      total: ticket.total,
      paid: reg.paymentStatus === "PAID",
    };
  }

  if (kind === "DEAL") {
    const deal = await db.sponsorDeal.findUnique({
      where: { id },
      include: { proposal: { include: { tournament: true } } },
    });
    if (!deal) return null;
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
    if (!booking) return null;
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
    const tournament = await db.tournament.findUnique({
      where: { id },
      include: { organizer: { include: { tournaments: true } } },
    });
    if (!tournament) return null;
    const events = tournament.organizer.tournaments.length;
    const fee = calcSaasFee(tournament.maxTeams, events);
    return {
      kind,
      id,
      ref,
      title: `Tagihan SaaS Panitia`,
      subtitle: `${tournament.title} (${tournament.maxTeams} tim)`,
      lines: [
        { label: "Tarif Standar Acara", amount: fee.gross },
        { label: "Diskon Langganan (≥3 Acara)", amount: -fee.discount },
      ],
      total: fee.net,
      paid: tournament.saasFeePaid,
    };
  }

  return null;
}
