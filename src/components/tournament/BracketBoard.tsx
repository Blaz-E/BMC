import type { ReactNode } from "react";
import { bracketRounds, roundLabel } from "@/lib/bracket-engine";

export type BracketMatchView = {
  id: string;
  round: number;
  position: number;
  teamAId: string | null;
  teamBId: string | null;
  scoreA: number | null;
  scoreB: number | null;
  winnerId: string | null;
  status: string;
  isBye: boolean;
};

/** Bagan single/double column read-only; form skor disuntik lewat renderSlot. */
export function BracketBoard({
  matches,
  nameOf,
  renderSlot,
}: {
  matches: BracketMatchView[];
  nameOf: (id: string | null) => string;
  renderSlot?: (match: BracketMatchView) => ReactNode;
}) {
  const rounds = [...new Set(matches.map((m) => m.round))].sort((a, b) => a - b);
  return (
    <>
    {rounds.length > 1 && <p className="mb-2 font-body text-xs text-mutedcream md:hidden">Geser ke samping untuk babak berikutnya →</p>}
    <div className="flex gap-6 overflow-x-auto pb-4">
      {rounds.map((round) => (
        <div key={round} className="min-w-[260px]">
          <p className="mb-3 inline-block rounded-lg border-[3px] border-black bg-cream px-3 py-1 font-display text-xs font-black text-black">
            {roundLabel(round, bracketRounds(matches))}
          </p>
          <div className="space-y-4">
            {matches
              .filter((match) => match.round === round)
              .sort((a, b) => a.position - b.position)
              .map((match) =>
                match.isBye ? (
                  <div key={match.id} className="bye-stripes rounded-2xl border-[3px] border-black p-4 shadow-bruta">
                    <span className="inline-block rotate-[-3deg] font-comic text-2xl text-sun">BYE!</span>
                    <p className="mt-1 font-body text-xs font-bold text-cream">
                      {nameOf(match.winnerId)} lolos otomatis
                    </p>
                  </div>
                ) : (
                  <div
                    key={match.id}
                    className={`rounded-2xl border-[3px] border-black p-3 shadow-bruta ${
                      match.status === "DONE" ? "bg-poplime" : "bg-cream"
                    } text-black`}
                  >
                    <div className="flex items-center justify-between font-body text-sm font-bold">
                      <span>{nameOf(match.teamAId)}</span>
                      <span className="font-display">
                        {match.scoreA ?? "–"}
                        {match.winnerId === match.teamAId && match.teamAId ? " ★" : ""}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between border-t-2 border-dashed border-black/20 pt-1 font-body text-sm font-bold">
                      <span>{nameOf(match.teamBId)}</span>
                      <span className="font-display">
                        {match.scoreB ?? "–"}
                        {match.winnerId === match.teamBId && match.teamBId ? " ★" : ""}
                      </span>
                    </div>
                    {renderSlot ? (
                      renderSlot(match)
                    ) : (
                      <p className="mt-2 inline-block rounded-md border-2 border-black bg-white px-2 font-display text-[11px] font-black">
                        {match.status === "DONE"
                          ? `MENANG: ${nameOf(match.winnerId)}`
                          : match.teamAId && match.teamBId
                            ? "SIAP DIMAINKAN"
                            : "MENUNGGU LAWAN"}
                      </p>
                    )}
                  </div>
                )
              )}
          </div>
        </div>
      ))}
    </div>
    </>
  );
}
