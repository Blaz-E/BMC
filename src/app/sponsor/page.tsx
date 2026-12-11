import { SubmitButton } from "@/components/ui/SubmitButton";
import { Navbar, Footer } from "@/components/layout/Navbar";
import { BrutaCard, BrutaLink, BrutaTitle, Tag } from "@/components/ui/bruta";
import { db } from "@/lib/db";
import { statusLabel } from "@/lib/data";
import { demoProposals, demoDeals, demoAdSlots, withDemo } from "@/lib/demo";
import { rupiah } from "@/lib/format";
import { calcSponsorDeal } from "@/lib/fees";
import { bookAdAction } from "@/lib/actions";
import { requireRole, resolveActiveUserId } from "@/lib/session";
import { getInvoiceDetail, type InvoiceKind } from "@/lib/payment";
import { PaymentGatewayModal } from "@/components/payment/PaymentGatewayModal";

export default async function SponsorHome({
  searchParams,
}: {
  searchParams: Promise<{ invoice?: string }>;
}) {
  const session = await requireRole("SPONSOR", "/sponsor");
  const sponsorId = await withDemo<string>(() => resolveActiveUserId(session), session.userId);
  const { invoice } = await searchParams;
  const [kind, invoiceId] = (invoice ?? "").split(":");
  const invoiceDetail =
    kind && invoiceId ? await getInvoiceDetail(kind as InvoiceKind, invoiceId).catch(() => null) : null;
  const proposals = await withDemo(
    () =>
      db.sponsorProposal.findMany({
        where: { tournament: { status: { not: "FINISHED" } } },
        orderBy: { createdAt: "desc" },
        include: {
          tournament: { select: { title: true } },
          deals: { include: { sponsor: { select: { name: true } } } },
        },
        take: 6,
      }),
    demoProposals
  );
  const deals = await withDemo(
    () =>
      db.sponsorDeal.findMany({
        where: { sponsorId },
        orderBy: { createdAt: "desc" },
        include: {
          sponsor: { select: { name: true } },
          proposal: { select: { title: true } },
        },
      }),
    demoDeals
  );
  const adSlots = await withDemo(
    () =>
      db.adSlot.findMany({
        where: { tournament: { status: { not: "FINISHED" } } },
        include: {
          tournament: { select: { title: true } },
          bookings: true,
        },
      }),
    demoAdSlots
  );
  const totalPaid = deals
    .filter((d) => d.status === "PAID")
    .reduce((s, d) => s + d.amount, 0);

  return (
    <div className="flex min-h-full flex-1 flex-col bg-void text-cream">
      <Navbar active="/sponsor" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        <BrutaTitle color="#FF6B1A">Dashboard Sponsor</BrutaTitle>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <BrutaCard className="p-4">
            <p className="font-display text-[11px] font-bold text-mutedcream">TOTAL DIDANAI</p>
            <p className="mt-1 font-display text-2xl font-black text-poporange">{rupiah(totalPaid)}</p>
          </BrutaCard>
          <BrutaCard className="p-4">
            <p className="font-display text-[11px] font-bold text-mutedcream">FEE PLATFORM 10%</p>
            <p className="mt-1 font-display text-2xl font-black text-sun">{rupiah(calcSponsorDeal(totalPaid || 0).platformFee)}</p>
          </BrutaCard>
          <BrutaCard className="p-4">
            <p className="font-display text-[11px] font-bold text-mutedcream">SLOT IKLAN</p>
            <p className="mt-1 font-display text-2xl font-black text-poplime">{adSlots.length} slot</p>
          </BrutaCard>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          <BrutaCard className="p-5">
            <p className="font-display text-sm font-black">PROPOSAL TERBUKA</p>
            <div className="mt-3 space-y-2">
              {proposals.slice(0, 3).map((p) => (
                <div key={p.id} className="rounded-xl border-2 border-black bg-elevated px-3 py-2">
                  <p className="font-body text-sm font-bold">{p.title}</p>
                  <p className="font-body text-xs text-mutedcream">
                    {p.tournament.title} · target {rupiah(p.targetAmount)} · {p.deals.length} deal
                  </p>
                </div>
              ))}
            </div>
            <BrutaLink href="/sponsors" variant="sun" className="mt-4 w-full !py-2 !text-xs">
              Buka Sponsor Directory →
            </BrutaLink>
          </BrutaCard>

          <BrutaCard className="p-5">
            <p className="font-display text-sm font-black">DEAL TERAKHIR</p>
            <div className="mt-3 space-y-2">
              {deals.length === 0 && (
                <p className="font-body text-sm text-mutedcream">Belum ada deal.</p>
              )}
              {deals.slice(0, 5).map((d) => (
                <div key={d.id} className="flex items-center justify-between rounded-xl border-2 border-black bg-elevated px-3 py-2">
                  <div>
                    <p className="font-body text-sm font-bold">{d.sponsor.name}</p>
                    <p className="font-body text-xs text-mutedcream">{d.proposal.title}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-display text-xs font-black">{rupiah(d.amount)}</p>
                    <Tag color={d.status === "PAID" ? "#22C55E" : "#F59E0B"}>{statusLabel(d.status)}</Tag>
                  </div>
                </div>
              ))}
            </div>
          </BrutaCard>
        </div>

        <BrutaCard className="mt-6 p-5">
          <p className="font-display text-sm font-black">BOOKING SLOT IKLAN STREAM UMKM</p>
          <form action={bookAdAction} className="mt-3 grid gap-2 sm:grid-cols-4 [&>*]:min-w-0">
            <select aria-label="Slot iklan" name="slotId" className="min-h-11 rounded-lg border-2 border-black bg-white px-2 py-2 font-body text-xs font-bold text-black" defaultValue="">
              <option value="" disabled>Pilih slot…</option>
              {adSlots.filter((s) => s.bookings.length === 0).map((s) => (
                <option key={s.id} value={s.id}>{s.tournament.title} · {s.placement.replace("_", " ")} · {rupiah(s.price)}</option>
              ))}
            </select>
            <input aria-label="Nama brand" name="brandName" required minLength={3} placeholder="Brand…" className="min-h-11 rounded-lg border-2 border-black bg-white px-2 py-2 font-body text-xs font-bold text-black" />
            <input aria-label="Teks banner" name="bannerText" required minLength={4} placeholder="Teks banner…" className="min-h-11 rounded-lg border-2 border-black bg-white px-2 py-2 font-body text-xs font-bold text-black" />
            <SubmitButton className="min-h-11 cursor-pointer rounded-lg border-2 border-black bg-sun px-3 py-2 font-display text-[11px] font-black text-black">BOOKING</SubmitButton>
          </form>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {adSlots.slice(0, 6).map((s) => (
              <div key={s.id} className="rounded-xl border-2 border-black bg-elevated px-3 py-2">
                <p className="font-body text-sm font-bold">{s.placement.replace("_", " ")}</p>
                <p className="font-body text-xs text-mutedcream">
                  {s.tournament.title} · {rupiah(s.price)} · {s.bookings.length > 0 ? `${s.bookings.length} terbooking` : "kosong"}
                </p>
              </div>
            ))}
          </div>
        </BrutaCard>
      </main>
      {invoiceDetail && <PaymentGatewayModal invoice={invoiceDetail} />}
      <Footer />
    </div>
  );
}
