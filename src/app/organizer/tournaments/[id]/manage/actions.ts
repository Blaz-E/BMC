"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { applyScore, isBracketFinished, paidTeamIds, planBracket } from "@/lib/bracket-engine";
import { groupSchedule, leagueSchedule, swissSchedule, splitGroups, type ScheduleSlot } from "@/lib/stage-schedule";
import { bracketToStandings, crossBracketFromGroups, standingsToCrossBracket } from "@/lib/stage-transition";
import { standingConfig } from "@/lib/rulesets";
import { calculateStandings, type StandingMatch } from "@/lib/standings";
import { requireRole } from "@/lib/session";

type StageRow = {
  id: string;
  tournamentId: string;
  order: number;
  format: string;
  rulesetKey: string;
  advanceCount: number;
};

const managePath = (tournamentId: string) => `/organizer/tournaments/${tournamentId}/manage`;

/** Hanya peserta PAID yang masuk tahap & bagan. */
async function paidRegistrations(tournamentId: string) {
  const regs = await db.registration.findMany({
    where: { tournamentId },
    orderBy: { seed: "asc" },
  });
  return regs.filter((reg) => reg.paymentStatus === "PAID");
}

async function writeMatches(
  tournamentId: string,
  stageId: string | null,
  slots: Array<Omit<ScheduleSlot,"teamAId"|"teamBId"> & { teamAId: string | null; teamBId: string | null; isBye?: boolean; status?: "PENDING" | "READY" | "DONE"; winnerId?: string | null; scoreA?: number | null; scoreB?: number | null }>
) {
  if (slots.length === 0) return;
  await db.match.createMany({
    data: slots.map((slot) => ({
      tournamentId,
      stageId,
      round: slot.round,
      position: slot.position,
      teamAId: slot.teamAId,
      teamBId: slot.teamBId,
      scoreA: slot.scoreA ?? null,
      scoreB: slot.scoreB ?? null,
      winnerId: slot.winnerId ?? null,
      status: slot.status ?? "READY",
      isBye: slot.isBye ?? false,
    })),
  });
}

export async function generateBracketAction(tournamentId: string, stageId?: string) {
  await requireRole("ORGANIZER");
  const regs = await paidRegistrations(tournamentId);
  if (regs.length < 2) throw new Error("Minimal 2 tim berstatus PAID untuk membuat bagan");

  const drafts = planBracket(paidTeamIds(regs));
  await db.match.deleteMany({ where: { tournamentId, stageId: stageId ?? null } });

  const idMap = new Map<string, string>();
  for (const d of drafts) {
    const row = await db.match.create({
      data: {
        tournamentId,
        stageId: stageId ?? null,
        round: d.round,
        position: d.position,
        teamAId: d.teamAId,
        teamBId: d.teamBId,
        winnerId: d.winnerId,
        status: d.status,
        isBye: d.isBye,
      },
    });
    idMap.set(d.id, row.id);
  }
  for (const d of drafts) {
    if (!d.nextMatchId) continue;
    await db.match.update({
      where: { id: idMap.get(d.id)! },
      data: { nextMatchId: idMap.get(d.nextMatchId)!, nextSlot: d.nextSlot },
    });
  }

  await db.tournament.update({ where: { id: tournamentId }, data: { status: "ONGOING" } });
  revalidatePath(managePath(tournamentId));
  revalidatePath(`/tournaments/${tournamentId}`);
}

const stageSchema = z.object({
  tournamentId: z.string().min(1),
  name: z.string().min(3).max(60),
  format: z.enum(["GROUP", "LEAGUE", "SWISS", "SINGLE_ELIMINATION"]),
  rulesetKey: z.string().min(2).max(20),
  advanceCount: z.coerce.number().int().min(0).max(64),
  groupCount: z.coerce.number().int().min(1).max(8).optional(),
  swissRounds: z.coerce.number().int().min(1).max(10).optional(),
});

