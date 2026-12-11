import { rupiah } from "@/lib/format";

export type StandingsRowView = {
  rank: number;
  teamId: string;
  teamName: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  scoreDifference: number;
  points: number;
};

export function StandingsTable({
  rows,
  qualifyCount,
  odds,
  oddsMethod,
  needsLot,
  disqualified = [],
  explanations = [],
}: {
  rows: StandingsRowView[];
  qualifyCount: number;
  odds?: Record<string, number>;
  oddsMethod?: string;
  needsLot?: boolean;
  disqualified?: string[];
  explanations?: Array<{ aboveTeamId: string; belowTeamId: string; reason: string }>;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border-[3px] border-black bg-card shadow-bruta">
      {needsLot && (
        <p className="border-b-[3px] border-black bg-pending px-3 py-2 font-display text-[11px] font-black uppercase text-black">
          Ada tim dengan poin identik — butuh undian (LOT) untuk menentukan urutan akhir.
        </p>
      )}
      <table className="w-full border-collapse sm:min-w-[640px] font-body text-sm">
        <thead>
          <tr className="border-b-[3px] border-black bg-paperdark text-left font-display text-[10px] uppercase tracking-wider text-mutedcream">
            <th className="px-3 py-2">#</th>
            <th className="px-3 py-2">Tim</th>
            <th className="hidden px-2 py-2 text-center sm:table-cell" title="Main">M</th>
            <th className="hidden px-2 py-2 text-center sm:table-cell" title="Menang">W</th>
            <th className="hidden px-2 py-2 text-center sm:table-cell" title="Seri">D</th>
            <th className="hidden px-2 py-2 text-center sm:table-cell" title="Kalah">L</th>
            <th className="hidden px-2 py-2 text-center sm:table-cell" title="Selisih skor">+/−</th>
            <th className="px-2 py-2 text-center">Poin</th>
            <th className="px-3 py-2 text-center">Peluang<span className="hidden sm:inline"> Lolos</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const qualifies = qualifyCount > 0 && row.rank <= qualifyCount;
            const cutLine = qualifyCount > 0 && row.rank === qualifyCount;
            const dq = disqualified.includes(row.teamId);
            const probability = odds?.[row.teamId];
            return (
              <tr
                key={row.teamId}
                className={`${qualifies ? "bg-poplime/15" : ""} ${cutLine ? "border-b-[3px] border-popcyan" : "border-b border-black/20"}`}
              >
                <td className="whitespace-nowrap px-3 py-2 font-display font-black">
                  {qualifies ? "▲" : "▼"} {row.rank}
                </td>
                <td className="px-3 py-2 font-bold">
                  {row.teamName}
                  {dq && (
                    <span className="ml-2 rounded-md border-2 border-black bg-lose px-1 font-display text-[10px] font-black text-white">
                      DQ
                    </span>
                  )}
                  <span className="block font-normal text-[11px] text-mutedcream sm:hidden">
                    {row.played} main · {row.wins}M {row.draws}S {row.losses}K · selisih {row.scoreDifference > 0 ? "+" : ""}{row.scoreDifference}
                  </span>
                </td>
                <td className="hidden px-2 py-2 text-center sm:table-cell">{row.played}</td>
                <td className="hidden px-2 py-2 text-center sm:table-cell text-win">{row.wins}</td>
                <td className="hidden px-2 py-2 text-center sm:table-cell text-mutedcream">{row.draws}</td>
                <td className="hidden px-2 py-2 text-center sm:table-cell text-lose">{row.losses}</td>
                <td className="hidden px-2 py-2 text-center sm:table-cell">{row.scoreDifference > 0 ? `+${row.scoreDifference}` : row.scoreDifference}</td>
                <td className="px-2 py-2 text-center font-display font-black text-sun">{row.points}</td>
                <td className="px-3 py-2 text-center font-display text-xs font-bold">
                  {probability === undefined ? "–" : `${Math.round(probability * 100)}%`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="flex flex-wrap items-center gap-3 border-t-2 border-black/20 px-3 py-2 font-body text-[11px] text-mutedcream">
        <span>▲ zona lolos (top {qualifyCount})</span>
        {oddsMethod && <span>· proyeksi {oddsMethod === "EXHAUSTIVE" ? "enumerasi skenario" : "Monte Carlo"}</span>}
        {explanations.length > 0 && (
          <details className="ml-auto">
            <summary className="cursor-pointer font-display text-[11px] font-bold uppercase text-sun">
              ⓘ Detail tie-break
            </summary>
            <ul className="mt-2 space-y-1 text-left">
              {explanations.map((item, index) => (
                <li key={index}>· {item.reason}</li>
              ))}
            </ul>
          </details>
        )}
        {!oddsMethod && <span className="ml-auto">Peluang lolos tampil selama masih ada laga tersisa</span>}
      </div>
    </div>
  );
}

export function StandingsLegend({ entryFee }: { entryFee: number }) {
  return (
    <p className="mt-2 font-body text-[11px] text-mutedcream">
      Seri dihitung sesuai preset gim. Tiket {rupiah(entryFee)} per tim.
    </p>
  );
}
