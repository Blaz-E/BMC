export type TieBreakCriterion =
  | "POINTS"
  | "HEAD_TO_HEAD"
  | "HEAD_TO_HEAD_POINTS"
  | "HEAD_TO_HEAD_SCORE_DIFFERENCE"
  | "HEAD_TO_HEAD_SCORED"
  | "SCORE_DIFFERENCE"
  | "SCORED"
  | "BUCHHOLZ"
  | "SONNEBORN_BERGER"
  | "LOT";

export type MatchOutcome =
  | "COMPLETED"
  | "PENDING"
  | "DRAW"
  | "WALKOVER_A"
  | "WALKOVER_B"
  | "DISQUALIFIED_A"
  | "DISQUALIFIED_B";

export interface TeamInput {
  id: string;
  name?: string;
  paid?: boolean;
  rating?: number;
}

export interface StandingMatch {
  id: string;
  teamAId: string;
  teamBId: string;
  scoreA?: number;
  scoreB?: number;
  round?: number;
  outcome?: MatchOutcome;
}

export interface PointSystem {
  win: number;
  draw: number;
  loss: number;
}

export interface StandingRules {
  walkoverScore: { winner: number; loser: number };
  disqualification: "FORFEIT" | "IGNORE";
  incomplete: "IGNORE" | "DRAW" | "WALKOVER_A" | "WALKOVER_B";
}

export interface StandingConfig {
  pointSystem: PointSystem;
  tieBreakOrder: TieBreakCriterion[];
  rules: StandingRules;
}

export interface StandingConfigInput {
  pointSystem?: Partial<PointSystem>;
  tieBreakOrder?: TieBreakCriterion[];
  rules?: Partial<Omit<StandingRules, "walkoverScore">> & {
    walkoverScore?: Partial<StandingRules["walkoverScore"]>;
  };
}

export interface LotRecord {
  id: string;
  orderedTeamIds: string[];
}

export interface StandingInput {
  teams: TeamInput[];
  matches: StandingMatch[];
  config?: StandingConfigInput;
  lotRecords?: LotRecord[];
}

export interface StandingRow {
  rank: number;
  teamId: string;
  teamName: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  scored: number;
  conceded: number;
  scoreDifference: number;
  buchholz: number;
  sonnebornBerger: number;
}

export interface RankingExplanation {
  aboveTeamId: string;
  belowTeamId: string;
  reason: string;
}

export interface StandingsResult {
  standings: StandingRow[];
  countedMatchCount: number;
  ignoredMatchCount: number;
  appliedLotId?: string;
  needsLot: boolean;
  explanations: RankingExplanation[];
}

export interface QualificationOddsInput extends StandingInput {
  remainingMatches: Array<Pick<StandingMatch, "id" | "teamAId" | "teamBId" | "round">>;
  qualifyCount: number;
  drawProbability?: number;
  rng?: () => number;
}

export interface QualificationOddsResult {
  method: "EXHAUSTIVE" | "MONTE_CARLO";
  scenarios: number;
  odds: Array<{ teamId: string; probability: number }>;
}

type OfficialMatch = Required<Pick<StandingMatch, "id" | "teamAId" | "teamBId">> & {
  scoreA: number;
  scoreB: number;
};

type MutableStats = Omit<StandingRow, "rank" | "teamName" | "buchholz" | "sonnebornBerger">;

type Separation = {
  criterion: TieBreakCriterion;
  group: string[];
  aboveValue: number;
  belowValue: number;
};

const DEFAULT_CONFIG: StandingConfig = {
  pointSystem: { win: 3, draw: 1, loss: 0 },
  tieBreakOrder: ["POINTS", "HEAD_TO_HEAD_POINTS", "HEAD_TO_HEAD_SCORE_DIFFERENCE", "HEAD_TO_HEAD_SCORED", "SCORE_DIFFERENCE", "SCORED", "LOT"],
  rules: {
    walkoverScore: { winner: 3, loser: 0 },
    disqualification: "FORFEIT",
    incomplete: "IGNORE",
  },
};

