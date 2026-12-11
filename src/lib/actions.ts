"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { calcSponsorDeal } from "@/lib/fees";
import { buildProposal } from "@/lib/proposal";
import { requireRole, requireSession, requireTournamentOwner, resolveActiveUserId } from "@/lib/session";
import { fundingOpen, isUpcomingDate, registrationBlock } from "@/lib/registration";
import { lfgView } from "@/lib/lfg";

const newTournamentSchema = z.object({
  title: z.string().min(4).max(80),
  game: z.string().min(2).max(40),
  description: z.string().min(10).max(500),
  startDate: z.iso.date().refine(isUpcomingDate),
  maxTeams: z.coerce.number().int().min(2).max(32),
  entryFee: z.coerce.number().int().min(0).max(10_000_000),
  prizePool: z.coerce.number().int().min(0).max(1_000_000_000),
  streamUrl: z.string().optional(),
  packageTier: z.enum(["BASIC", "PLUS"]),
});

export async function createTournamentAction(formData: FormData) {
  const session = await requireRole("ORGANIZER", "/organizer/tournaments/new");
  const parsed = newTournamentSchema.safeParse({
    title: formData.get("title"),
    game: formData.get("game"),
    description: formData.get("description"),
    startDate: formData.get("startDate"),
    maxTeams: formData.get("maxTeams"),
    entryFee: formData.get("entryFee"),
    prizePool: formData.get("prizePool"),
    streamUrl: formData.get("streamUrl"),
    packageTier: formData.get("packageTier"),
  });
  if (!parsed.success) redirect("/organizer/tournaments/new?err=form");
  const d = parsed.data;

  const org = { id: await resolveActiveUserId(session) };

  const t = await db.tournament.create({
    data: {
      organizerId: org.id,
      title: d.title,
      game: d.game,
      description: d.description,
      startDate: new Date(d.startDate),
      maxTeams: d.maxTeams,
      entryFee: d.entryFee,
      prizePool: d.prizePool,
      streamUrl: d.streamUrl || null,
      status: "DRAFT",
      packageTier: d.packageTier,
      saasFeePaid: false,
    },
  });

  // 3 slot iklan default per turnamen baru
  await db.adSlot.createMany({
    data: (["PRE_ROLL", "SIDE_BANNER", "BREAK_BANNER"] as const).map(
      (placement, i) => ({
        tournamentId: t.id,
        placement,
        price: 150_000 + i * 50_000,
      })
    ),
  });

  revalidatePath("/organizer");
  revalidatePath("/tournaments");
  redirect(`/organizer/billing?invoice=SAAS:${t.id}`);
}

const proposalSchema = z.object({
  tournamentId: z.string().min(1),
  title: z.string().min(4).max(80),
  targetAmount: z.coerce.number().int().min(100_000).max(100_000_000),
  expectedReach: z.coerce.number().int().min(50).max(100_000),
  contact: z.string().min(4).max(80),
});

export async function createProposalAction(formData: FormData) {
  const parsed = proposalSchema.safeParse({
    tournamentId: formData.get("tournamentId"),
    title: formData.get("title"),
    targetAmount: formData.get("targetAmount"),
    expectedReach: formData.get("expectedReach"),
    contact: formData.get("contact"),
  });
  if (!parsed.success) redirect("/sponsors?err=form");
  const d = parsed.data;

  await requireTournamentOwner(d.tournamentId);
  const t = await db.tournament.findUnique({ where: { id: d.tournamentId } });
  if (!t) throw new Error("Turnamen tidak ditemukan.");
  if (!fundingOpen(t.status)) redirect(`/organizer/tournaments/${t.id}/sponsorship?err=selesai`);

  const pitchText = buildProposal({
    eventName: t.title,
    game: t.game,
    date: t.startDate.toISOString().slice(0, 10),
    participants: t.maxTeams,
    viewers: d.expectedReach,
    target: d.targetAmount,
    benefits: ["Logo jersey", "Shoutout MC", "Banner stream"],
    contact: d.contact,
  });

  await db.sponsorProposal.create({
    data: {
      tournamentId: t.id,
      title: d.title,
      pitchText,
      targetAmount: d.targetAmount,
      expectedReach: d.expectedReach,
      benefits: JSON.stringify(["Logo jersey", "Shoutout MC", "Banner stream"]),
      status: "OPEN",
    },
  });

  revalidatePath("/sponsors");
  revalidatePath(`/tournaments/${t.id}`);
  redirect("/sponsors?ok=proposal");
}

const fundSchema = z.object({
  proposalId: z.string().min(1),
  amount: z.coerce.number().int().min(50_000).max(100_000_000),
});