async function scheduleFor(format: string, teamIds: string[], formData?: FormData) {
  if (format === "LEAGUE") return leagueSchedule(teamIds);
  if (format === "SWISS") return swissSchedule(teamIds, Number(formData?.get("swissRounds") ?? 3));
  if (format === "GROUP") return groupSchedule(teamIds, Number(formData?.get("groupCount") ?? 2));
  return [];
}

export async function createStageAction(formData: FormData) {
  await requireRole("ORGANIZER");
  const parsed = stageSchema.safeParse({
    tournamentId: formData.get("tournamentId"),
    name: formData.get("name"),
    format: formData.get("format"),
    rulesetKey: formData.get("rulesetKey"),
    advanceCount: formData.get("advanceCount"),
    groupCount: formData.get("groupCount") ?? undefined,
    swissRounds: formData.get("swissRounds") ?? undefined,
  });
  if (!parsed.success) throw new Error("Formulir tahap belum valid");
  const d = parsed.data;

  const last = await db.stage.findFirst({
    where: { tournamentId: d.tournamentId },
    orderBy: { order: "desc" },
  });
  const stage = await db.stage.create({
    data: {
      tournamentId: d.tournamentId,
      name: d.name,
      order: (last?.order ?? 0) + 1,
      format: d.format,
      rulesetKey: d.rulesetKey,
      advanceCount: d.advanceCount,
      status: "ACTIVE",
    },
  });

  const regs = await paidRegistrations(d.tournamentId);
  const teams = splitGroups(
    paidTeamIds(regs),
    d.format === "GROUP" ? Number(d.groupCount ?? 2) : 1
  );
  const groups = d.format === "GROUP" ? teams : [];
  await db.stageTeam.createMany({
    data: paidTeamIds(regs).map((registrationId, index) => ({
      stageId: stage.id,
      registrationId,
      seed: index + 1,
      ...(groups.length > 0
        ? { groupName: groups.find((g) => g.teamIds.includes(registrationId))?.name ?? null }
        : {}),
    })),
  });

  if (d.format === "SINGLE_ELIMINATION") {
    await generateBracketAction(d.tournamentId, stage.id);
  } else {
    const slots = await scheduleFor(d.format, paidTeamIds(regs), formData);
    const groupOf = new Map(
      groups.flatMap((g) => g.teamIds.map((teamId) => [teamId, g.name] as const))
    );
    await writeMatches(
      d.tournamentId,
      stage.id,
      slots.map((slot) => ({ ...slot, groupName: slot.groupName ?? groupOf.get(slot.teamAId) }))
    );
  }

  revalidatePath(managePath(d.tournamentId));
  revalidatePath(`/tournaments/${d.tournamentId}`);
}

export async function generateScheduleAction(formData: FormData) {
  await requireRole("ORGANIZER");
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const stageId = String(formData.get("stageId") ?? "");
  if (!tournamentId || !stageId) throw new Error("Tahap tidak valid");

  const stage = await db.stage.findUnique({ where: { id: stageId } });
  if (!stage) throw new Error("Tahap tidak ditemukan");

  const stageTeams = await db.stageTeam.findMany({
    where: { stageId },
    orderBy: { seed: "asc" },
  });
  const teamIds = stageTeams.length > 0
    ? stageTeams.map((team) => team.registrationId)
    : paidTeamIds(await paidRegistrations(tournamentId));
  if (teamIds.length < 2) throw new Error("Minimal 2 tim PAID di tahap ini");

  await db.match.deleteMany({ where: { tournamentId, stageId } });

  if (stage.format === "SINGLE_ELIMINATION") {
    await generateBracketAction(tournamentId, stageId);
    return;
  }
  const slots = await scheduleFor(stage.format, teamIds, formData);
  await writeMatches(tournamentId, stageId, slots);
  revalidatePath(managePath(tournamentId));
  revalidatePath(`/tournaments/${tournamentId}`);
}

const scoreSchema = z.object({
  matchId: z.string().min(1),
  tournamentId: z.string().min(1),
  scoreA: z.coerce.number().int().min(0).max(99),
  scoreB: z.coerce.number().int().min(0).max(99),
  reason: z.string().max(160).optional(),
});