function resolveConfig(input?: StandingConfigInput): StandingConfig {
  return {
    pointSystem: { ...DEFAULT_CONFIG.pointSystem, ...input?.pointSystem },
    tieBreakOrder: input?.tieBreakOrder ? [...input.tieBreakOrder] : [...DEFAULT_CONFIG.tieBreakOrder],
    rules: {
      ...DEFAULT_CONFIG.rules,
      ...input?.rules,
      walkoverScore: { ...DEFAULT_CONFIG.rules.walkoverScore, ...input?.rules?.walkoverScore },
    },
  };
}

function isHeadToHead(criterion: TieBreakCriterion): boolean {
  return criterion === "HEAD_TO_HEAD" || criterion.startsWith("HEAD_TO_HEAD_");
}

function resultPoints(scoreA: number, scoreB: number, points: PointSystem): [number, number] {
  if (scoreA > scoreB) return [points.win, points.loss];
  if (scoreA < scoreB) return [points.loss, points.win];
  return [points.draw, points.draw];
}

function normalizeMatches(input: StandingInput, eligible: Set<string>, config: StandingConfig): { matches: OfficialMatch[]; ignored: number } {
  const matches: OfficialMatch[] = [];
  let ignored = 0;
  for (const source of input.matches) {
    if (!eligible.has(source.teamAId) || !eligible.has(source.teamBId) || source.teamAId === source.teamBId) {
      ignored += 1;
      continue;
    }
    let outcome: MatchOutcome = source.outcome ?? "COMPLETED";
    if ((outcome === "COMPLETED" && (source.scoreA === undefined || source.scoreB === undefined)) || outcome === "PENDING") {
      if (config.rules.incomplete === "IGNORE") {
        ignored += 1;
        continue;
      }
      outcome = config.rules.incomplete;
    }
    
    if ((outcome === "DISQUALIFIED_A" || outcome === "DISQUALIFIED_B") && config.rules.disqualification === "IGNORE") {
      ignored += 1;
      continue;
    }
    if (outcome === "COMPLETED") {
      if (!Number.isFinite(source.scoreA) || !Number.isFinite(source.scoreB) || (source.scoreA as number) < 0 || (source.scoreB as number) < 0) {
        ignored += 1;
        continue;
      }
      matches.push({ id: source.id, teamAId: source.teamAId, teamBId: source.teamBId, scoreA: source.scoreA as number, scoreB: source.scoreB as number });
      continue;
    }
    if (outcome === "DRAW") {
      const hasValidScores =
        source.outcome === "DRAW" &&
        Number.isFinite(source.scoreA) &&
        Number.isFinite(source.scoreB) &&
        (source.scoreA as number) >= 0 &&
        (source.scoreB as number) >= 0 &&
        source.scoreA === source.scoreB;
      matches.push({
        id: source.id,
        teamAId: source.teamAId,
        teamBId: source.teamBId,
        scoreA: hasValidScores ? (source.scoreA as number) : 0,
        scoreB: hasValidScores ? (source.scoreB as number) : 0,
      });
      continue;
    }
    const winnerIsA = outcome === "WALKOVER_A" || outcome === "DISQUALIFIED_B";
    const { winner, loser } = config.rules.walkoverScore;
    matches.push({ id: source.id, teamAId: source.teamAId, teamBId: source.teamBId, scoreA: winnerIsA ? winner : loser, scoreB: winnerIsA ? loser : winner });
  }
  return { matches, ignored };
}

function blankStats(teamId: string): MutableStats {
  return { teamId, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scored: 0, conceded: 0, scoreDifference: 0 };
}

function buildStats(teamIds: string[], matches: OfficialMatch[], pointSystem: PointSystem): Map<string, MutableStats> {
  const stats = new Map(teamIds.map((id) => [id, blankStats(id)]));
  for (const match of matches) {
    const a = stats.get(match.teamAId);
    const b = stats.get(match.teamBId);
    if (!a || !b) continue;
    const [aPoints, bPoints] = resultPoints(match.scoreA, match.scoreB, pointSystem);
    a.played += 1;
    b.played += 1;
    a.points += aPoints;
    b.points += bPoints;
    a.scored += match.scoreA;
    a.conceded += match.scoreB;
    b.scored += match.scoreB;
    b.conceded += match.scoreA;
    if (match.scoreA > match.scoreB) {
      a.wins += 1;
      b.losses += 1;
    } else if (match.scoreA < match.scoreB) {
      b.wins += 1;
      a.losses += 1;
    } else {
      a.draws += 1;
      b.draws += 1;
    }
  }
  for (const stat of stats.values()) stat.scoreDifference = stat.scored - stat.conceded;
  return stats;
}