export async function fundProposalAction(formData: FormData) {
  const session = await requireRole("SPONSOR");
  const parsed = fundSchema.safeParse({
    proposalId: formData.get("proposalId"),
    amount: formData.get("amount"),
  });
  if (!parsed.success) redirect(`/sponsors/${encodeURIComponent(String(formData.get("proposalId")))}?err=nominal`);
  const { proposalId, amount } = parsed.data;

  const proposal = await db.sponsorProposal.findUniqueOrThrow({
    where: { id: proposalId },
    include: { tournament: { select: { status: true } } },
  });
  // Halaman sudah menyembunyikan formnya; kiriman basi cukup dikembalikan ke sana.
  if (!fundingOpen(proposal.tournament.status)) redirect(`/sponsors/${proposalId}?err=selesai`);

  const sponsor = { id: await resolveActiveUserId(session) };
  const { platformFee, netToOrganizer } = calcSponsorDeal(amount);

  const deal = await db.sponsorDeal.create({
    data: {
      proposalId,
      sponsorId: sponsor.id,
      amount,
      platformFee,
      netToOrganizer,
      status: "PENDING",
    },
  });

  revalidatePath("/sponsors");
  revalidatePath("/sponsor");
  redirect(`/sponsors/${proposalId}?invoice=DEAL:${deal.id}`);
}

const registerSchema = z.object({
  tournamentId: z.string().min(1),
  teamName: z.string().min(3).max(40),
  mode: z.enum(["team", "solo"]),
});

export async function registerAction(formData: FormData) {
  const session = await requireRole("PLAYER");
  const parsed = registerSchema.safeParse({
    tournamentId: formData.get("tournamentId"),
    teamName: formData.get("teamName"),
    mode: formData.get("mode"),
  });
  if (!parsed.success) throw new Error("Nama tim minimal 3 huruf.");
  const { tournamentId, teamName, mode } = parsed.data;

  const t = await db.tournament.findUnique({
    where: { id: tournamentId },
    include: { _count: { select: { registrations: true } } },
  });
  if (!t) throw new Error("Turnamen tidak ditemukan.");
  const player = { id: await resolveActiveUserId(session), name: session.name };
  const existing = await db.registration.count({ where: { tournamentId, userId: player.id } });
  // Form sudah disembunyikan di dashboard; kiriman basi cukup dikembalikan ke sana.
  if (registrationBlock({ status: t.status, maxTeams: t.maxTeams, taken: t._count.registrations }, existing > 0)) {
    redirect("/player");
  }

  const isSolo = mode === "solo";

  const reg = await db.registration.create({
    data: {
      tournamentId,
      userId: player.id,
      teamName,
      members: JSON.stringify(isSolo ? [player.name] : [player.name, "Mate 2", "Mate 3"]),
      isSoloPlayer: isSolo,
      seed: t._count.registrations + 1,
      paymentStatus: "UNPAID",
      amountPaid: t.entryFee,
    },
  });

  revalidatePath(`/tournaments/${tournamentId}`);
  revalidatePath("/player");
  redirect(`/player?invoice=REG:${reg.id}`);
}

const lfgActionSchema = z.object({
  postId: z.string().min(1),
  message: z.string().min(4).max(200),
});

export async function lfgInviteAction(formData: FormData) {
  const session = await requireRole("PLAYER");
  const parsed = lfgActionSchema.safeParse({
    postId: formData.get("postId"),
    message: formData.get("message"),
  });
  if (!parsed.success) throw new Error("Pesan minimal 4 huruf.");
  const playerId = await resolveActiveUserId(session);
  const post = await db.lfgPost.findUnique({ where: { id: parsed.data.postId }, include: { invites: true } });

  // Undangan menunggu (accepted: false); tim baru terbentuk setelah pemilik posting menerima.
  if (post && lfgView(post, playerId) === "CAN_INVITE") {
    await db.lfgInvite.create({
      data: { postId: post.id, fromUserId: playerId, message: parsed.data.message },
    });
    revalidatePath("/lfg");
    redirect("/lfg?ok=undang");
  }

  revalidatePath("/lfg");
}

export async function lfgRespondAction(formData: FormData) {
  const session = await requireRole("PLAYER");
  const playerId = await resolveActiveUserId(session);
  const invite = await db.lfgInvite.findUnique({
    where: { id: String(formData.get("inviteId") ?? "") },
    include: { post: { include: { invites: true } } },
  });

  if (invite && !invite.accepted && lfgView(invite.post, playerId) === "OWNER") {
    if (formData.get("decision") === "terima") {
      await db.$transaction([
        db.lfgInvite.update({ where: { id: invite.id }, data: { accepted: true } }),
        db.lfgPost.update({ where: { id: invite.postId }, data: { status: "TEAM_FORMED" } }),
      ]);
      revalidatePath("/lfg");
      redirect("/lfg?ok=terima");
    } else if (formData.get("decision") === "tolak") {
      await db.lfgInvite.delete({ where: { id: invite.id } });
      revalidatePath("/lfg");
      redirect("/lfg?ok=tolak");
    }
  }

  revalidatePath("/lfg");
}

