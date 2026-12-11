import { SubmitButton } from "@/components/ui/SubmitButton";
import { tanggalInput } from "@/lib/format";
import { Navbar, Footer } from "@/components/layout/Navbar";
import { BrutaCard, BrutaTitle } from "@/components/ui/bruta";
import { createTournamentAction } from "@/lib/actions";
import { FEES, GAMES } from "@/lib/constants";
import { calcSaasFee, type PackageTier } from "@/lib/fees";
import { rupiah } from "@/lib/format";
import { requireRole } from "@/lib/session";

const input =
  "w-full rounded-xl border-[3px] border-black bg-white px-3 py-2 font-body text-sm font-medium text-black";

export default async function NewTournamentPage() {
  await requireRole("ORGANIZER", "/organizer/tournaments/new");
  const tiers = Object.keys(FEES.PACKAGES) as PackageTier[];

  return (
    <div className="flex min-h-full flex-1 flex-col bg-void text-cream">
      <Navbar active="/organizer" />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10">
        <BrutaTitle color="#8B5CF6">Buat Turnamen</BrutaTitle>

        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <BrutaCard className="p-5">
            <form action={createTournamentAction} className="space-y-3">
              <div>
                <label className="font-display text-[11px] font-bold">NAMA TURNAMEN</label>
                <input aria-label="NAMA TURNAMEN" name="title" required minLength={4} placeholder="Piala Rektor Cup" className={input} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-display text-[11px] font-bold">GAME</label>
                  <select aria-label="GAME" name="game" className={input} defaultValue={GAMES[0]}>
                    {GAMES.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-display text-[11px] font-bold">TANGGAL</label>
                  <input aria-label="TANGGAL" name="startDate" type="date" required min={tanggalInput()} defaultValue={tanggalInput(30)} className={input} />
                </div>
              </div>
              <div>
                <label className="font-display text-[11px] font-bold">DESKRIPSI</label>
                <textarea aria-label="DESKRIPSI" name="description" required minLength={10} rows={3} placeholder="Turnamen antar fakultas, single elimination." className={input} />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-display text-[11px] font-bold">MAX TIM</label>
                  <input aria-label="MAX TIM" name="maxTeams" type="number" min={2} max={32} defaultValue={16} required className={input} />
                </div>
                <div>
                  <label className="font-display text-[11px] font-bold">TIKET (RP)</label>
                  <input aria-label="TIKET (RP)" name="entryFee" type="number" min={0} defaultValue={50000} required className={input} />
                </div>
                <div>
                  <label className="font-display text-[11px] font-bold">PRIZE (RP)</label>
                  <input aria-label="PRIZE (RP)" name="prizePool" type="number" min={0} defaultValue={5000000} required className={input} />
                </div>
              </div>
              <div>
                <label className="font-display text-[11px] font-bold">LINK STREAM (OPSIONAL)</label>
                <input aria-label="LINK STREAM (OPSIONAL)" name="streamUrl" placeholder="https://www.youtube.com/embed/..." className={input} />
              </div>
              <fieldset>
                <legend className="font-display text-[11px] font-bold">PAKET</legend>
                <div className="mt-1 grid grid-cols-2 gap-3">
                  {tiers.map((tier) => (
                    <label key={tier} className="flex cursor-pointer items-center gap-2 rounded-xl border-[3px] border-black bg-white px-3 py-2 font-body text-sm font-medium text-black">
                      <input type="radio" name="packageTier" value={tier} defaultChecked={tier === "BASIC"} />
                      {FEES.PACKAGES[tier].label} · {rupiah(calcSaasFee(tier))}
                    </label>
                  ))}
                </div>
              </fieldset>
              <SubmitButton className="bruta-press w-full cursor-pointer rounded-xl border-[3px] border-black bg-poplime px-5 py-3 font-display text-sm font-bold uppercase text-black shadow-bruta">
                Publish + Bayar SaaS Fee →
              </SubmitButton>
            </form>
          </BrutaCard>

          <BrutaCard className="h-fit bg-cream p-0 text-black">
            <div className="border-b-[3px] border-black bg-sun px-4 py-3">
              <p className="font-display text-sm font-black">KWITANSI · SAAS FEE</p>
            </div>
            <div className="zigzag-bottom bg-cream px-4 pb-8 pt-4 font-body text-sm font-medium">
              {tiers.map((tier) => (
                <div key={tier} className="mt-1 flex justify-between">
                  <span>Paket {FEES.PACKAGES[tier].label}</span>
                  <span>{rupiah(calcSaasFee(tier))}</span>
                </div>
              ))}
              <p className="mt-2 border-t-2 border-dashed border-black/30 pt-2 text-xs">
                Dibayar per turnamen. Pilih Plus bila memerlukan fitur tambahan paket.
              </p>
            </div>
          </BrutaCard>
        </div>
      </main>
      <Footer />
    </div>
  );
}
