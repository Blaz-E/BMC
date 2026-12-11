import { statusLabel } from "@/lib/data";
import { groupByRound } from "@/lib/stage-schedule";

type Row = {
  id: string;
  round: number;
  teamAId: string | null;
  teamBId: string | null;
  scoreA: number | null;
  scoreB: number | null;
  status: string;
};

export function ScheduleByRound<T extends Row>({
  matches,
  nameOf,
  groupOf,
  action,
}: {
  matches: T[];
  nameOf: (id: string | null) => string;
  groupOf?: (teamId: string | null) => string | null | undefined;
  action?: (match: T) => React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      {groupByRound(matches).map(([round, list]) => {
        const group = groupOf?.(list[0].teamAId);
        return (
          <section key={round}>
            <h3 className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b-[3px] border-sun pb-1 font-display text-sm font-black uppercase">
              <span>Ronde {round}{group && ` · Grup ${group}`}</span>
              <span className="font-body text-xs text-mutedcream">
                {list.filter((m) => m.status === "DONE").length}/{list.length} selesai
              </span>
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {list.map((match) => (
                <div key={match.id} className="rounded-2xl border-[3px] border-black bg-cream p-3 text-black shadow-bruta">
                  <p className="font-display text-[10px] font-black uppercase text-black/60">{statusLabel(match.status)}</p>
                  <div className="mt-1 flex items-center justify-between font-body text-sm font-bold">
                    <span>{nameOf(match.teamAId)}</span>
                    <span className="font-display">{match.scoreA ?? "–"}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between border-t-2 border-dashed border-black/20 pt-1 font-body text-sm font-bold">
                    <span>{nameOf(match.teamBId)}</span>
                    <span className="font-display">{match.scoreB ?? "–"}</span>
                  </div>
                  {action?.(match)}
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
