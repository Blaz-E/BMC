"use client";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { confirmPaymentAction } from "@/lib/actions";
import { rupiah } from "@/lib/format";
import type { InvoiceDetail } from "@/lib/payment";
import { cn } from "@/lib/cn";
import { BrutaCard } from "../ui/bruta";

const BANKS = ["BCA", "Mandiri", "BNI", "BRI"];
const EWALLETS = ["GoPay", "OVO", "DANA", "ShopeePay"];
type Tab = "QRIS" | "BANK" | "EWALLET";

export function PaymentGatewayModal({ invoice }: { invoice: InvoiceDetail }) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState<Tab>("QRIS");
  const [stage, setStage] = useState<"PILIH" | "PROSES" | "SUKSES">("PILIH");
  const close = () => {
    setOpen(false);
    router.replace(pathname);
    router.refresh();
  };

  const pay = async (via: Tab) => {
    setTab(via);
    setStage("PROSES");
    await new Promise((r) => setTimeout(r, 1200));
    await confirmPaymentAction(invoice.kind, invoice.id);
    setStage("SUKSES");
  };

  // Cek "paid" di sini, bukan di halaman, supaya layar sukses tidak hilang saat halaman dirender ulang.
  if (!open || (invoice.paid && stage === "PILIH")) return null;

  return (
    // showModal() bawaan browser: fokus terkurung di dalam dialog dan Escape menutupnya.
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (stage !== "PROSES") close();
      }}
      aria-labelledby="judul-simulasi"
      className="fixed inset-0 m-0 flex h-full max-h-none w-full max-w-none overflow-y-auto border-0 bg-black/80 p-4"
    >
      <BrutaCard className={cn("m-auto w-full max-w-md bg-cream p-0 text-black", stage === "PILIH" && "md:max-w-2xl")}>
        <div className="flex items-center justify-between border-b-[3px] border-black bg-sun px-4 py-3">
          <p id="judul-simulasi" className="font-display text-xs font-black uppercase tracking-wide">Simulasi Pembayaran</p>
          <button onClick={close} aria-label="Tutup" className="-m-2 h-11 w-11 shrink-0 cursor-pointer font-display text-sm font-black">✕</button>
        </div>

        <div role="note" className="border-b-[3px] border-black bg-livered px-4 py-3 text-black">
          <p className="font-display text-[11px] font-black uppercase tracking-widest">Mode simulasi pembayaran</p>
          <p className="mt-1 font-body text-xs font-bold">
            Ini merupakan simulasi pembayaran. Jangan melakukan pemindaian atau transfer uang.
          </p>
        </div>

        {stage === "SUKSES" ? (
          <div className="p-5">
            <p className="font-display text-lg font-black text-win">SIMULASI BERHASIL ✓</p>
            <p className="mt-1 font-body text-sm font-bold">{invoice.title}</p>
            <div className="mt-4 space-y-1 rounded-xl border-2 border-black bg-white p-3 font-body text-xs font-bold">
              <p>No. Referensi (simulasi): <b>{invoice.ref}</b></p>
              <p>Tanggal: {new Date().toLocaleString("id-ID")}</p>
              <p>Metode: {tab === "QRIS" ? "QRIS" : tab === "BANK" ? "Transfer Bank" : "E-Wallet"}</p>
              <p>Total: {rupiah(invoice.total)}</p>
              <p className="text-win">Status: LUNAS (SIMULASI)</p>
              <p>Tidak ada uang yang berpindah.</p>
            </div>
            <button autoFocus onClick={close} className="mt-5 w-full cursor-pointer rounded-xl border-[3px] border-black bg-arena px-4 py-3 font-display text-xs font-black uppercase text-white shadow-bruta">
              Selesai
            </button>
          </div>
        ) : stage === "PROSES" ? (
          <div className="flex flex-col items-center gap-3 p-10">
            <span className="h-10 w-10 animate-spin rounded-full border-4 border-black border-t-transparent" />
            <p role="status" className="font-body text-sm font-bold">Menjalankan simulasi…</p>
          </div>
        ) : (
          /* Dua kolom di layar lebar supaya QR dan tombol bayar muat di laptop 1366×768. */
          <div className="p-5 md:grid md:grid-cols-2 md:items-start md:gap-5">
            <div>
              <p className="font-display text-sm font-black">{invoice.title}</p>
              <p className="font-body text-xs text-black/60">{invoice.subtitle}</p>

              <div className="mt-4 space-y-1 border-y-2 border-dashed border-black/30 py-3 font-body text-xs font-bold">
                {invoice.lines.map((line) => (
                  <div key={line.label} className="flex justify-between gap-3">
                    <span>{line.label}</span>
                    <span>{rupiah(line.amount)}</span>
                  </div>
                ))}
                <div className="flex justify-between pt-2 font-display text-sm font-black">
                  <span>TOTAL TAGIHAN</span>
                  <span>{rupiah(invoice.total)}</span>
                </div>
              </div>
            </div>

            <div>
              <div className="mt-4 grid grid-cols-3 gap-2 md:mt-0">
                {(["QRIS", "BANK", "EWALLET"] as Tab[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={`cursor-pointer rounded-lg border-2 border-black px-2 py-2 font-display text-[10px] font-black uppercase ${
                      tab === t ? "bg-arena text-white" : "bg-white text-black"
                    }`}
                  >
                    {t === "EWALLET" ? "E-Wallet" : t}
                  </button>
                ))}
              </div>

              {tab === "QRIS" && (
                <div className="mt-4 text-center">
                  <p className="font-display text-[11px] font-black uppercase">Contoh tampilan QRIS</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/qris-simulasi.svg"
                    alt="Gambar contoh bertuliskan SIMULASI, bukan QRIS dan tidak bisa dibayar"
                    className="mx-auto mt-2 h-56 w-56 rounded-lg border-4 border-black bg-white object-contain p-1"
                  />
                  <p className="mt-2 font-display text-sm font-black">
                    {rupiah(invoice.total)}
                  </p>
                  <button onClick={() => pay("QRIS")} className="mt-3 w-full cursor-pointer rounded-xl border-[3px] border-black bg-sun px-4 py-3 font-display text-xs font-black uppercase shadow-bruta">
                    Simulasikan Pembayaran
                  </button>
                </div>
              )}

              {tab === "BANK" && (
                <div className="mt-4 space-y-2">
                  <p className="font-body text-xs font-bold">Contoh pilihan bank (tanpa nomor rekening):</p>
                  {BANKS.map((bank) => (
                    <button
                      key={bank}
                      onClick={() => pay("BANK")}
                      className="flex w-full cursor-pointer items-center justify-between rounded-xl border-2 border-black bg-white px-3 py-2 font-display text-xs font-black uppercase hover:bg-sun"
                    >
                      <span>{bank}</span>
                      <span>Simulasikan →</span>
                    </button>
                  ))}
                </div>
              )}

              {tab === "EWALLET" && (
                <div className="mt-4 space-y-2">
                  <p className="font-body text-xs font-bold">Contoh pilihan e-wallet:</p>
                  {EWALLETS.map((wallet) => (
                    <button
                      key={wallet}
                      onClick={() => pay("EWALLET")}
                      className="flex w-full cursor-pointer items-center justify-between rounded-xl border-2 border-black bg-white px-3 py-2 font-display text-xs font-black uppercase hover:bg-sun"
                    >
                      <span>{wallet}</span>
                      <span>Simulasikan →</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </BrutaCard>
    </dialog>
  );
}