async function stageStandings(stage: StageRow) {
  const stageTeams = await db.stageTeam.findMany({
    where: { stageId: stage.id },
    include: { registration: { select: { teamName: true } } },
  });
  const matches = await db.match.findMany({ where: { stageId: stage.id } });
  const config = standingConfig(stage.rulesetKey);
  const standingMatches: StandingMatch[] = matches
    .filter((match) => match.teamAId && match.teamBId)
    .map((match) => ({
      id: match.id,
      teamAId: match.teamAId!,
      teamBId: match.teamBId!,
      scoreA: match.scoreA ?? undefined,
      scoreB: match.scoreB ?? undefined,
      round: match.round,
      outcome: match.status === "DONE" ? "COMPLETED" : "PENDING",
    }));
  return calculateStandings({
    teams: stageTeams.map((team) => ({
      id: team.registrationId,
      name: team.registration.teamName,
      paid: true,
    })),
    matches: standingMatches,
    config: {
      pointSystem: config.pointSystem,
      tieBreakOrder: config.tieBreakOrder,
      rules: { incomplete: "IGNORE" },
    },
  });
}

export async function submitOrCorrectMatchScore(formData: FormData) {
  const session = await requireRole("ORGANIZER");
  const parsed = scoreSchema.safeParse({
    matchId: formData.get("matchId"),
    tournamentId: formData.get("tournamentId"),
    scoreA: formData.get("scoreA"),
    scoreB: formData.get("scoreB"),
    reason: formData.get("reason") ?? undefined,
  });
  if (!parsed.success) throw new Error("Skor harus angka 0-99");
  const { matchId, tournamentId, scoreA, scoreB } = parsed.data;

  const match = await db.match.findUnique({ where: { id: matchId } });
  if (!match) throw new Error("Laga tidak ditemukan");
  const stage = match.stageId ? await db.stage.findUnique({ where: { id: match.stageId } }) : null;
  const isKnockout = stage?.format === "SINGLE_ELIMINATION";
  if (isKnockout && scoreA === scoreB) throw new Error("Babak gugur tidak boleh berakhir seri");

  const before = stage ? await stageStandings(stage) : null;

  await db.matchResultLog.create({
    data: {
      matchId,
      previousScoreA: match.scoreA,
      previousScoreB: match.scoreB,
      newScoreA: scoreA,
      newScoreB: scoreB,
      reason:
        parsed.data.reason?.trim() ||
        (match.status === "DONE" ? "Koreksi skor oleh panitia" : "Input skor panitia"),
      changedBy: session.name,
    },
  });

  if (isKnockout) {
    const all = await db.match.findMany({ where: { tournamentId } });
    const next = applyScore(
      all.map((row) => ({
        id: row.id,
        teamAId: row.teamAId,
        teamBId: row.teamBId,
        scoreA: row.scoreA,
        scoreB: row.scoreB,
        winnerId: row.winnerId,
        nextMatchId: row.nextMatchId,
        nextSlot: row.nextSlot,
        status: row.status,
      })),
      matchId,
      scoreA,
      scoreB
    );
    for (const row of next) {
      const original = all.find((item) => item.id === row.id)!;
      if (
        original.scoreA === row.scoreA &&
        original.scoreB === row.scoreB &&
        original.winnerId === row.winnerId &&
        original.teamAId === row.teamAId &&
        original.teamBId === row.teamBId &&
        original.status === row.status
      ) {
        continue;
      }
      await db.match.update({
        where: { id: row.id },
        data: {
          scoreA: row.scoreA,
          scoreB: row.scoreB,
          winnerId: row.winnerId,
          teamAId: row.teamAId,
          teamBId: row.teamBId,
          status: row.status as "PENDING" | "READY" | "DONE",
        },
      });
    }
    const refreshed = await db.match.findMany({ where: { tournamentId } });
    if (isBracketFinished(refreshed)) {
      await db.tournament.update({ where: { id: tournamentId }, data: { status: "FINISHED" } });
    }
  } else {
    await db.match.update({
      where: { id: matchId },
      data: {
        scoreA,
        scoreB,
        winnerId: scoreA === scoreB ? null : scoreA > scoreB ? match.teamAId : match.teamBId,
        status: "DONE",
      },
    });
  }

  let warning = "";
  if (stage && before) {
    const after = await stageStandings({ ...stage });
    const qualifiedBefore = before.standings.slice(0, stage.advanceCount).map((row) => row.teamId);
    const qualifiedAfter = after.standings.slice(0, stage.advanceCount).map((row) => row.teamId);
    const names = new Map(after.standings.map((row) => [row.teamId, row.teamName]));
    const lost = qualifiedBefore.filter((id) => !qualifiedAfter.includes(id));
    const gained = qualifiedAfter.filter((id) => !qualifiedBefore.includes(id));
    if (lost.length > 0 || gained.length > 0) {
      warning = [
        gained.length > 0 ? `Masuk: ${gained.map((id) => names.get(id)).join(", ")}` : "",
        lost.length > 0 ? `Tergeser: ${lost.map((id) => names.get(id)).join(", ")}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
    }
  }

  revalidatePath(managePath(tournamentId));
  revalidatePath(`/tournaments/${tournamentId}`);
  const query = new URLSearchParams();
  if (stage) query.set("stage", stage.id);
  if (warning) query.set("warning", warning);
  redirect(`${managePath(tournamentId)}${query.size > 0 ? `?${query.toString()}` : ""}`);
}

export async function advanceStageAction(formData: FormData) {
  await requireRole("ORGANIZER");
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const stageId = String(formData.get("stageId") ?? "");
  if (!tournamentId || !stageId) throw new Error("Tahap tidak valid");

  const stage = await db.stage.findUnique({ where: { id: stageId } });
  if (!stage) throw new Error("Tahap tidak ditemukan");
  const next = await db.stage.findFirst({
    where: { tournamentId, order: { gt: stage.order } },
    orderBy: { order: "asc" },
  });

  let qualified: string[] = [];
  if (stage.format === "SINGLE_ELIMINATION") {
    const matches = await db.match.findMany({ where: { stageId } });
    qualified = bracketToStandings(matches).slice(0, stage.advanceCount || 1);
  } else {
    const standings = await stageStandings(stage);
    qualified = standings.standings.slice(0, stage.advanceCount).map((row) => row.teamId);
  }

  await db.stage.update({ where: { id: stageId }, data: { status: "COMPLETED" } });

  if (next) {
    await db.stageTeam.deleteMany({ where: { stageId: next.id } });
    const groups = stage.format === "GROUP" ? splitGroups(qualified, 2) : [];
    await db.stageTeam.createMany({
      data: qualified.map((registrationId, index) => ({
        stageId: next.id,
        registrationId,
        seed: index + 1,
        groupName:
          groups.find((group) => group.teamIds.includes(registrationId))?.name ?? null,
      })),
    });
    await db.stage.update({ where: { id: next.id }, data: { status: "ACTIVE" } });

    if (next.format === "SINGLE_ELIMINATION" && qualified.length >= 2) {
      await db.match.deleteMany({ where: { stageId: next.id } });
      const pairs =
        stage.format === "GROUP" && groups.length === 2
          ? crossBracketFromGroups(groups.map((group) => group.teamIds))
          : standingsToCrossBracket(qualified.map((teamId) => ({ teamId })));
      await writeMatches(
        tournamentId,
        next.id,
        pairs.map((pair, index) => ({
          teamAId: pair.teamAId,
          teamBId: pair.teamBId,
          round: 1,
          position: index,
          status: pair.teamAId && pair.teamBId ? "READY" : "PENDING",
          isBye: !pair.teamAId || !pair.teamBId,
        }))
      );
    }
  }

  revalidatePath(managePath(tournamentId));
  revalidatePath(`/tournaments/${tournamentId}`);
  redirect(`${managePath(tournamentId)}?stage=${next?.id ?? stageId}`);
}

export async function generateLegacyBracketAction(formData: FormData) {
  const tournamentId = String(formData.get("tournamentId") ?? "");
  await generateBracketAction(tournamentId);
}

