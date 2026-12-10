import { SubmitButton } from "@/components/ui/SubmitButton";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Navbar, Footer } from "@/components/layout/Navbar";
import { BrutaCard, BrutaTitle, Tag } from "@/components/ui/bruta";
import { BracketBoard } from "@/components/tournament/BracketBoard";
import { isStageComplete } from "@/lib/bracket-engine";
import { StandingsTable } from "@/components/tournament/StandingsTable";
import { db } from "@/lib/db";
import { demoTournamentDetail, withDemo } from "@/lib/demo";
import { rupiah, tanggal } from "@/lib/format";
import { statusBadge, gameColor, statusLabel } from "@/lib/data";
import { RULESET_LIST, STAGE_FORMATS, rulesetByKey } from "@/lib/rulesets";
import { computeStageView } from "@/lib/stage-view";
import {
  advanceStageAction,
  createStageAction,
  generateLegacyBracketAction,
  generateScheduleAction,
  submitOrCorrectMatchScore,
} from "./actions";
import { requireRole } from "@/lib/session";

const input =
  "w-full rounded-xl border-[3px] border-black bg-white px-3 py-2 font-body text-sm font-medium text-black";

export default async function ManagePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ stage?: string; warning?: string }>;
}) {
  const { id } = await params;
  const { stage: stageParam, warning } = await searchParams;
  const session = await requireRole("ORGANIZER", `/organizer/tournaments/${id}/manage`);
  const t = await withDemo(
    () =>
      db.tournament.findUnique({
        where: { id },
        include: {
          registrations: { orderBy: { seed: "asc" } },
          matches: { orderBy: [{ round: "asc" }, { position: "asc" }], include: { resultLogs: true } },
          stages: {
            orderBy: { order: "asc" },
            include: { teams: { orderBy: { seed: "asc" } } },
          },
        },
      }),
    demoTournamentDetail(id)
  );
  if (!t || ("organizerId" in t && t.organizerId !== session.userId)) notFound();

  const regName = new Map(t.registrations.map((r) => [r.id, r.teamName]));
  const nameOf = (rid: string | null) => (!rid ? "TBD" : (regName.get(rid) ?? rid.slice(0, 6)));
  const paidCount = t.registrations.filter((r) => r.paymentStatus === "PAID").length;

  const stages = t.stages ?? [];
  const activeStage =
    stages.find((s) => s.id === stageParam) ??
    stages.find((s) => s.status === "ACTIVE") ??
    stages[0];

  const activeMatches = activeStage
    ? t.matches.filter((m) => m.stageId === activeStage.id)
    : t.matches.filter((m) => !m.stageId);

  const view = activeStage
    ? computeStageView({
        stage: activeStage,
        teams: activeStage.teams.map((team) => ({
          registrationId: team.registrationId,
          teamName: nameOf(team.registrationId),
          disqualified: team.disqualified,
        })),
        matches: activeMatches,
      })
    : null;

  const hasResults = activeMatches.some((m) => !m.isBye && m.status === "DONE");
  const waiting = activeStage?.status === "UPCOMING";
  const canLock = activeStage ? isStageComplete(activeStage.format, activeMatches) : false;
  const isLastStage = !stages.some((s) => activeStage && s.order > activeStage.order);

  const auditLogs = activeMatches
    .flatMap((m) => (m.resultLogs ?? []).map((log) => ({ ...log, match: m })))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 12);

  return (
    <div className="flex min-h-full flex-1 flex-col bg-void text-cream">
      <Navbar active="Panitia" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        <div className="flex flex-wrap items-center gap-2">
          <Tag color={statusBadge(t.status)}>{statusLabel(t.status)}</Tag>
          <Tag color={gameColor(t.game)}>{t.game}</Tag>
        </div>
        <BrutaTitle color="#8B5CF6">{t.title}</BrutaTitle>
        <p className="mt-2 font-body text-sm text-mutedcream">
          {paidCount}/{t.maxTeams} tim lunas (dari {t.registrations.length} pendaftar) · Prize {rupiah(t.prizePool)} · Mulai {tanggal(t.startDate)}
        </p>

        {warning && (
          <div className="mt-4 rounded-2xl border-[3px] border-black bg-pending p-4 shadow-bruta">
            <p className="font-display text-sm font-black uppercase text-black">⚠ Koreksi mengubah tim yang lolos</p>
            <p className="mt-1 font-body text-sm font-bold text-black">{warning}</p>
            <p className="mt-1 font-body text-xs text-black/70">
              Periksa ulang klasemen dan bagan sebelum mengunci tahap ini.
            </p>
          </div>
        )}

        {/* TAB TAHAP */}
        {stages.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2">
            {stages.map((stage) => (
              <Link
                key={stage.id}
                href={`/organizer/tournaments/${t.id}/manage?stage=${stage.id}`}
                className={`rounded-xl border-[3px] border-black px-4 py-2 font-display text-[11px] font-black uppercase tracking-wide ${
                  activeStage?.id === stage.id ? "bg-sun text-black shadow-bruta" : "bg-elevated text-cream"
                }`}
              >
                Tahap {stage.order}: {stage.name}
              </Link>
            ))}
          </div>
        )}

        {/* PESERTA */}
        <BrutaCard className="mt-6 p-5">
          <p className="font-display text-sm font-black">PESERTA ({t.registrations.length})</p>
          {t.registrations.length < 2 ? (
            <p className="mt-2 font-body text-sm text-mutedcream">Minimal 2 tim untuk membuat jadwal.</p>
          ) : (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {t.registrations.map((r, i) => (
                <div key={r.id} className="flex items-center justify-between rounded-xl border-2 border-black bg-elevated px-3 py-2">
                  <span className="font-body text-sm font-bold">#{i + 1} {r.teamName}</span>
                  <Tag color={r.paymentStatus === "PAID" ? "#22C55E" : "#F59E0B"}>{statusLabel(r.paymentStatus)}</Tag>
                </div>
              ))}
            </div>
          )}
          <p className="mt-3 font-body text-xs text-mutedcream">
            Hanya tim yang sudah lunas yang masuk klasemen dan bagan.
          </p>
          {stages.length === 0 && (
            <form action={generateLegacyBracketAction}>
              <input type="hidden" name="tournamentId" value={t.id} />
              <SubmitButton className="bruta-press mt-4 w-full cursor-pointer rounded-xl border-[3px] border-black bg-poplime px-5 py-3 font-display text-sm font-bold uppercase text-black shadow-bruta">
                ⚡ Buat Bagan ({paidCount} tim lunas)
              </SubmitButton>
            </form>
          )}
        </BrutaCard>

        {/* PANEL TAHAP AKTIF */}
        {activeStage && view && (
          <div className="mt-6 space-y-5">
            <BrutaCard className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-display text-lg font-black">TAHAP {activeStage.order} · {activeStage.name}</p>
                  <p className="font-body text-xs text-mutedcream">
                    {STAGE_FORMATS.find((f) => f.value === activeStage.format)?.label ?? activeStage.format} · preset {rulesetByKey(activeStage.rulesetKey).label} · {activeStage.advanceCount} tim lolos · {statusLabel(activeStage.status)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!waiting && (
                    <form action={generateScheduleAction}>
                      <input type="hidden" name="tournamentId" value={t.id} />
                      <input type="hidden" name="stageId" value={activeStage.id} />
                      <SubmitButton
                        disabled={hasResults}
                        confirm={activeMatches.length > 0 ? "Susun ulang jadwal tahap ini? Jadwal yang ada akan diganti." : undefined}
                        className="min-h-11 cursor-pointer rounded-xl border-[3px] border-black bg-popcyan px-3 py-2 font-display text-[11px] font-black uppercase text-black"
                      >
                        {activeMatches.length > 0 ? "Susun Ulang Jadwal" : "Buat Jadwal"}
                      </SubmitButton>
                    </form>
                  )}
                  {activeStage.status === "ACTIVE" && (
                    <form action={advanceStageAction}>
                      <input type="hidden" name="tournamentId" value={t.id} />
                      <input type="hidden" name="stageId" value={activeStage.id} />
                      <SubmitButton
                        disabled={!canLock}
                        confirm={
                          isLastStage
                            ? "Kunci tahap terakhir dan selesaikan turnamen? Pastikan semua skor sudah benar."
                            : "Kunci tahap ini dan loloskan tim ke tahap berikutnya? Pastikan semua skor sudah benar."
                        }
                        className="min-h-11 cursor-pointer rounded-xl border-[3px] border-black bg-poplime px-3 py-2 font-display text-[11px] font-black uppercase text-black"
                      >
                        {isLastStage ? "Kunci & Selesaikan" : "Lanjut ke Tahap Berikutnya →"}
                      </SubmitButton>
                    </form>
                  )}
                </div>
              </div>

              {activeStage.status === "ACTIVE" && !canLock && activeMatches.length > 0 && (
                <p className="mt-2 font-body text-xs text-mutedcream">
                  Tahap bisa dikunci setelah semua laga selesai{view.isKnockout ? ", termasuk final" : ""}.
                </p>
              )}

              {hasResults && (
                <p className="mt-2 font-body text-xs text-mutedcream">
                  Susun ulang jadwal dikunci karena sudah ada skor di tahap ini.
                </p>
              )}

              {view.standings.needsLot && (
                <p className="mt-3 rounded-xl border-2 border-black bg-pending px-3 py-2 font-body text-xs font-bold text-black">
                  Ada poin identik dan semua tie-break sama — butuh undian (LOT) sebelum mengunci peringkat.
                </p>
              )}
            </BrutaCard>

            {!view.isKnockout && !waiting && (
              <div>
                <p className="mb-2 font-display text-lg font-black">KLASEMEN</p>
                <StandingsTable
                  rows={view.standings.standings}
                  qualifyCount={activeStage.advanceCount}
                  odds={view.odds}
                  oddsMethod={view.oddsMethod}
                  needsLot={view.standings.needsLot}
                  disqualified={view.disqualified}
                  explanations={view.standings.explanations}
                />
              </div>
            )}

            {activeMatches.length > 0 ? (
              <div>
                <p className="mb-2 font-display text-lg font-black">
                  {view.isKnockout ? "BAGAN" : "JADWAL & SKOR"}
                </p>
                {view.isKnockout ? (
                  <BracketBoard matches={activeMatches} nameOf={nameOf} renderSlot={(match) => <ScoreForm match={match} tournamentId={t.id} teams={[nameOf(match.teamAId), nameOf(match.teamBId)]} />} />
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {activeMatches.map((match) => (
                      <div key={match.id} className="rounded-2xl border-[3px] border-black bg-cream p-3 text-black shadow-bruta">
                        <p className="font-display text-[10px] font-black uppercase text-black/60">
                          Ronde {match.round} · {statusLabel(match.status)}
                        </p>
                        <div className="mt-1 flex items-center justify-between font-body text-sm font-bold">
                          <span>{nameOf(match.teamAId)}</span>
                          <span className="font-display">{match.scoreA ?? "–"}</span>
                        </div>
                        <div className="mt-1 flex items-center justify-between border-t-2 border-dashed border-black/20 pt-1 font-body text-sm font-bold">
                          <span>{nameOf(match.teamBId)}</span>
                          <span className="font-display">{match.scoreB ?? "–"}</span>
                        </div>
                        <ScoreForm match={match} tournamentId={t.id} teams={[nameOf(match.teamAId), nameOf(match.teamBId)]} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <BrutaCard className="p-5">
                <p className="font-body text-sm text-mutedcream">
                  {waiting ? (
                    "Menunggu tahap sebelumnya dikunci. Tim yang lolos akan masuk ke tahap ini."
                  ) : (
                    <>
                      Belum ada jadwal pada tahap ini. Klik <b>Buat Jadwal</b> untuk membuat pertandingan.
                    </>
                  )}
                </p>
              </BrutaCard>
            )}

            {auditLogs.length > 0 && (
              <BrutaCard className="p-5">
                <p className="font-display text-sm font-black">JEJAK AUDIT SKOR (append-only)</p>
                <div className="mt-3 space-y-2">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="rounded-xl border-2 border-black bg-elevated px-3 py-2 font-body text-xs">
                      <p className="font-bold">
                        {nameOf(log.match.teamAId)} {log.newScoreA}–{log.newScoreB} {nameOf(log.match.teamBId)}
                        {log.previousScoreA !== null && (
                          <span className="ml-2 text-mutedcream">
                            (sebelumnya {log.previousScoreA}–{log.previousScoreB})
                          </span>
                        )}
                      </p>
                      <p className="text-mutedcream">
                        {log.reason} · {log.changedBy} · {log.createdAt.toLocaleString("id-ID")}
                      </p>
                    </div>
                  ))}
                </div>
              </BrutaCard>
            )}
          </div>
        )}

        {/* BUAT TAHAP BARU */}
        <BrutaCard className="mt-6 p-5">
          <p className="font-display text-sm font-black">+ TAMBAH TAHAP</p>
          <form action={createStageAction} className="mt-3 grid gap-2 sm:grid-cols-2">
            <input type="hidden" name="tournamentId" value={t.id} />
            <div>
              <label className="font-display text-[10px] font-bold uppercase">Nama Tahap</label>
              <input aria-label="Nama Tahap" name="name" required minLength={3} defaultValue="Fase Grup" className={input} />
            </div>
            <div>
              <label className="font-display text-[10px] font-bold uppercase">Format</label>
              <select aria-label="Format" name="format" defaultValue="GROUP" className={input}>
                {STAGE_FORMATS.map((format) => (
                  <option key={format.value} value={format.value}>{format.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-display text-[10px] font-bold uppercase">Preset Gim</label>
              <select aria-label="Preset Gim" name="rulesetKey" defaultValue={rulesetByKey("MLBB").key} className={input}>
                {RULESET_LIST.map((ruleset) => (
                  <option key={ruleset.key} value={ruleset.key}>{ruleset.label}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="font-display text-[10px] font-bold uppercase">Lolos</label>
                <input aria-label="Lolos" name="advanceCount" type="number" min={0} max={64} defaultValue={4} className={input} />
              </div>
              <div>
                <label className="font-display text-[10px] font-bold uppercase">Grup</label>
                <input aria-label="Grup" name="groupCount" type="number" min={1} max={8} defaultValue={2} className={input} />
              </div>
              <div>
                <label className="font-display text-[10px] font-bold uppercase">Ronde Swiss</label>
                <input aria-label="Ronde Swiss" name="swissRounds" type="number" min={1} max={10} defaultValue={3} className={input} />
              </div>
            </div>
            <SubmitButton className="bruta-press cursor-pointer rounded-xl border-[3px] border-black bg-sun px-4 py-3 font-display text-xs font-black uppercase text-black shadow-bruta sm:col-span-2">
              Buat Tahap + Generate Jadwal →
            </SubmitButton>
          </form>
        </BrutaCard>

        <div className="mt-6 flex gap-4">
          <Link href={`/tournaments/${t.id}`} className="font-display text-xs font-bold text-sun underline">→ Lihat halaman publik</Link>
          <Link href="/organizer" className="font-display text-xs font-bold text-mutedcream underline">← Dashboard panitia</Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}

function ScoreForm({
  match,
  tournamentId,
  teams: [teamA, teamB],
}: {
  match: { id: string; scoreA: number | null; scoreB: number | null; status: string };
  tournamentId: string;
  teams: [string, string];
}) {
  return (
    <details className="mt-2">
      <summary className="cursor-pointer py-2 font-display text-[10px] font-black uppercase">
        {match.status === "DONE" ? "Koreksi skor" : "Input skor"}
      </summary>
      <form action={submitOrCorrectMatchScore} className="mt-2 space-y-1">
        <input type="hidden" name="matchId" value={match.id} />
        <input type="hidden" name="tournamentId" value={tournamentId} />
        <div className="flex flex-wrap gap-2">
          <input aria-label={`Skor ${teamA}`} name="scoreA" inputMode="numeric" required defaultValue={match.scoreA ?? ""} className="min-h-11 w-14 rounded-lg border-2 border-black bg-white px-2 py-1 font-display text-sm font-bold text-black" />
          <input aria-label={`Skor ${teamB}`} name="scoreB" inputMode="numeric" required defaultValue={match.scoreB ?? ""} className="min-h-11 w-14 rounded-lg border-2 border-black bg-white px-2 py-1 font-display text-sm font-bold text-black" />
          <input name="reason" aria-label="Alasan (opsional)" placeholder="Alasan (opsional)" className="min-h-11 min-w-[8rem] flex-1 rounded-lg border-2 border-black bg-white px-2 py-1 font-body text-[11px] font-bold text-black" />
        </div>
        <SubmitButton className="min-h-11 w-full cursor-pointer rounded-lg border-2 border-black bg-sun px-2 py-1 font-display text-[11px] font-black text-black">
          Simpan skor
        </SubmitButton>
      </form>
    </details>
  );
}
