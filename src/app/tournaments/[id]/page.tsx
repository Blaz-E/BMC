import Link from "next/link";
import { notFound } from "next/navigation";
import { Navbar, Footer } from "@/components/layout/Navbar";
import { BrutaCard, BrutaLink, BrutaTitle, Tag } from "@/components/ui/bruta";
import { BracketBoard } from "@/components/tournament/BracketBoard";
import { StandingsTable } from "@/components/tournament/StandingsTable";
import { gameColor, statusBadge, statusLabel } from "@/lib/data";
import { rupiah, tanggal } from "@/lib/format";
import { db } from "@/lib/db";
import { demoTournamentDetail, withDemo } from "@/lib/demo";
import { rulesetByKey } from "@/lib/rulesets";
import { computeStageView } from "@/lib/stage-view";
import { getSession } from "@/lib/session";

export default async function Detail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ stage?: string }>;
}) {
  const { id } = await params;
  const { stage: stageParam } = await searchParams;
  const session = await getSession();
  const t = await withDemo(
    () =>
      db.tournament.findUnique({
        where: { id },
        include: {
          registrations: { orderBy: { seed: "asc" } },
          matches: { orderBy: [{ round: "asc" }, { position: "asc" }], include: { resultLogs: true } },
          stages: { orderBy: { order: "asc" }, include: { teams: { orderBy: { seed: "asc" } } } },
          proposals: { include: { deals: true } },
          adSlots: { include: { bookings: true } },
        },
      }),
    demoTournamentDetail(id)
  );
  if (!t) notFound();
  const isOwner = session?.role === "ORGANIZER" && "organizerId" in t && t.organizerId === session.userId;

  const funded = t.proposals.reduce(
    (sum, proposal) =>
      sum + proposal.deals.filter((deal) => deal.status === "PAID").reduce((acc, deal) => acc + deal.amount, 0),
    0
  );

  const regName = new Map(t.registrations.map((reg) => [reg.id, reg.teamName]));
  const nameOf = (rid: string | null) => (!rid ? "TBD" : (regName.get(rid) ?? rid.slice(0, 6)));
  const paidTeams = t.registrations.filter((reg) => reg.paymentStatus === "PAID");
  const stages = t.stages ?? [];
  const activeStage =
    stages.find((stage) => stage.id === stageParam) ??
    stages.find((stage) => stage.status === "ACTIVE") ??
    stages[0];
  const activeMatches = activeStage
    ? t.matches.filter((match) => match.stageId === activeStage.id)
    : t.matches.filter((match) => !match.stageId);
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

  return (
    <div className="flex min-h-full flex-1 flex-col bg-void text-cream">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        <div className="flex flex-wrap items-center gap-2">
          <Tag color={statusBadge(t.status)}>{statusLabel(t.status)}</Tag>
          <Tag color={gameColor(t.game)}>{t.game}</Tag>
          {stages.length > 0 && <Tag color="#B5E048">{stages.length} tahap</Tag>}
        </div>
        <BrutaTitle color="#F8F4E8">{t.title}</BrutaTitle>
        <p className="mt-2 max-w-2xl font-body text-sm text-mutedcream">{t.description}</p>

        <div className="mt-6 grid gap-4 sm:grid-cols-4">
          {[
            { l: "TIM LUNAS", v: `${paidTeams.length}/${t.maxTeams}` },
            { l: "PRIZE", v: rupiah(t.prizePool) },
            { l: "TIKET", v: rupiah(t.entryFee) },
            { l: "MULAI", v: tanggal(t.startDate) },
          ].map((stat) => (
            <BrutaCard key={stat.l} className="p-4">
              <p className="font-display text-[11px] font-bold text-mutedcream">{stat.l}</p>
              <p className="mt-1 font-display text-lg font-black text-sun">{stat.v}</p>
            </BrutaCard>
          ))}
        </div>

        {stages.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2">
            {stages.map((stage) => (
              <Link
                key={stage.id}
                href={`/tournaments/${t.id}?stage=${stage.id}`}
                className={`rounded-xl border-[3px] border-black px-4 py-2 font-display text-[11px] font-black uppercase tracking-wide ${
                  activeStage?.id === stage.id ? "bg-sun text-black shadow-bruta" : "bg-elevated text-cream"
                }`}
              >
                Tahap {stage.order}: {stage.name} · {statusLabel(stage.status)}
              </Link>
            ))}
          </div>
        )}

        {activeStage && view && (
          <section className="mt-5 space-y-5">
            <BrutaCard className="p-4">
              <p className="font-display text-sm font-black">
                {activeStage.name} · {rulesetByKey(activeStage.rulesetKey).label}
              </p>
              <p className="font-body text-xs text-mutedcream">
                Format {activeStage.format.replace("_", " ")} · {activeStage.advanceCount} tim lolos ·{" "}
                {rulesetByKey(activeStage.rulesetKey).notes}
              </p>
            </BrutaCard>

            {!view.isKnockout && (
              <div>
                <h2 className="mb-2 font-display text-lg font-black">KLASEMEN LANGSUNG</h2>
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

            {activeMatches.length > 0 && (
              <div>
                <h2 className="mb-2 font-display text-lg font-black">
                  {view.isKnockout ? "BAGAN PERTANDINGAN" : "JADWAL & HASIL"}
                </h2>
                {view.isKnockout ? (
                  <BracketBoard matches={activeMatches} nameOf={nameOf} />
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
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          <BrutaCard className="p-5">
            <p className="font-display text-sm font-black">TIM TERVERIFIKASI ({paidTeams.length})</p>
            <div className="mt-3 space-y-2">
              {paidTeams.length === 0 && (
                <p className="font-body text-sm text-mutedcream">Belum ada tim terverifikasi.</p>
              )}
              {paidTeams.map((reg) => (
                <div key={reg.id} className="flex items-center justify-between rounded-xl border-2 border-black bg-elevated px-3 py-2">
                  <span className="font-body text-sm font-bold">#{reg.seed ?? "-"} {reg.teamName}</span>
                  <Tag color="#22C55E">Lunas</Tag>
                </div>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              {isOwner && (
                <>
                  <BrutaLink href={`/organizer/tournaments/${t.id}/manage`} variant="lime" className="flex-1 !py-2 !text-xs">Kelola Tahap ⚙</BrutaLink>
                  <BrutaLink href={`/organizer/tournaments/${t.id}/sponsorship`} variant="sun" className="flex-1 !py-2 !text-xs">+ Proposal</BrutaLink>
                </>
              )}
              {session?.role === "PLAYER" && (
                <BrutaLink href="/player" variant="cyan" className="flex-1 !py-2 !text-xs">Daftar →</BrutaLink>
              )}
              {!session && (
                <BrutaLink href="/login?next=/player" variant="cyan" className="flex-1 !py-2 !text-xs">Masuk untuk Daftar →</BrutaLink>
              )}
            </div>
          </BrutaCard>

          <BrutaCard className="p-5">
            <p className="font-display text-sm font-black">SPONSORSHIP · {rupiah(funded)} TERKUMPUL</p>
            <div className="mt-3 space-y-2">
              {t.proposals.length === 0 && (
                <p className="font-body text-sm text-mutedcream">Belum ada proposal.</p>
              )}
              {t.proposals.slice(0, 3).map((proposal) => (
                <div key={proposal.id} className="rounded-xl border-2 border-black bg-elevated px-3 py-2">
                  <p className="font-body text-sm font-bold">{proposal.title}</p>
                  <p className="font-body text-xs text-mutedcream">Target {rupiah(proposal.targetAmount)} · {proposal.expectedReach} penonton</p>
                </div>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <BrutaLink href="/sponsors" variant="sun" className="flex-1 !py-2 !text-xs">Directory →</BrutaLink>
              {isOwner && (
                <BrutaLink href={`/organizer/tournaments/${t.id}/sponsorship`} variant="lime" className="flex-1 !py-2 !text-xs">+ Proposal</BrutaLink>
              )}
            </div>
          </BrutaCard>
        </div>

        <BrutaCard className="mt-6 overflow-hidden p-0">
          <div className="border-b-[3px] border-black bg-livered px-4 py-3">
            <p className="font-display text-sm font-black text-white">● LIVE STREAM + IKLAN UMKM</p>
          </div>
          <div className="grid gap-0 md:grid-cols-3">
            <div className="border-b-[3px] border-black md:col-span-2 md:border-b-0 md:border-r-[3px]">
              {t.streamUrl ? (
                <iframe
                  src={t.streamUrl}
                  title={`Stream ${t.title}`}
                  className="aspect-video w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <div className="halftone-dark flex aspect-video items-center justify-center">
                  <p className="font-display text-lg font-black text-mutedcream">STREAM BELUM DIMULAI</p>
                </div>
              )}
            </div>
            <div className="space-y-2 p-4">
              {t.adSlots.length === 0 && (
                <p className="font-body text-sm text-mutedcream">Belum ada slot iklan.</p>
              )}
              {t.adSlots.map((slot) => (
                <div key={slot.id}>
                  {slot.bookings.length > 0 ? (
                    slot.bookings.map((booking) => (
                      <div key={booking.id} className="rounded-xl border-[3px] border-black p-3 shadow-bruta-sm" style={{ background: booking.bannerColor }}>
                        <p className="font-display text-xs font-black text-black">{booking.brandName}</p>
                        <p className="font-body text-xs font-bold text-black">{booking.bannerText}</p>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-xl border-2 border-dashed border-mutedcream p-3">
                      <p className="font-body text-xs text-mutedcream">{slot.placement.replace("_", " ")} · {rupiah(slot.price)} · Slot tersedia</p>
                    </div>
                  )}
                </div>
              ))}
              <BrutaLink href="/sponsor" variant="sun" className="w-full !py-2 !text-xs">Booking Slot →</BrutaLink>
            </div>
          </div>
        </BrutaCard>

        <Link href="/tournaments" className="mt-6 inline-block font-display text-xs font-bold text-sun underline">← Kembali</Link>
      </main>
      <Footer />
    </div>
  );
}
