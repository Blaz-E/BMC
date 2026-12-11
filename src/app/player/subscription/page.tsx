import { SubmitButton } from "@/components/ui/SubmitButton";
import { Navbar, Footer } from "@/components/layout/Navbar";
import { BrutaCard, BrutaTitle, Tag } from "@/components/ui/bruta";
import { db } from "@/lib/db";
import { rupiah, tanggalJamWIB } from "@/lib/format";
import { requireRole } from "@/lib/session";
import {
  getSubscriptionState,
  planNextPeriod,
  SUBSCRIPTION_PLANS,
  type SubscriptionPlanKey,
} from "@/lib/subscription";
import { simulateSubscriptionAction } from "@/lib/subscription-actions";

const MESSAGES: Record<string, string> = {
  ok: "Aktivasi simulasi tersimpan. Tidak ada uang yang ditagih.",
  changed: "Status langganan sudah berubah. Cek masa berlaku terbaru sebelum mencoba lagi.",
  account: "Akun tidak ditemukan di database. Keluar lalu masuk ulang.",
  invalid: "Paket tidak dikenali.",
};

const PERKS = [
  { title: "Gratis", color: "#9CA3AF", items: ["Daftar turnamen", "Cari tim (LFG)", "Klasemen dan bagan", "Ada iklan UMKM"] },
  { title: "Premium", color: "#FFD02B", items: ["Semua fitur gratis", "Bebas iklan UMKM", "Emote dan reaksi", "Unggah screenshot akun gim ke profil", "Analisis komposisi tim"] },
];

const STATUS_VIEW = {
  NONE: { label: "Gratis", color: "#9CA3AF" },
  ACTIVE: { label: "★ Premium", color: "#FFD02B" },
  EXPIRED: { label: "Kedaluwarsa", color: "#FF6B1A" },
} as const;

export default async function SubscriptionPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  const session = await requireRole("PLAYER", "/player/subscription");
  const { result } = await searchParams;
  // Tanpa data demo: status langganan tidak boleh dikarang saat database mati.
  const user = await db.user
    .findUnique({ where: { id: session.userId }, include: { subscriptions: true } })
    .catch(() => null);

  const now = new Date();
  const periods = user?.subscriptions ?? [];
  const state = getSubscriptionState(periods, now);
  const view = STATUS_VIEW[state.status];

  return (
    <div className="flex min-h-full flex-1 flex-col bg-void text-cream">
      <Navbar active="/player/subscription" />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10">
        <BrutaTitle color="#22D3EE">Langganan Player</BrutaTitle>

        <p className="mt-6 rounded-xl border-[3px] border-black bg-sun px-4 py-3 font-body text-sm font-bold text-black">
          Mode simulasi: pembayaran belum tersambung. Tidak ada uang yang ditagih atau diterima.
        </p>

        {result && MESSAGES[result] && (
          <p role="status" className="mt-4 font-body text-sm font-bold text-cream">
            {MESSAGES[result]}
          </p>
        )}

        {!user ? (
          <BrutaCard className="mt-6 p-5">
            <p className="font-body text-sm">
              Data langganan tidak bisa dimuat. Pastikan database aktif, lalu keluar dan masuk ulang.
            </p>
          </BrutaCard>
        ) : (
          <>
            <BrutaCard className="mt-6 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="font-display text-[11px] font-bold text-mutedcream">STATUS KAMU</p>
                <Tag color={view.color}>{view.label}</Tag>
              </div>
              {state.status === "NONE" ? (
                <p className="mt-3 font-body text-sm">Kamu belum berlangganan. Pilih paket di bawah.</p>
              ) : (
                <div className="mt-3 space-y-1 font-body text-sm">
                  <p>
                    Paket <b>{SUBSCRIPTION_PLANS[state.plan].label}</b> (simulasi)
                  </p>
                  <p>
                    Mulai: <b>{tanggalJamWIB(state.startDate)}</b>
                  </p>
                  <p>
                    {state.status === "ACTIVE" ? "Aktif sampai" : "Berakhir pada"}:{" "}
                    <b>{tanggalJamWIB(state.endDate)}</b>
                  </p>
                </div>
              )}
            </BrutaCard>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {(Object.keys(SUBSCRIPTION_PLANS) as SubscriptionPlanKey[]).map((key) => {
                const plan = SUBSCRIPTION_PLANS[key];
                const next = planNextPeriod(periods, key, now);
                return (
                  <BrutaCard key={key} className="flex flex-col p-5">
                    <p className="font-display text-lg font-black uppercase">{plan.label}</p>
                    <p className="mt-2 font-display text-3xl font-black text-sun">{rupiah(plan.price)}</p>
                    <p className="font-body text-xs text-mutedcream">
                      per {plan.months === 1 ? "bulan" : "tahun"}
                    </p>
                    <p className="mt-3 flex-1 font-body text-xs">
                      Masa berlaku {plan.months} bulan, sampai {tanggalJamWIB(next.endDate)}.
                    </p>
                    <form action={simulateSubscriptionAction} className="mt-4">
                      <input type="hidden" name="plan" value={key} />
                      <input
                        type="hidden"
                        name="expectedEnd"
                        value={state.status === "NONE" ? "" : state.endDate.toISOString()}
                      />
                      <SubmitButton
                        className="bruta-press w-full cursor-pointer rounded-xl border-[3px] border-black bg-arena px-4 py-3 font-display text-xs font-black uppercase text-white shadow-bruta"
                      >
                        {state.status === "ACTIVE" ? "Perpanjang" : "Berlangganan"} (Simulasi)
                      </SubmitButton>
                    </form>
                  </BrutaCard>
                );
              })}
            </div>
          </>
        )}

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {PERKS.map((perk) => (
            <BrutaCard key={perk.title} className="p-5">
              <Tag color={perk.color}>{perk.title}</Tag>
              <ul className="mt-3 list-disc space-y-1 pl-5 font-body text-sm">
                {perk.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </BrutaCard>
          ))}
        </div>
        <p className="mt-3 font-body text-xs text-mutedcream">
          Fitur khusus Premium (bebas iklan, emote, unggah screenshot, analisis tim) masih disiapkan dan belum aktif.
        </p>
      </main>
      <Footer />
    </div>
  );
}