function h2hValue(criterion: TieBreakCriterion, teamId: string, group: Set<string>, matches: OfficialMatch[], pointSystem: PointSystem): number {
  const direct = matches.filter((match) => group.has(match.teamAId) && group.has(match.teamBId));
  const stats = buildStats([...group], direct, pointSystem).get(teamId)!;
  if (criterion === "HEAD_TO_HEAD_SCORED") return stats.scored;
  if (criterion === "HEAD_TO_HEAD_SCORE_DIFFERENCE") return stats.scoreDifference;
  return stats.points;
}

function scoreForCriterion(
  criterion: TieBreakCriterion,
  teamId: string,
  group: string[],
  stats: Map<string, MutableStats>,
  matches: OfficialMatch[],
  pointSystem: PointSystem,
  buchholz: Map<string, number>,
  sonnebornBerger: Map<string, number>,
  lotPosition: Map<string, number>,
): number {
  if (isHeadToHead(criterion)) return h2hValue(criterion, teamId, new Set(group), matches, pointSystem);
  const row = stats.get(teamId)!;
  if (criterion === "SCORE_DIFFERENCE") return row.scoreDifference;
  if (criterion === "SCORED") return row.scored;
  if (criterion === "BUCHHOLZ") return buchholz.get(teamId) ?? 0;
  if (criterion === "SONNEBORN_BERGER") return sonnebornBerger.get(teamId) ?? 0;
  if (criterion === "LOT") return -(lotPosition.get(teamId) ?? Number.MAX_SAFE_INTEGER);
  return row.points;
}

function criterionLabel(criterion: TieBreakCriterion): string {
  const labels: Record<TieBreakCriterion, string> = {
    POINTS: "Poin",
    HEAD_TO_HEAD: "Mini-tabel pertemuan langsung (poin)",
    HEAD_TO_HEAD_POINTS: "Mini-tabel pertemuan langsung (poin)",
    HEAD_TO_HEAD_SCORE_DIFFERENCE: "Mini-tabel pertemuan langsung (selisih skor)",
    HEAD_TO_HEAD_SCORED: "Mini-tabel pertemuan langsung (skor cetak)",
    SCORE_DIFFERENCE: "Selisih skor",
    SCORED: "Skor cetak",
    BUCHHOLZ: "Buchholz",
    SONNEBORN_BERGER: "Sonneborn-Berger",
    LOT: "Undian tercatat",
  };
  return labels[criterion];
}

function calculateSwissValues(teamIds: string[], matches: OfficialMatch[], stats: Map<string, MutableStats>): { buchholz: Map<string, number>; sonnebornBerger: Map<string, number> } {
  const buchholz = new Map(teamIds.map((id) => [id, 0]));
  const sonnebornBerger = new Map(teamIds.map((id) => [id, 0]));
  for (const match of matches) {
    const aPoints = stats.get(match.teamAId)?.points ?? 0;
    const bPoints = stats.get(match.teamBId)?.points ?? 0;
    buchholz.set(match.teamAId, (buchholz.get(match.teamAId) ?? 0) + bPoints);
    buchholz.set(match.teamBId, (buchholz.get(match.teamBId) ?? 0) + aPoints);
    if (match.scoreA > match.scoreB) {
      sonnebornBerger.set(match.teamAId, (sonnebornBerger.get(match.teamAId) ?? 0) + bPoints);
    } else if (match.scoreA < match.scoreB) {
      sonnebornBerger.set(match.teamBId, (sonnebornBerger.get(match.teamBId) ?? 0) + aPoints);
    } else {
      sonnebornBerger.set(match.teamAId, (sonnebornBerger.get(match.teamAId) ?? 0) + bPoints / 2);
      sonnebornBerger.set(match.teamBId, (sonnebornBerger.get(match.teamBId) ?? 0) + aPoints / 2);
    }
  }
  return { buchholz, sonnebornBerger };
}

