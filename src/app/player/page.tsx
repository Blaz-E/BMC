import { SubmitButton } from "@/components/ui/SubmitButton";
import { Navbar, Footer } from "@/components/layout/Navbar";
import { BrutaCard, BrutaLink, BrutaTitle, Tag } from "@/components/ui/bruta";
import { db } from "@/lib/db";
import { demoTournaments, withDemo } from "@/lib/demo";
import { rupiah, tanggal } from "@/lib/format";
import { gameColor, statusBadge, statusLabel } from "@/lib/data";
import { registerAction } from "@/lib/actions";
import { requireRole } from "@/lib/session";
import { registrationBlock } from "@/lib/registration";
import Link from "next/link";
import { getSubscriptionState } from "@/lib/subscription";
import { getInvoiceDetail, type InvoiceKind } from "@/lib/payment";
import { PaymentGatewayModal } from "@/components/payment/PaymentGatewayModal";

export default async function PlayerHome({
  searchParams,
}: {
  searchParams: Promise<{ invoice?: string }>;
}) {
  const session = await requireRole("PLAYER", "/player");
  const periods = await db.subscription.findMany({ where: { userId: session.userId } }).catch(() => []);
  const premium = getSubscriptionState(periods, new Date()).status === "ACTIVE";
  const { invoice } = await searchParams;
  const [kind, invoiceId] = (invoice ?? "").split(":");
  const invoiceDetail =
    kind && invoiceId ? await getInvoiceDetail(kind as InvoiceKind, invoiceId).catch(() => null) : null;
  const myRegistrations = await db.registration
    .findMany({ where: { userId: session.userId }, include: { tournament: true }, orderBy: { createdAt: "desc" } })
    .catch(() => []);
  const joined = new Set(myRegistrations.map((r) => r.tournamentId));
  const tournaments = await withDemo(
    () =>
      db.tournament.findMany({
        where: { status: { in: ["OPEN", "ONGOING"] } },
        orderBy: { startDate: "asc" },
        include: { _count: { select: { registrations: true } } },
      }),
    demoTournaments.filter((t) => t.status === "OPEN" || t.status === "ONGOING")
  );
  const lfgCount = await withDemo(
    () => db.lfgPost.count({ where: { status: "OPEN" } }),
    3
  );

  return (
    <div className="flex min-h-full flex-1 flex-col bg-void text-cream">
      <Navbar active="/player" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        <BrutaTitle color="#22D3EE">Dashboard Player</BrutaTitle>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <BrutaCard className="p-4">
            <p className="font-display text-[11px] font-bold text-mutedcream">TURNAMEN BUKA</p>
            <p className="mt-1 font-display text-2xl font-black text-poplime">{tournaments.filter((t) => t.status === "OPEN").length} event</p>
          </BrutaCard>
          <BrutaCard className="p-4">
            <p className="font-display text-[11px] font-bold text-mutedcream">LFG AKTIF</p>
            <p className="mt-1 font-display text-2xl font-black text-popcyan">{lfgCount} post</p>
          </BrutaCard>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Tag color={premium ? "#FFD02B" : "#9CA3AF"}>{premium ? "★ Premium" : "Gratis"}</Tag>
          <BrutaLink href="/player/subscription" variant={premium ? "dark" : "sun"} className="!py-2 !text-xs">
            {premium ? "Kelola Premium →" : "Lihat Premium →"}
          </BrutaLink>
        </div>

        <BrutaCard className="mt-6 p-5">
          <h2 className="font-display text-sm font-black">PENDAFTARAN SAYA</h2>
          {myRegistrations.length === 0 && (
            <p className="mt-2 font-body text-sm text-mutedcream">Kamu belum mendaftar turnamen apa pun.</p>
          )}
          <ul className="mt-3 grid gap-2 lg:grid-cols-2">
            {myRegistrations.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-black bg-elevated px-3 py-2">
                <div className="min-w-0">
                  <Link href={`/tournaments/${r.tournamentId}`} className="font-body text-sm font-bold underline">
                    {r.tournament.title}
                  </Link>
                  <p className="font-body text-xs text-mutedcream">{r.teamName} · {rupiah(r.tournament.entryFee)}</p>
                </div>
                {r.paymentStatus === "PAID" ? (
                  <Tag color="#22C55E">Lunas</Tag>
                ) : (
                  <div className="flex items-center gap-2">
                    <Tag color="#F59E0B">Belum bayar</Tag>
                    <BrutaLink href={`/player?invoice=REG:${r.id}`} variant="sun" className="min-h-11 !px-3 !py-2 !text-xs">Bayar</BrutaLink>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </BrutaCard>

        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {tournaments.length === 0 && (
            <p className="font-body text-sm text-mutedcream sm:col-span-full">Belum ada turnamen yang membuka pendaftaran.</p>
          )}
          {tournaments.map((t) => {
            const block = registrationBlock(
              { status: t.status, maxTeams: t.maxTeams, taken: t._count.registrations },
              joined.has(t.id)
            );
            return (
              <article key={t.id} className="overflow-hidden rounded-2xl border-[3px] border-black bg-card shadow-bruta">
                <div className="border-b-[3px] border-black px-4 py-4" style={{ background: gameColor(t.game) }}>
                  <p className="font-display text-[11px] font-black uppercase text-black">{t.game} · {tanggal(t.startDate)}</p>
                  <p className="font-display text-lg font-black text-black">{t.title}</p>
                </div>
                <div className="space-y-2 p-4">
                  <div className="flex items-center justify-between">
                    <Tag color={statusBadge(t.status)}>{statusLabel(t.status)}</Tag>
                    <span className="font-body text-xs text-mutedcream">{t._count.registrations}/{t.maxTeams} tim</span>
                  </div>
                  <div className="rounded-xl border-2 border-black bg-elevated px-3 py-2 font-body text-xs">
                    <p>Tiket tim / solo: <b>{rupiah(t.entryFee)}</b></p>
                  </div>
                  {block ? (
                    <p className="rounded-xl border-2 border-black bg-elevated px-3 py-2 text-center font-display text-xs font-bold uppercase text-mutedcream">{block}</p>
                  ) : (
                  <form action={registerAction} className="flex gap-2">
                    <input type="hidden" name="tournamentId" value={t.id} />
                    <input aria-label="Nama tim" name="teamName" required minLength={3} placeholder="Nama tim..." className="min-h-11 min-w-0 flex-1 rounded-lg border-2 border-black bg-white px-2 py-2 font-body text-xs font-bold text-black" />
                    <select aria-label="Mode pendaftaran" name="mode" className="min-h-11 rounded-lg border-2 border-black bg-white px-1 py-2 font-body text-xs font-bold text-black" defaultValue="team">
                      <option value="team">Tim</option>
                      <option value="solo">Solo</option>
                    </select>
                    <SubmitButton className="min-h-11 cursor-pointer rounded-lg border-2 border-black bg-sun px-3 py-2 font-display text-[11px] font-black text-black">DAFTAR</SubmitButton>
                  </form>
                  )}
                  <div className="flex gap-2">
                    <BrutaLink href={`/tournaments/${t.id}`} variant="cyan" className="flex-1 !py-2 !text-xs">Detail →</BrutaLink>
                    <BrutaLink href="/lfg" variant="dark" className="flex-1 !py-2 !text-xs">Cari Tim</BrutaLink>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </main>
      {invoiceDetail && <PaymentGatewayModal key={invoiceDetail.id} invoice={invoiceDetail} />}
      <Footer />
    </div>
  );
}
