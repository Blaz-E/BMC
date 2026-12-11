/** Pesan hasil aksi, dipilih lewat `?ok=` / `?err=` agar teks tidak bisa disisipkan dari URL. */
export const NOTICES = {
  ok: {
    tahap: "Tahap berhasil dibuat.",
    jadwal: "Jadwal berhasil disusun.",
    skor: "Skor tersimpan.",
    kunci: "Tahap berhasil dikunci.",
    proposal: "Proposal tersimpan.",
    undang: "Undangan terkirim.",
    terima: "Undangan diterima, tim terbentuk.",
    tolak: "Undangan ditolak.",
    tiket: "Pesan bantuan terkirim.",
    balas: "Balasan terkirim.",
    setuju: "Akun disetujui.",
    ditolak: "Pengajuan ditolak.",
  },
  err: {
    selesai: "Gagal: turnamen sudah selesai.",
    seri: "Skor tidak disimpan: babak gugur tidak boleh seri.",
    skor: "Skor tidak disimpan: isi angka 0–99.",
    tim: "Gagal: minimal 2 tim lunas.",
    form: "Gagal: isian belum valid, periksa lagi.",
    belum: "Selesaikan semua laga sebelum mengunci tahap.",
    nominal: "Gagal: nominal Rp 50.000 sampai Rp 100.000.000.",
  },
} as const;

export function noticeFor(params: { get(name: string): string | null }) {
  for (const kind of ["err", "ok"] as const) {
    const code = params.get(kind);
    if (code && Object.hasOwn(NOTICES[kind], code)) {
      return { kind, text: (NOTICES[kind] as Record<string, string>)[code] };
    }
  }
  return null;
}
