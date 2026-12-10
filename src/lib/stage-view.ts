import { standingConfig } from "./rulesets";
import { applyDisqualification, calculateStandings, qualificationOdds, type StandingMatch, type StandingsResult } from "./standings";

export type StageViewInput = {
  stage: { format: string; rulesetKey: string; advanceCount: number };
  teams: Array<{ registrationId: string; teamName: string; disqualified?: boolean }>;
  matches: Array<{
    id: string;
    teamAId: string | null;
    teamBId: string | null;
    scoreA: number | null;
    scoreB: number | null;
    round: number;
    status: string;
  }>;
};

export type StageView = {
  standings: StandingsResult;
  odds: Record<string, number>;
  oddsMethod?: "EXHAUSTIVE" | "MONTE_CARLO";
  remainingCount: number;
  isKnockout: boolean;
  disqualified: string[];
};

/** Satu sumber kebenaran klasemen per tahap, dipakai halaman panitia & publik. */
export function computeStageView({ stage, teams, matches }: StageViewInput): StageView {
  const config = standingConfig(stage.rulesetKey);
  const isKnockout = stage.format === "SINGLE_ELIMINATION";
  const disqualified = teams.filter((team) => team.disqualified).map((team) => team.registrationId);
  const baseMatches: StandingMatch[] = matches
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
  const standingMatches = disqualified.reduce(
    (current, teamId) => applyDisqualification(teamId, current),
    baseMatches
  );

  const calculated = calculateStandings({
    teams: teams.map((team) => ({ id: team.registrationId, name: team.teamName, paid: true })),
    matches: standingMatches,
    config: {
      pointSystem: config.pointSystem,
      tieBreakOrder: config.tieBreakOrder,
      rules: { incomplete: "IGNORE" },
    },
  });

  const remaining = matches.filter(
    (match) => match.status !== "DONE" && match.teamAId && match.teamBId
  );
  // Undian hanya relevan untuk urutan akhir klasemen: bukan bagan, dan setelah semua laga tuntas.
  const standings = { ...calculated, needsLot: !isKnockout && remaining.length === 0 && calculated.needsLot };
  const canSimulate =
    !isKnockout && stage.advanceCount > 0 && remaining.length > 0 && teams.length > stage.advanceCount;

  if (!canSimulate) {
    return { standings, odds: {}, remainingCount: remaining.length, isKnockout, disqualified };
  }

  const result = qualificationOdds({
    teams: teams.map((team) => ({ id: team.registrationId, name: team.teamName })),
    matches: standingMatches,
    config: {
      pointSystem: config.pointSystem,
      tieBreakOrder: config.tieBreakOrder,
      rules: { incomplete: "IGNORE" },
    },
    remainingMatches: remaining.map((match) => ({
      id: match.id,
      teamAId: match.teamAId!,
      teamBId: match.teamBId!,
      round: match.round,
    })),
    qualifyCount: stage.advanceCount,
  });

  return {
    standings,
    odds: Object.fromEntries(result.odds.map((item) => [item.teamId, item.probability])),
    oddsMethod: result.method,
    remainingCount: remaining.length,
    isKnockout,
    disqualified,
  };
}