const bookAdSchema = z.object({
  slotId: z.string().min(1),
  brandName: z.string().min(3).max(40),
  bannerText: z.string().min(4).max(80),
});

export async function bookAdAction(formData: FormData) {
  const session = await requireRole("SPONSOR");
  const parsed = bookAdSchema.safeParse({
    slotId: formData.get("slotId"),
    brandName: formData.get("brandName"),
    bannerText: formData.get("bannerText"),
  });
  if (!parsed.success) redirect("/sponsor?err=form");
  const sponsor = { id: await resolveActiveUserId(session) };

  const slot = await db.adSlot.findUnique({
    where: { id: parsed.data.slotId },
    include: { tournament: { select: { status: true } } },
  });
  if (!slot) throw new Error("Slot iklan tidak ditemukan.");
  if (!fundingOpen(slot.tournament.status)) redirect("/sponsor?err=selesai");

  const booking = await db.adBooking.create({
    data: {
      slotId: parsed.data.slotId,
      sponsorId: sponsor.id,
      brandName: parsed.data.brandName,
      bannerText: parsed.data.bannerText,
      bannerColor: "#FFD02B",
      amount: slot.price,
      paymentStatus: "UNPAID",
    },
  });

  revalidatePath("/sponsor");
  revalidatePath("/tournaments");
  redirect(`/sponsor?invoice=AD:${booking.id}`);
}

const helpSchema = z.object({
  subject: z.string().min(4).max(80),
  message: z.string().min(10).max(500),
});

export async function helpTicketAction(formData: FormData) {
  const session = await requireSession("/help");
  const parsed = helpSchema.safeParse({
    subject: formData.get("subject"),
    message: formData.get("message"),
  });
  if (!parsed.success) redirect("/help?err=form");
  const user = { id: await resolveActiveUserId(session) };

  await db.helpTicket.create({
    data: { userId: user.id, subject: parsed.data.subject, message: parsed.data.message, status: "OPEN" },
  });

  revalidatePath("/help");
  redirect("/help?ok=tiket");
}

const replySchema = z.object({
  ticketId: z.string().min(1),
  reply: z.string().min(3).max(500),
});

export async function replyTicketAction(formData: FormData) {
  const session = await requireRole("ADMIN");
  const parsed = replySchema.safeParse({
    ticketId: formData.get("ticketId"),
    reply: formData.get("reply"),
  });
  if (!parsed.success) redirect("/admin?error=balasan");

  await db.helpTicket.update({
    where: { id: parsed.data.ticketId },
    data: {
      reply: parsed.data.reply,
      repliedAt: new Date(),
      repliedById: session.userId,
      status: "REPLIED",
    },
  });

  revalidatePath("/admin");
  revalidatePath("/help");
  redirect("/admin?ok=balas");
}

export async function confirmPaymentAction(kind: string, id: string) {
  const session = await requireSession();
  if (!kind || !id) throw new Error("Parameter konfirmasi pembayaran tidak lengkap");

  if (kind === "REG") {
    // Registrasi lama bisa masih menyimpan nominal beserta convenience fee.
    const reg = await db.registration.findUniqueOrThrow({
      where: { id },
      include: { tournament: true },
    });
    await db.registration.update({
      where: { id },
      data: { paymentStatus: "PAID", amountPaid: reg.tournament.entryFee },
    });
    revalidatePath("/player");
    revalidatePath("/tournaments");
  } else if (kind === "DEAL") {
    const deal = await db.sponsorDeal.findUniqueOrThrow({
      where: { id },
      include: { proposal: { select: { tournament: { select: { status: true } } } } },
    });
    if (!fundingOpen(deal.proposal.tournament.status)) redirect(`/sponsors/${deal.proposalId}?err=selesai`);
    await db.sponsorDeal.update({
      where: { id },
      data: { status: "PAID" },
    });
    revalidatePath("/sponsor");
    revalidatePath("/sponsors");
  } else if (kind === "AD") {
    const booking = await db.adBooking.findUniqueOrThrow({
      where: { id },
      include: { slot: { select: { tournament: { select: { status: true } } } } },
    });
    if (!fundingOpen(booking.slot.tournament.status)) redirect("/sponsor?err=selesai");
    await db.adBooking.update({
      where: { id },
      data: { paymentStatus: "PAID" },
    });
    revalidatePath("/sponsor");
    revalidatePath("/tournaments");
  } else if (kind === "SAAS") {
    await requireTournamentOwner(id);
    await db.tournament.update({ where: { id }, data: { saasFeePaid: true } });
    await db.tournament.updateMany({ where: { id, status: "DRAFT" }, data: { status: "OPEN" } });
    revalidatePath("/player");
    revalidatePath("/tournaments");
    revalidatePath("/organizer");
    revalidatePath("/organizer/billing");
  }
  void session;
}
