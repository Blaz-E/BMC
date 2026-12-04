# NGE-SPORT — Platform Turnamen E-Sports + Kemitraan Sponsor UMKM

Platform SaaS untuk panitia turnamen e-sports kampus/komunitas: mesin klasemen multi-tahap,
bagan gugur otomatis, pendaftaran berbayar, kemitraan sponsor UMKM, LFG, dan live stream dalam
satu tempat. Neobrutalism gelap + Retro Pop, tipografi Lexend Mega.

## Menjalankan

```bash
npm install
npm run db:reset   # seed: 3 panitia, 5 sponsor, 12 player, 1 admin, 4 turnamen, 2 tahap
npm run dev        # http://localhost:3000
npm test           # 57 tes (mesin klasemen, tarif, jadwal, transisi tahap)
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

1. **Panitia** membuat turnamen → tagihan SaaS Rp180.000 dibayar lewat modal pembayaran.
2. Tambah tahap (Fase Grup / Liga / Swiss / Babak Gugur) + preset gim; jadwal digenerate
   otomatis dari peserta berstatus **PAID**.
3. Input/koreksi skor: setiap perubahan tercatat di `MatchResultLog` (append-only). Jika
   koreksi menggeser tim yang lolos, panitia mendapat banner peringatan.
4. **Lanjut ke Tahap Berikutnya** mengunci tahap, mengambil tim lolos dari klasemen/bagan,
   lalu memasangkannya silang di tahap berikutnya (BYE otomatis bila jumlah tim bukan pangkat 2).
5. **Player** mendaftar tim atau solo (convenience fee Rp5.000 untuk solo), bayar lewat QRIS
   atau transfer/VA/e-wallet.
6. **Sponsor** mendanai proposal (success fee 10%) atau membeli slot iklan stream.

## Tarif

| Komponen | Nilai |
|---|---|
| SaaS fee panitia | Rp180.000 / acara (+Rp5.000 per tim di atas 16), diskon 10% untuk ≥3 acara |
| Convenience fee solo player | Rp5.000 |
| Success fee sponsor | 10% dari pendanaan |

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
tests/                   # 57 tes
```

## Catatan operasional

- Pembayaran memakai modal gateway internal (`PaymentGatewayModal`): QRIS `/QRISIBNU.jpeg`
  dan transfer bank/e-wallet dengan verifikasi tersimulasi; status transaksi di database
  berubah menjadi `PAID` setelah konfirmasi.
- Aplikasi tetap dapat dirender tanpa database (fallback demo di `src/lib/demo.ts`), sehingga
  halaman publik tidak pernah gagal saat deploy ke Vercel tanpa SQLite.
- Rahasia hanya lewat environment variable `.env.local`.