function rankTeamIds(
  teamIds: string[],
  config: StandingConfig,
  stats: Map<string, MutableStats>,
  matches: OfficialMatch[],
  buchholz: Map<string, number>,
  sonnebornBerger: Map<string, number>,
  lotPosition: Map<string, number>,
): { ids: string[]; separations: Map<string, Separation>; needsLot: boolean } {
  const separations = new Map<string, Separation>();
  const h2hStart = config.tieBreakOrder.findIndex(isHeadToHead);
  const stablePosition = new Map(teamIds.map((id, index) => [id, index]));
  let needsLot = false;

  const resolve = (group: string[], criterionIndex: number): string[] => {
    if (group.length < 2) return group;
    if (criterionIndex >= config.tieBreakOrder.length) {
      needsLot = true;
      return [...group].sort((a, b) => (stablePosition.get(a)! - stablePosition.get(b)!));
    }
    const criterion = config.tieBreakOrder[criterionIndex]!;
    const values = new Map(group.map((id) => [id, scoreForCriterion(criterion, id, group, stats, matches, config.pointSystem, buchholz, sonnebornBerger, lotPosition)]));
    const buckets = new Map<number, string[]>();
    for (const id of group) {
      const value = values.get(id)!;
      const bucket = buckets.get(value) ?? [];
      bucket.push(id);
      buckets.set(value, bucket);
    }
    const orderedBuckets = [...buckets.entries()].sort(([left], [right]) => right - left);
    if (orderedBuckets.length === 1) return resolve(group, criterionIndex + 1);

    const rankedBuckets = orderedBuckets.map(([value, ids]) => ({
      value,
      ids: ids.length > 1 && isHeadToHead(criterion) && h2hStart >= 0
        ? resolve(ids, h2hStart)
        : resolve(ids, criterionIndex + 1),
    }));
    for (let index = 0; index < rankedBuckets.length - 1; index += 1) {
      const above = rankedBuckets[index]!;
      const below = rankedBuckets[index + 1]!;
      const aboveId = above.ids[above.ids.length - 1]!;
      const belowId = below.ids[0]!;
      separations.set(`${aboveId}|${belowId}`, { criterion, group: [...group], aboveValue: above.value, belowValue: below.value });
    }
    return rankedBuckets.flatMap((bucket) => bucket.ids);
  };

  return { ids: resolve(teamIds, 0), separations, needsLot };
}

export function applyDisqualification(teamId: string, matches: StandingMatch[]): StandingMatch[] {
  return matches.map((match) => {
    if (match.teamAId === teamId && match.teamBId !== teamId) {
      const updated: StandingMatch = { ...match, outcome: "DISQUALIFIED_A" };
      delete updated.scoreA;
      delete updated.scoreB;
      return updated;
    }
    if (match.teamBId === teamId && match.teamAId !== teamId) {
      const updated: StandingMatch = { ...match, outcome: "DISQUALIFIED_B" };
      delete updated.scoreA;
      delete updated.scoreB;
      return updated;
    }
    return { ...match };
  });
}

