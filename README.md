# NGE-SPORT — Platform Turnamen E-Sports + Kemitraan Sponsor UMKM

Platform SaaS untuk panitia turnamen e-sports kampus/komunitas: mesin klasemen multi-tahap,
bagan gugur otomatis, pendaftaran berbayar, kemitraan sponsor UMKM, LFG, dan live stream dalam
satu tempat. Neobrutalism gelap + Retro Pop, tipografi Lexend Mega.

## Menjalankan

```bash
npm install
npm run db:reset   # seed: 3 panitia, 5 sponsor, 12 player, 1 admin, 4 turnamen, 2 tahap
npm run dev        # http://localhost:3000
npm test           # 95 tes (mesin klasemen, tarif, jadwal, transisi tahap)
npm run build      # production build
```

## Akun demo

| Role | Email | Akses |
|---|---|---|
| Panitia | `bem@undip.ac.id` | kelola turnamen & tahap, billing |
| Sponsor | `kopi@ndalem.id` | pendanaan proposal, slot iklan |
| Player | `player1@ngesport.id` | pendaftaran tim/solo, LFG |

Masuk lewat `/login` memakai email akun terdaftar (tanpa password), atau tombol
**Akses Cepat Akun Demo**. Panitia & sponsor baru perlu verifikasi admin.

## Alur produk

1. **Panitia** membuat turnamen → memilih paket Basic atau Plus, lalu tagihannya dibayar lewat modal pembayaran.
2. Tambah tahap (Fase Grup / Liga / Swiss / Babak Gugur) + preset gim; jadwal digenerate
   otomatis dari peserta berstatus **PAID**.
3. Input/koreksi skor: setiap perubahan tercatat di `MatchResultLog` (append-only). Jika
   koreksi menggeser tim yang lolos, panitia mendapat banner peringatan.
4. **Lanjut ke Tahap Berikutnya** mengunci tahap, mengambil tim lolos dari klasemen/bagan,
   lalu memasangkannya silang di tahap berikutnya (BYE otomatis bila jumlah tim bukan pangkat 2).
5. **Player** mendaftar tim atau solo (tanpa biaya tambahan), bayar lewat simulasi
   atau transfer/VA/e-wallet.
6. **Sponsor** mendanai proposal (success fee 10%) atau membeli slot iklan stream.

## Tarif

| Komponen | Nilai |
|---|---|
| Paket panitia Basic | Rp150.000 / turnamen |
| Paket panitia Plus | Rp300.000 / turnamen |
| Success fee sponsor | 10% dari pendanaan |
| Langganan player | Rp10.000 / bulan atau Rp90.000 / tahun (aktivasi masih simulasi) |

## Struktur

```
prisma/                  # schema (Stage, StageTeam, MatchResultLog) + seed
src/lib/standings.ts     # mesin klasemen, tie-break, peluang lolos (Monte Carlo/enumerasi)
src/lib/rulesets.ts      # preset MLBB, Valorant, PUBGM, Free Fire, eFootball
src/lib/stage-schedule.ts# generator jadwal liga, grup, swiss
src/lib/stage-transition.ts # klasemen → bagan silang, bagan → klasemen
src/lib/bracket*.ts      # bagan single elimination + filter peserta PAID
src/lib/payment.ts       # ringkasan invoice + nomor referensi
src/app/                 # route publik, organizer, sponsor, player, admin
tests/                   # 95 tes
```

Acuan tarif: Proposal PKM-K NGE-SPORT Revisi 6.

## Database & migration

- Database baru: `npm run db:migrate`, lalu `npm run db:seed`.
- Database lama yang dibuat dengan `db push` (jangan di-reset): cek dulu bahwa
  `npx prisma migrate diff --from-url "file:./prisma/dev.db" --to-schema-datamodel prisma/schema.prisma --script`
  hanya berisi tabel `Subscription`, indeksnya, dan kolom `packageTier`, lalu jalankan
  `npx prisma migrate resolve --applied 20261210000000_init` dan `npm run db:migrate`.

## Catatan operasional

- Langganan player (`/player/subscription`) belum terhubung ke pembayaran: aktivasi
  ditandai `isSimulated` dan tidak menagih uang.

- Pembayaran memakai modal gateway internal (`PaymentGatewayModal`): gambar contoh `/qris-simulasi.svg`
  dan transfer bank/e-wallet dengan verifikasi tersimulasi; status transaksi di database
  berubah menjadi `PAID` setelah konfirmasi.
- Aplikasi tetap dapat dirender tanpa database (fallback demo di `src/lib/demo.ts`), sehingga
  halaman publik tidak pernah gagal saat deploy ke Vercel tanpa SQLite.
- Rahasia hanya lewat environment variable `.env.local`.

## Final Demo Readiness

Diperiksa 11 Desember 2026 pada **salinan** project dan database (pembayaran simulasi). READY berarti
alurnya dijalankan sampai hasil akhir; yang hanya dibaca di kode atau diuji unit ditulis di catatan.
Siap untuk **demo**, bukan untuk produksi.

