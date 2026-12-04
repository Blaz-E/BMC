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

/** Turnamen bracket selesai jika match di round terakhir semuanya DONE. */
export function isBracketFinished(matches: Array<{ round: number; status: string }>): boolean {
  if (matches.length === 0) return false;
  const maxRound = Math.max(...matches.map((m) => m.round));
  const finals = matches.filter((m) => m.round === maxRound);
  return finals.length > 0 && finals.every((m) => m.status === "DONE");
}
