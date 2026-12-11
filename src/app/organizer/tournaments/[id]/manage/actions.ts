"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  applyScore,
  isBracketFinished,
  isStageComplete,
  isStandingsFinished,
  nextRoundPairs,
  paidTeamIds,
  planBracket,
} from "@/lib/bracket-engine";
import { groupSchedule, leagueSchedule, swissSchedule, splitGroups, type ScheduleSlot } from "@/lib/stage-schedule";
import { bracketToStandings, firstRoundSlots } from "@/lib/stage-transition";
import { rulesetForGame, standingConfig } from "@/lib/rulesets";
import { calculateStandings, type StandingMatch } from "@/lib/standings";
import { requireTournamentOwner } from "@/lib/session";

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

const setTournamentStatus = (id: string, status: "ONGOING" | "FINISHED") =>
  db.tournament.update({ where: { id }, data: { status } });

const hasStageAfter = async (tournamentId: string, order: number) =>
  (await db.stage.count({ where: { tournamentId, order: { gt: order } } })) > 0;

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

/** Hanya babak 1; semifinal/final dibuat setelah babak sebelumnya tuntas. */
async function writeFirstRound(tournamentId: string, stageId: string, fromFormat: string, qualified: string[]) {
  await db.match.deleteMany({ where: { stageId } });
  await writeMatches(tournamentId, stageId, firstRoundSlots(fromFormat, qualified));
}

async function qualifiedFrom(stage: StageRow) {
  if (stage.format === "SINGLE_ELIMINATION") {
    const matches = await db.match.findMany({ where: { stageId: stage.id } });
    return bracketToStandings(matches).slice(0, stage.advanceCount || 1);
  }
  const { standings } = await stageStandings(stage);
  return standings.slice(0, stage.advanceCount).map((row) => row.teamId);
}

/** Masukkan tim yang lolos ke tahap berikutnya. */
async function fillStage(next: StageRow, fromFormat: string, qualified: string[]) {
  await db.stageTeam.deleteMany({ where: { stageId: next.id } });
  const groups = fromFormat === "GROUP" ? splitGroups(qualified, 2) : [];
  await db.stageTeam.createMany({
    data: qualified.map((registrationId, index) => ({
      stageId: next.id,
      registrationId,
      seed: index + 1,
      groupName: groups.find((group) => group.teamIds.includes(registrationId))?.name ?? null,
    })),
  });
  await db.stage.update({ where: { id: next.id }, data: { status: "ACTIVE" } });
  if (next.format === "SINGLE_ELIMINATION") {
    await writeFirstRound(next.tournamentId, next.id, fromFormat, qualified);
  }
}

export async function generateBracketAction(tournamentId: string, stageId?: string) {
  await requireTournamentOwner(tournamentId);
  if (stageId && !(await db.stage.count({ where: { id: stageId, tournamentId } }))) throw new Error("Tahap tidak ditemukan");
  const regs = await paidRegistrations(tournamentId);
  if (regs.length < 2) redirect(`${managePath(tournamentId)}?err=tim`);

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
  const parsed = stageSchema.safeParse({
    tournamentId: formData.get("tournamentId"),
    name: formData.get("name"),
    format: formData.get("format"),
    rulesetKey: formData.get("rulesetKey"),
    advanceCount: formData.get("advanceCount"),
    groupCount: formData.get("groupCount") ?? undefined,
    swissRounds: formData.get("swissRounds") ?? undefined,
  });
  if (!parsed.success) redirect(`${managePath(String(formData.get("tournamentId")))}?err=form`);
  const d = parsed.data;
  await requireTournamentOwner(d.tournamentId);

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
      // Menunggu sampai tahap sebelumnya dikunci; baru saat itu tim yang lolos masuk.
      status: last && last.status !== "COMPLETED" ? "UPCOMING" : "ACTIVE",
    },
  });
  if (stage.status === "UPCOMING") {
    revalidatePath(managePath(d.tournamentId));
    revalidatePath(`/tournaments/${d.tournamentId}`);
    redirect(`${managePath(d.tournamentId)}?ok=tahap`);
  }

  const teamIds = last ? await qualifiedFrom(last) : paidTeamIds(await paidRegistrations(d.tournamentId));
  const teams = splitGroups(
    teamIds,
    d.format === "GROUP" ? Number(d.groupCount ?? 2) : 1
  );
  const groups = d.format === "GROUP" ? teams : [];
  await db.stageTeam.createMany({
    data: teamIds.map((registrationId, index) => ({
      stageId: stage.id,
      registrationId,
      seed: index + 1,
      ...(groups.length > 0
        ? { groupName: groups.find((g) => g.teamIds.includes(registrationId))?.name ?? null }
        : {}),
    })),
  });

  if (d.format === "SINGLE_ELIMINATION") {
    if (last) {
      await writeFirstRound(d.tournamentId, stage.id, last.format, teamIds);
      if (teamIds.length >= 2) await setTournamentStatus(d.tournamentId, "ONGOING");
    } else {
      await generateBracketAction(d.tournamentId, stage.id);
    }
  } else {
    const slots = await scheduleFor(d.format, teamIds, formData);
    const groupOf = new Map(
      groups.flatMap((g) => g.teamIds.map((teamId) => [teamId, g.name] as const))
    );
    await writeMatches(
      d.tournamentId,
      stage.id,
      slots.map((slot) => ({ ...slot, groupName: slot.groupName ?? groupOf.get(slot.teamAId) }))
    );
    if (slots.length > 0) await setTournamentStatus(d.tournamentId, "ONGOING");
  }

  revalidatePath(managePath(d.tournamentId));
  revalidatePath(`/tournaments/${d.tournamentId}`);
  redirect(`${managePath(d.tournamentId)}?ok=tahap`);
}

