"use client";
import { BrutaCard } from "@/components/ui/bruta";

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <main role="alert" className="flex min-h-screen flex-1 items-center justify-center bg-void px-4 text-cream">
      <BrutaCard className="w-full max-w-md p-6 text-center">
        <h1 className="font-display text-xl font-black uppercase text-sun">Ada yang gagal</h1>
        <p className="mt-3 font-body text-sm">
          Permintaan tidak bisa diproses. Periksa isian (misalnya babak gugur tidak boleh seri, dan jadwal
          butuh minimal 2 tim lunas), lalu coba lagi.
        </p>
        <button type="button" onClick={() => retry()} className="bruta-press mt-5 w-full cursor-pointer rounded-xl border-[3px] border-black bg-sun px-5 py-3 font-display text-sm font-bold uppercase text-black shadow-bruta">
          Coba lagi
        </button>
      </BrutaCard>
    </main>
  );
}
