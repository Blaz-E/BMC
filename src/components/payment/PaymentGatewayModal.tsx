"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { confirmPaymentAction } from "@/lib/actions";
import { rupiah } from "@/lib/format";
import type { InvoiceDetail } from "@/lib/payment";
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
  const [status, setStatus] = useState("Menghubungkan ke gerbang pembayaran…");
  const [seconds, setSeconds] = useState(14 * 60 + 59);

  useEffect(() => {
    if (stage !== "PILIH" || tab !== "QRIS") return;
    const timer = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, [stage, tab]);

  const close = () => {
    setOpen(false);
    router.replace(pathname);
    router.refresh();
  };

  const pay = async (via: Tab) => {
    setTab(via);
    setStage("PROSES");
    const steps =
      via === "QRIS"
        ? ["Memverifikasi transaksi QRIS…"]
        : [`Menghubungkan ke gerbang pembayaran ${via === "BANK" ? "bank" : "e-wallet"}…`, "Mengonfirmasi pembayaran…"];
    for (const [index, text] of steps.entries()) {
      setStatus(text);
      await new Promise((r) => setTimeout(r, via === "QRIS" ? 1200 : 750));
      void index;
    }
    await confirmPaymentAction(invoice.kind, invoice.id);
    setStage("SUKSES");
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4">
      <BrutaCard className="w-full max-w-md bg-cream p-0 text-black">
        <div className="flex items-center justify-between border-b-[3px] border-black bg-sun px-4 py-3">
          <p className="font-display text-xs font-black uppercase tracking-wide">Pembayaran NGE-SPORT</p>
          <button onClick={close} aria-label="Tutup" className="cursor-pointer font-display text-sm font-black">✕</button>
        </div>

        {stage === "SUKSES" ? (
          <div className="p-5">
            <p className="font-display text-lg font-black text-win">PEMBAYARAN BERHASIL ✓</p>
            <p className="mt-1 font-body text-sm font-bold">{invoice.title}</p>
            <div className="mt-4 space-y-1 rounded-xl border-2 border-black bg-white p-3 font-body text-xs font-bold">
              <p>No. Invoice: <b>{invoice.ref}</b></p>
              <p>Tanggal: {new Date().toLocaleString("id-ID")}</p>
              <p>Metode: {tab === "QRIS" ? "QRIS" : tab === "BANK" ? "Transfer Bank" : "E-Wallet"}</p>
              <p>Total: {rupiah(invoice.total)}</p>
              <p className="text-win">Status: LUNAS</p>
            </div>
            <button onClick={close} className="mt-5 w-full cursor-pointer rounded-xl border-[3px] border-black bg-arena px-4 py-3 font-display text-xs font-black uppercase text-white shadow-bruta">
              Selesai
            </button>
          </div>
        ) : stage === "PROSES" ? (
          <div className="flex flex-col items-center gap-3 p-10">
            <span className="h-10 w-10 animate-spin rounded-full border-4 border-black border-t-transparent" />
            <p className="font-body text-sm font-bold">{status}</p>
          </div>
        ) : (
          <div className="p-5">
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

            <div className="mt-4 grid grid-cols-3 gap-2">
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
                <p className="font-display text-[11px] font-black uppercase">Scan QRIS · Merchant NGE-SPORT</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/QRISIBNU.jpeg"
                  alt="QRIS NGE-SPORT"
                  className="mx-auto mt-2 h-56 w-56 rounded-lg border-4 border-black bg-white object-contain p-1"
                />
                <p className="mt-2 font-display text-sm font-black">
                  {rupiah(invoice.total)} · {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
                </p>
                <button onClick={() => pay("QRIS")} className="mt-3 w-full cursor-pointer rounded-xl border-[3px] border-black bg-sun px-4 py-3 font-display text-xs font-black uppercase shadow-bruta">
                  Konfirmasi Sudah Bayar
                </button>
              </div>
            )}

            {tab === "BANK" && (
              <div className="mt-4 space-y-2">
                <p className="font-body text-xs font-bold">Pilih bank (Virtual Account):</p>
                {BANKS.map((bank) => (
                  <button
                    key={bank}
                    onClick={() => pay("BANK")}
                    className="flex w-full cursor-pointer items-center justify-between rounded-xl border-2 border-black bg-white px-3 py-2 font-display text-xs font-black uppercase hover:bg-sun"
                  >
                    <span>{bank}</span>
                    <span>Bayar →</span>
                  </button>
                ))}
              </div>
            )}

            {tab === "EWALLET" && (
              <div className="mt-4 space-y-2">
                <p className="font-body text-xs font-bold">Pilih e-wallet:</p>
                {EWALLETS.map((wallet) => (
                  <button
                    key={wallet}
                    onClick={() => pay("EWALLET")}
                    className="flex w-full cursor-pointer items-center justify-between rounded-xl border-2 border-black bg-white px-3 py-2 font-display text-xs font-black uppercase hover:bg-sun"
                  >
                    <span>{wallet}</span>
                    <span>Bayar →</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </BrutaCard>
    </div>
  );
}