| Area / Fitur | Implementasi (kode) | Hasil pemeriksaan | Status | Catatan |
|---|---|---|---|---|
| Registrasi player, panitia, sponsor | `registerAccountAction` | Browser: ketiga role, email ganda ditolak | READY | |
| Verifikasi admin (setujui / tolak) | `approveUserAction`, `rejectUserAction` | Browser: akun menunggu dan ditolak tidak bisa masuk | READY | Bug: akun belum disetujui bisa masuk. Sudah diperbaiki. |
| Login dan logout | `loginAction`, cookie sesi | Browser: berhasil, email tak dikenal ditolak | READY | Tanpa password (sesi tiruan). |
| Hak akses per role | `requireRole`, `requireTournamentOwner` | Browser: tamu, player, dan panitia lain ditolak | READY | Cookie tidak ditandatangani dan konfirmasi bayar tidak memeriksa pemilik. Jangan dipakai di produksi. |
| Pembuatan turnamen + SaaS fee | `createTournamentAction` | Browser: dibuat, dibayar, tampil Dibuka | READY | |
| Pengeditan turnamen | Tidak ada | Tidak diuji | NEEDS FIX | Belum diimplementasikan. |
| Detail turnamen | `tournaments/[id]` | Browser: tahap, bagan, tim, iklan | READY | Turnamen selesai membuka tahap 1 dulu; klik tab Tahap 2 untuk bagan. |
| Pendaftaran tim | `registerAction` | Browser: 4 tim lunas, tim ke-5 ditolak "Slot penuh" | READY | Mode solo tidak diuji ulang. Nama anggota masih dummy. |
| Pengaturan tahap | `createStageAction` | Browser: Liga lalu Babak Gugur | READY | |
| Format Fase Grup dan Swiss | `stage-schedule.ts` | Hanya unit test | NOT VERIFIED | |
| Jadwal per ronde | `ScheduleByRound` | Browser: 6 laga, 3 ronde | READY | |
| Peserta (hanya PAID masuk tahap) | `paidRegistrations` | Browser: 4 tim lunas; pengecualian belum lunas lewat unit test | READY | Peserta tidak bisa diubah atau dihapus. |
| Status turnamen | actions halaman kelola | Browser: Dibuka, Berlangsung, Selesai | READY | |
| Input dan koreksi skor, jejak audit | `submitOrCorrectMatchScore` | Browser: input, koreksi, riwayat dan peringatan tampil | READY | |
| Klasemen dan kualifikasi | `standings.ts` | Browser: 2 tim teratas lolos | READY | Tie-break dan undian (LOT) hanya unit test. |
| Bracket dan penyelesaian | `bracket-engine.ts` | Browser: final 2 tim, kunci, Selesai | READY | Bagan dengan BYE dan 3 ronde hanya dilihat dari data demo dan unit test. |
| LFG: membuat pencarian tim | Tidak ada form | Tidak diuji | NEEDS FIX | Belum diimplementasikan; postingan berasal dari seed. |
| LFG: ajak, terima, tolak | `lfgInviteAction`, `lfgRespondAction` | Browser: status dan data sesuai | READY | |
| Sponsor directory dan proposal | `createProposalAction` | Browser: proposal baru tampil | READY | Cetak/PDF tidak diuji. |
| Booking slot iklan | `bookAdAction` | Browser: booking, bayar, banner tampil | READY | Bug: hanya 6 slot yang bisa dipilih. Sudah diperbaiki. |
| Status kerja sama | `SponsorDeal.status` | Browser: Menunggu menjadi Lunas | READY | Panitia tidak punya aksi terima/tolak deal. |
| Pendanaan, konfirmasi, modal | `PaymentGatewayModal`, `confirmPaymentAction` | Browser: SaaS, pendaftaran, deal, iklan; Escape | READY | Simulasi. Jika server gagal, modal bisa tertahan di "memproses". |
| Langganan player | `simulateSubscriptionAction` | Browser: menjadi aktif | READY | Simulasi, fitur premium belum aktif. |
| Dashboard player | `/player` | Browser: daftar dan pendaftaran | READY | |
| Dashboard panitia + billing | `/organizer` | Browser: angka billing cocok dengan database | READY | |
| Dashboard sponsor | `/sponsor` | Browser: total cocok dengan database | READY | Bug: total dihitung dari 5 deal semua sponsor. Sudah diperbaiki. |
| Dashboard admin + helpdesk | `/admin`, `/help` | Browser: verifikasi, tiket, balasan | READY | |
| Beranda, daftar turnamen, 404 | `/`, `/tournaments` | Browser (404 pada pemeriksaan P3) | READY | |
| Responsive 375 px dan desktop | Tailwind | 32 muatan halaman, tidak ada yang melebar | READY | Tautan teks kecil masih ada. |
| Feedback aksi dan navigasi | `Notice`, `Navbar` | Browser: sukses, gagal, menu mobile | READY | |
| Empty, loading, error state | `loading.tsx`, `error.tsx` | Hanya dibaca di kode | NOT VERIFIED | |
| Mode tanpa database (data demo) | `withDemo` | Tidak diuji | NOT VERIFIED | |

**Sebelum demo:** tanggal data demo sudah lewat (September–Oktober 2026), sehingga turnamen
"Berlangsung" bertanggal lampau. Data belum diubah.