export function calculateStandings(input: StandingInput): StandingsResult {
  const config = resolveConfig(input.config);
  const eligibleTeams = input.teams.filter((team) => team.paid !== false);
  const teamIds = eligibleTeams.map((team) => team.id);
  const eligible = new Set(teamIds);
  const { matches, ignored } = normalizeMatches(input, eligible, config);
  const stats = buildStats(teamIds, matches, config.pointSystem);
  const { buchholz, sonnebornBerger } = calculateSwissValues(teamIds, matches, stats);
  const latestLot = input.lotRecords?.at(-1);
  const lotPosition = new Map((latestLot?.orderedTeamIds ?? []).map((id, index) => [id, index]));
  const ranked = rankTeamIds(teamIds, config, stats, matches, buchholz, sonnebornBerger, lotPosition);
  const names = new Map(eligibleTeams.map((team) => [team.id, team.name ?? team.id]));
  const standings = ranked.ids.map((teamId, index) => ({
    rank: index + 1,
    teamName: names.get(teamId) ?? teamId,
    ...stats.get(teamId)!,
    buchholz: buchholz.get(teamId) ?? 0,
    sonnebornBerger: sonnebornBerger.get(teamId) ?? 0,
  }));
  const explanations: RankingExplanation[] = [];
  for (let index = 0; index < ranked.ids.length - 1; index += 1) {
    const aboveTeamId = ranked.ids[index]!;
    const belowTeamId = ranked.ids[index + 1]!;
    const separation = ranked.separations.get(`${aboveTeamId}|${belowTeamId}`);
    const reason = separation
      ? `${criterionLabel(separation.criterion)}: ${names.get(aboveTeamId) ?? aboveTeamId} (${separation.aboveValue}) di atas ${names.get(belowTeamId) ?? belowTeamId} (${separation.belowValue}).`
      : `Urutan stabil pendaftaran: semua kriteria dan undian tercatat bernilai sama.`;
    explanations.push({ aboveTeamId, belowTeamId, reason });
  }
  return {
    standings,
    countedMatchCount: matches.length,
    ignoredMatchCount: ignored,
    ...(latestLot ? { appliedLotId: latestLot.id } : {}),
    needsLot: ranked.needsLot,
    explanations,
  };
}

export function explainRanking(result: StandingsResult): RankingExplanation[] {
  return result.explanations.map((item) => ({ ...item }));
}

function eloWinProbability(ratingA: number, ratingB: number): number {
  return 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
}

function completedSimulationMatch(match: QualificationOddsInput["remainingMatches"][number], outcome: "A" | "DRAW" | "B"): StandingMatch {
  if (outcome === "A") return { ...match, scoreA: 1, scoreB: 0, outcome: "COMPLETED" };
  if (outcome === "B") return { ...match, scoreA: 0, scoreB: 1, outcome: "COMPLETED" };
  return { ...match, scoreA: 0, scoreB: 0, outcome: "COMPLETED" };
}

function qualificationFromMatches(input: QualificationOddsInput, matches: StandingMatch[], wins: Map<string, number>, weight: number): void {
  const ranking = calculateStandings({ teams: input.teams, matches, config: input.config, lotRecords: input.lotRecords });
  const count = Math.min(Math.max(0, input.qualifyCount), ranking.standings.length);
  for (const row of ranking.standings.slice(0, count)) wins.set(row.teamId, (wins.get(row.teamId) ?? 0) + weight);
}

const MAX_EXHAUSTIVE_SCENARIOS = 6561;

export function qualificationOdds(input: QualificationOddsInput): QualificationOddsResult {
  const eligibleTeams = input.teams.filter((team) => team.paid !== false);
  const eligible = new Set(eligibleTeams.map((team) => team.id));
  const remaining = input.remainingMatches.filter((match) => eligible.has(match.teamAId) && eligible.has(match.teamBId));
  const drawProbability = Math.min(1, Math.max(0, input.drawProbability ?? 0));
  const rating = new Map(eligibleTeams.map((team) => [team.id, team.rating ?? 1500]));
  const wins = new Map(eligibleTeams.map((team) => [team.id, 0]));
  const baseMatches = input.matches.map((match) => ({ ...match }));
  const outcomesPerMatch = drawProbability > 0 ? 3 : 2;

  if (outcomesPerMatch ** remaining.length <= MAX_EXHAUSTIVE_SCENARIOS) {
    const produced: StandingMatch[] = [];
    const walk = (index: number, probability: number): void => {
      if (probability === 0) return;
      if (index === remaining.length) {
        qualificationFromMatches(input, [...baseMatches, ...produced], wins, probability);
        return;
      }
      const match = remaining[index]!;
      const winA = eloWinProbability(rating.get(match.teamAId) ?? 1500, rating.get(match.teamBId) ?? 1500);
      const branches: Array<["A" | "DRAW" | "B", number]> = [
        ["A", (1 - drawProbability) * winA],
        ["DRAW", drawProbability],
        ["B", (1 - drawProbability) * (1 - winA)],
      ];
      for (const [outcome, weight] of branches) {
        if (weight === 0) continue;
        produced.push(completedSimulationMatch(match, outcome));
        walk(index + 1, probability * weight);
        produced.pop();
      }
    };
    walk(0, 1);
    return {
      method: "EXHAUSTIVE",
      scenarios: outcomesPerMatch ** remaining.length,
      odds: eligibleTeams.map((team) => ({ teamId: team.id, probability: wins.get(team.id) ?? 0 })),
    };
  }

  const rng = input.rng ?? Math.random;
  const simulations = 10_000;
  for (let simulation = 0; simulation < simulations; simulation += 1) {
    const produced = remaining.map((match) => {
      const winA = eloWinProbability(rating.get(match.teamAId) ?? 1500, rating.get(match.teamBId) ?? 1500);
      const value = rng();
      if (value < (1 - drawProbability) * winA) return completedSimulationMatch(match, "A");
      if (value < (1 - drawProbability) * winA + drawProbability) return completedSimulationMatch(match, "DRAW");
      return completedSimulationMatch(match, "B");
    });
    qualificationFromMatches(input, [...baseMatches, ...produced], wins, 1 / simulations);
  }
  return {
    method: "MONTE_CARLO",
    scenarios: simulations,
    odds: eligibleTeams.map((team) => ({ teamId: team.id, probability: wins.get(team.id) ?? 0 })),
  };
}