export async function generateScheduleAction(formData: FormData) {
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const stageId = String(formData.get("stageId") ?? "");
  if (!tournamentId || !stageId) throw new Error("Tahap tidak valid");
  await requireTournamentOwner(tournamentId);

  const stage = await db.stage.findFirst({ where: { id: stageId, tournamentId } });
  if (!stage) throw new Error("Tahap tidak ditemukan");
  if (stage.status === "UPCOMING") throw new Error("Tahap sebelumnya belum dikunci");

  const stageTeams = await db.stageTeam.findMany({
    where: { stageId },
    orderBy: { seed: "asc" },
  });
  const teamIds = stageTeams.length > 0
    ? stageTeams.map((team) => team.registrationId)
    : paidTeamIds(await paidRegistrations(tournamentId));
  const done = `${managePath(tournamentId)}?stage=${stageId}&ok=jadwal`;
  if (teamIds.length < 2) redirect(`${managePath(tournamentId)}?stage=${stageId}&err=tim`);

  await db.match.deleteMany({ where: { tournamentId, stageId } });

  if (stage.format === "SINGLE_ELIMINATION") {
    const previous = await db.stage.findFirst({
      where: { tournamentId, order: { lt: stage.order } },
      orderBy: { order: "desc" },
    });
    if (!previous) {
      await generateBracketAction(tournamentId, stageId);
      redirect(done);
    }
    await writeFirstRound(tournamentId, stageId, previous.format, teamIds);
    await setTournamentStatus(tournamentId, "ONGOING");
    revalidatePath(managePath(tournamentId));
    revalidatePath(`/tournaments/${tournamentId}`);
    redirect(done);
  }
  const slots = await scheduleFor(stage.format, teamIds, formData);
  await writeMatches(tournamentId, stageId, slots);
  if (slots.length > 0) await setTournamentStatus(tournamentId, "ONGOING");
  revalidatePath(managePath(tournamentId));
  revalidatePath(`/tournaments/${tournamentId}`);
  redirect(done);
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
  const parsed = scoreSchema.safeParse({
    matchId: formData.get("matchId"),
    tournamentId: formData.get("tournamentId"),
    scoreA: formData.get("scoreA"),
    scoreB: formData.get("scoreB"),
    reason: formData.get("reason") ?? undefined,
  });
  if (!parsed.success) redirect(`${managePath(String(formData.get("tournamentId")))}?err=skor`);
  const { matchId, tournamentId, scoreA, scoreB } = parsed.data;

  const session = await requireTournamentOwner(tournamentId);

  const match = await db.match.findFirst({ where: { id: matchId, tournamentId } });
  if (!match) throw new Error("Laga tidak ditemukan");
  const stage = match.stageId ? await db.stage.findUnique({ where: { id: match.stageId } }) : null;
  const isKnockout = stage?.format === "SINGLE_ELIMINATION";
  if (isKnockout && scoreA === scoreB) redirect(`${managePath(tournamentId)}?stage=${match.stageId}&err=seri`);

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
    // Hanya laga bagan ini: ronde liga/grup tidak boleh ikut menentukan final.
    const bracket = await db.match.findMany({ where: { tournamentId, stageId: match.stageId } });
    for (const { fromA, fromB, ...pair } of nextRoundPairs(bracket)) {
      const created = await db.match.create({
        data: { ...pair, tournamentId, stageId: match.stageId, status: "READY" },
      });
      await db.match.update({ where: { id: fromA }, data: { nextMatchId: created.id, nextSlot: "A" } });
      await db.match.update({ where: { id: fromB }, data: { nextMatchId: created.id, nextSlot: "B" } });
    }
    // Selesai ditetapkan saat tahap dikunci; bagan lama tanpa tahap tidak punya tombol kunci.
    if (!isBracketFinished(bracket)) {
      await db.tournament.updateMany({ where: { id: tournamentId, status: "FINISHED" }, data: { status: "ONGOING" } });
    } else if (!stage || (stage.status === "COMPLETED" && !(await hasStageAfter(tournamentId, stage.order)))) {
      await setTournamentStatus(tournamentId, "FINISHED");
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
    await db.tournament.updateMany({ where: { id: tournamentId, status: "OPEN" }, data: { status: "ONGOING" } });
    if (stage) {
      const matches = await db.match.findMany({ where: { stageId: stage.id } });
      if (isStandingsFinished(stage.status, await hasStageAfter(tournamentId, stage.order), matches)) {
        await setTournamentStatus(tournamentId, "FINISHED");
      }
    }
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
  const query = new URLSearchParams({ ok: "skor" });
  if (stage) query.set("stage", stage.id);
  if (warning) query.set("warning", warning);
  redirect(`${managePath(tournamentId)}?${query}`);
}

export async function advanceStageAction(formData: FormData) {
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const stageId = String(formData.get("stageId") ?? "");
  if (!tournamentId || !stageId) throw new Error("Tahap tidak valid");
  await requireTournamentOwner(tournamentId);

  const stage = await db.stage.findFirst({ where: { id: stageId, tournamentId } });
  if (!stage) throw new Error("Tahap tidak ditemukan");
  if (stage.status !== "ACTIVE") throw new Error("Tahap ini tidak sedang berjalan");
  if (!isStageComplete(stage.format, await db.match.findMany({ where: { stageId } }))) {
    redirect(`${managePath(tournamentId)}?stage=${stageId}&err=belum`);
  }
  const next = await db.stage.findFirst({
    where: { tournamentId, order: { gt: stage.order } },
    orderBy: { order: "asc" },
  });
  const qualified = await qualifiedFrom(stage);

  await db.stage.update({ where: { id: stageId }, data: { status: "COMPLETED" } });
  if (next) await fillStage(next, stage.format, qualified);
  else await setTournamentStatus(tournamentId, "FINISHED");

  revalidatePath(managePath(tournamentId));
  revalidatePath(`/tournaments/${tournamentId}`);
  redirect(`${managePath(tournamentId)}?stage=${next?.id ?? stageId}&ok=kunci`);
}

export async function generateLegacyBracketAction(formData: FormData) {
  const tournamentId = String(formData.get("tournamentId") ?? "");
  await requireTournamentOwner(tournamentId);
  // Bagan lama tanpa tahap tetap disusun ulang seperti semula.
  if (await db.match.count({ where: { tournamentId, stageId: null } })) return generateBracketAction(tournamentId);
  if (await db.stage.count({ where: { tournamentId } })) return;
  if ((await paidRegistrations(tournamentId)).length < 2) {
    redirect(`${managePath(tournamentId)}?err=tim`);
  }
  // Dibuat sebagai tahap agar bisa dikunci seperti tahap lain.
  const stage = new FormData();
  for (const [key, value] of Object.entries({
    tournamentId,
    name: "Babak Gugur",
    format: "SINGLE_ELIMINATION",
    rulesetKey: rulesetForGame((await db.tournament.findUniqueOrThrow({ where: { id: tournamentId } })).game).key,
    advanceCount: "1",
  })) stage.set(key, value);
  await createStageAction(stage);
}

