"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/cn";
import { noticeFor } from "@/lib/notices";

export function Notice() {
  const pathname = usePathname();
  const params = useSearchParams();
  const notice = noticeFor(params);

  const close = () => {
    const rest = new URLSearchParams(params);
    rest.delete("ok");
    rest.delete("err");
    window.history.replaceState(null, "", rest.size ? `${pathname}?${rest}` : pathname);
  };

  // Wadahnya selalu ada supaya pembaca layar menangkap pesan yang baru muncul.
  return (
    <div role="status" className="no-print fixed inset-x-4 bottom-4 z-40 mx-auto max-w-md">
      {notice && (
        <div className={cn("flex items-center gap-3 rounded-xl border-[3px] border-black px-4 py-2 font-body text-sm font-bold text-black shadow-bruta", notice.kind === "ok" ? "bg-poplime" : "bg-pending")}>
          <p className="flex-1">{notice.text}</p>
          <button onClick={close} aria-label="Tutup notifikasi" className="h-11 w-11 shrink-0 cursor-pointer font-display font-black">✕</button>
        </div>
      )}
    </div>
  );
}