// export function qualificationOdds(input: QualificationOddsInput): QualificationOddsResult {
//   const eligibleTeams = input.teams.filter((team) => team.paid !== false);
//   const eligible = new Set(eligibleTeams.map((team) => team.id));
//   const remaining = input.remainingMatches.filter((match) => eligible.has(match.teamAId) && eligible.has(match.teamBId));
//   const drawProbability = Math.min(1, Math.max(0, input.drawProbability ?? 0));
//   const rating = new Map(eligibleTeams.map((team) => [team.id, team.rating ?? 1500]));
//   const wins = new Map(eligibleTeams.map((team) => [team.id, 0]));
//   const baseMatches = input.matches.map((match) => ({ ...match }));
//   const outcomesPerMatch = drawProbability > 0 ? 3 : 2;
//   if (remaining.length <= 6561) {
//     const produced: StandingMatch[] = [];
//     const walk = (index: number, probability: number): void => {
//       if (probability === 0) return;
//       if (index === remaining.length) {
//         qualificationFromMatches(input, [...baseMatches, ...produced], wins, probability);
//         return;
//       }
//       const match = remaining[index]!;
//       const winA = eloWinProbability(rating.get(match.teamAId) ?? 1500, rating.get(match.teamBId) ?? 1500);
//       const branches: Array<["A" | "DRAW" | "B", number]> = [
//         ["A", (1 - drawProbability) * winA],
//         ["DRAW", drawProbability],
//         ["B", (1 - drawProbability) * (1 - winA)],
//       ];
//       for (const [outcome, weight] of branches) {
//         if (weight === 0) continue;
//         produced.push(completedSimulationMatch(match, outcome));
//         walk(index + 1, probability * weight);
//         produced.pop();
//       }
//     };
//     walk(0, 1);
//     return { method: "EXHAUSTIVE", scenarios: outcomesPerMatch ** remaining.length, odds: eligibleTeams.map((team) => ({ teamId: team.id, probability: wins.get(team.id) ?? 0 })) };
//   }
//   const rng = input.rng ?? Math.random;
//   const simulations = 10_000;
//   for (let simulation = 0; simulation < simulations; simulation += 1) {
//     const produced = remaining.map((match) => {
//       const winA = eloWinProbability(rating.get(match.teamAId) ?? 1500, rating.get(match.teamBId) ?? 1500);
//       const value = rng();
//       if (value < (1 - drawProbability) * winA) return completedSimulationMatch(match, "A");
//       if (value < (1 - drawProbability) * winA + drawProbability) return completedSimulationMatch(match, "DRAW");
//       return completedSimulationMatch(match, "B");
//     });
//     qualificationFromMatches(input, [...baseMatches, ...produced], wins, 1 / simulations);
//   }
//   return { method: "MONTE_CARLO", scenarios: simulations, odds: eligibleTeams.map((team) => ({ teamId: team.id, probability: wins.get(team.id) ?? 0 })) };
// }
