import { advanceWinner, generateBracket, type BracketMatchDraft } from "./bracket";

export type PaidTeam = { id: string; paymentStatus: string };

/** Filter ketat: hanya peserta PAID yang boleh masuk generator klasemen/bagan. */
export function paidTeamIds(regs: PaidTeam[]): string[] {
  return regs.filter((r) => r.paymentStatus === "PAID").map((r) => r.id);
}

export function planBracket(teamIds: string[]): BracketMatchDraft[] {
  return generateBracket(teamIds);
}

export type BracketRow = {
  id: string;
  teamAId: string | null;
  teamBId: string | null;
  scoreA: number | null;
  scoreB: number | null;
  winnerId: string | null;
  nextMatchId: string | null;
  nextSlot: string | null | undefined;
  status: string;
};

export function applyScore(matches: BracketRow[], matchId: string, scoreA: number, scoreB: number): BracketRow[] {
  return advanceWinner(matches, matchId, scoreA, scoreB);
}

/** Klasemen tuntas: tahap terakhir sudah dikunci dan semua laganya dimainkan. */
export function isStandingsFinished(
  stageStatus: string,
  hasNextStage: boolean,
  matches: Array<{ status: string }>
): boolean {
  return stageStatus === "COMPLETED" && !hasNextStage && matches.length > 0 && matches.every((m) => m.status === "DONE");
}

/** Jumlah babak penuh; dihitung dari laga babak 1, jadi benar walau babak lanjutan belum dibuat. */
export function bracketRounds(matches: Array<{ round: number }>): number {
  const first = matches.filter((m) => m.round === 1).length;
  const planned = first > 0 ? Math.ceil(Math.log2(first)) + 1 : 0;
  return Math.max(planned, ...matches.map((m) => m.round));
}

export function roundLabel(round: number, totalRounds: number): string {
  if (round === totalRounds) return "FINAL";
  if (round === totalRounds - 1) return "SEMIFINAL";
  return `BABAK ${round}`;
}

/** Laga babak berikutnya, hanya jika babak terakhir sudah tuntas. [] = belum waktunya atau sudah final. */
export function nextRoundPairs(
  matches: Array<{ id: string; round: number; position: number; status: string; winnerId: string | null }>
) {
  const last = Math.max(0, ...matches.map((m) => m.round));
  if (last === 0 || last >= bracketRounds(matches)) return [];
  const current = matches.filter((m) => m.round === last).sort((a, b) => a.position - b.position);
  if (current.some((m) => m.status !== "DONE" || !m.winnerId)) return [];
  return Array.from({ length: current.length / 2 }, (_, position) => {
    const a = current[position * 2]!;
    const b = current[position * 2 + 1]!;
    return { round: last + 1, position, teamAId: a.winnerId!, teamBId: b.winnerId!, fromA: a.id, fromB: b.id };
  });
}

/** Tahap boleh dikunci jika semua laganya tuntas (bagan: sampai final). */
export function isStageComplete(format: string, matches: Array<{ round: number; status: string }>): boolean {
  if (format === "SINGLE_ELIMINATION") return isBracketFinished(matches);
  return matches.length > 0 && matches.every((m) => m.status === "DONE");
}

/** Turnamen bracket selesai jika laga final sudah ada dan DONE. */
export function isBracketFinished(matches: Array<{ round: number; status: string }>): boolean {
  const total = bracketRounds(matches);
  const finals = matches.filter((m) => m.round === total);
  return finals.length > 0 && finals.every((m) => m.status === "DONE");
}
