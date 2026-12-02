# Kasus Sulit Mesin Klasemen — Oracle Manual

Dokumen ini adalah **acuan hitungan manual**, bukan keluaran dari implementasi. Saat `src/lib/standings.ts` dibuat nanti, setiap hasilnya harus sama dengan dokumen ini. Singkatan `SG` berarti selisih gol/skor (`cetak − kebobolan`).

Kecuali dinyatakan lain, sistem poin adalah menang 3, seri 1, kalah 0. Semua laga yang dicantumkan berstatus selesai.

## 1. Tiga tim seri: mini-tabel pertemuan langsung

**Urutan tie-break:** poin → poin pertemuan langsung → SG pertemuan langsung → skor cetak pertemuan langsung.

### Data laga

| Laga | Hasil |
| --- | --- |
| A vs B | A menang 3–0 |
| B vs C | B menang 2–0 |
| C vs A | C menang 2–0 |
| A vs D | A menang 1–0 |
| B vs D | B menang 1–0 |
| C vs D | C menang 1–0 |

### Hitungan manual

- Poin keseluruhan: A = 6, B = 6, C = 6, D = 0. Hanya A, B, dan C masuk mini-tabel.
- Dalam mini-tabel A/B/C, masing-masing memiliki satu menang dan satu kalah, jadi masing-masing 3 poin.
- SG mini-tabel:

| Tim | Skor cetak | Skor kebobolan | SG |
| --- | ---: | ---: | ---: |
| A | 3 | 2 | +1 |
| B | 2 | 3 | −1 |
| C | 2 | 2 | 0 |

### Urutan akhir

**A, C, B, D.** Poin mini-tabel masih seri; SG mini-tabel memisahkan A (+1), C (0), lalu B (−1).

## 2. Mini-tabel rekursif setelah pemisahan kelompok seri

**Urutan tie-break:** poin → poin pertemuan langsung, diterapkan ulang pada setiap kelompok yang masih seri → SG pertemuan langsung.

### Data laga

Laga antar empat tim yang seri:

| Laga | Hasil |
| --- | --- |
| A vs B | A menang 1–0 |
| A vs C | A menang 1–0 |
| D vs A | D menang 1–0 |
| B vs C | B menang 1–0 |
| C vs D | C menang 1–0 |
| D vs B | D menang 1–0 |

Laga tambahan hanya untuk menyamakan poin keseluruhan tanpa memasukkan lawan tambahan ke kelompok seri:

| Laga | Hasil |
| --- | --- |
| E vs A | E menang 1–0 |
| B vs F | B menang 1–0 |
| C vs G | C menang 1–0 |
| H vs D | H menang 1–0 |

### Hitungan manual

- Poin keseluruhan: A = 6, B = 6, C = 6, D = 6. E dan H masing-masing hanya 3; F dan G 0. Jadi mini-tabel hanya memakai A/B/C/D.
- Poin pada mini-tabel pertama:

| Tim | Menang | Kalah | Poin mini |
| --- | ---: | ---: | ---: |
| A | 2 | 1 | 6 |
| B | 1 | 2 | 3 |
| C | 1 | 2 | 3 |
| D | 2 | 1 | 6 |

- Mini-tabel pertama membentuk dua kelompok seri: `[A, D]` dan `[B, C]`.
- Rekursi kelompok `[A, D]`: laga D vs A dimenangkan D, maka **D di atas A**.
- Rekursi kelompok `[B, C]`: laga B vs C dimenangkan B, maka **B di atas C**.

### Urutan akhir kelompok seri

**D, A, B, C.** Laga E/F/G/H tidak ikut pertemuan langsung karena mereka bukan anggota kelompok poin 6.

## 3. Seri poin, dipisahkan oleh selisih skor

**Urutan tie-break:** poin → SG keseluruhan → skor cetak keseluruhan.

### Data laga

| Laga | Hasil |
| --- | --- |
| A vs B | A menang 4–0 |
| B vs C | B menang 2–0 |
| C vs A | C menang 1–0 |

### Hitungan manual

- Ketiga tim memiliki satu menang dan satu kalah: A = B = C = 3 poin.
- SG keseluruhan:

| Tim | Skor cetak | Skor kebobolan | SG |
| --- | ---: | ---: | ---: |
| A | 4 | 1 | +3 |
| B | 2 | 4 | −2 |
| C | 1 | 2 | −1 |

### Urutan akhir

**A, C, B.** Kriteria SG langsung cukup; skor cetak tidak perlu dipakai.

## 4. Walkover dan diskualifikasi

**Konfigurasi khusus:** kemenangan walkover dicatat resmi sebagai 3–0 dan memberi 3 poin. Diskualifikasi (`DQ_FORFEIT_ALL`) memberi lawan kemenangan resmi 3–0 pada setiap laga terjadwal melawan tim yang didiskualifikasi.

**Urutan tie-break:** poin → SG keseluruhan → skor cetak keseluruhan.

### Data laga

| Laga | Status / hasil resmi |
| --- | --- |
| A vs B | A menang normal 2–1 |
| A vs C | A menang walkover 3–0 |
| B vs C | Seri normal 1–1 |
| A vs D | D didiskualifikasi; A menang resmi 3–0 |
| B vs D | D didiskualifikasi; B menang resmi 3–0 |
| C vs D | D didiskualifikasi; C menang resmi 3–0 |

### Hitungan manual

| Tim | Poin | Skor cetak | Skor kebobolan | SG |
| --- | ---: | ---: | ---: | ---: |
| A | 9 | 8 | 1 | +7 |
| B | 4 | 5 | 3 | +2 |
| C | 4 | 4 | 4 | 0 |
| D | 0 | 0 | 9 | −9 |

- B dan C sama-sama memperoleh 4 poin.
- SG B (+2) lebih tinggi daripada C (0).

### Urutan akhir

**A, B, C, D.** Walkover dan diskualifikasi diproses sebagai hasil resmi sebelum poin serta tie-break dihitung.

## 5. Swiss: Buchholz lalu Sonneborn-Berger

**Konfigurasi khusus Swiss:** menang 1, seri ½, kalah 0. Tidak ada seri pada kasus ini.

**Urutan tie-break:** poin pertandingan → Buchholz → Sonneborn-Berger → undian.

### Data laga

| Ronde | Pasangan | Hasil |
| ---: | --- | --- |
| 1 | A vs B | A menang |
| 1 | C vs F | C menang |
| 1 | D vs E | E menang |
| 2 | A vs C | C menang |
| 2 | B vs D | B menang |
| 2 | E vs F | F menang |
| 3 | A vs F | A menang |
| 3 | B vs E | B menang |
| 3 | C vs D | D menang |

### Hitungan manual

Poin pertandingan akhir: A = 2, B = 2, C = 2, D = 1, E = 1, F = 1.

- Untuk A: Buchholz = poin lawan B (2) + C (2) + F (1) = **5**.
- Untuk C: Buchholz = poin lawan F (1) + A (2) + D (1) = **4**.
- Untuk B: Buchholz = poin lawan A (2) + D (1) + E (1) = **4**.
- C dan B masih seri setelah Buchholz, sehingga pakai Sonneborn-Berger:
  - C mengalahkan F (1) dan A (2), kalah dari D. SB C = 1 + 2 = **3**.
  - B mengalahkan D (1) dan E (1), kalah dari A. SB B = 1 + 1 = **2**.
- Untuk tim poin 1: D dan F sama-sama Buchholz 5. D mengalahkan C (2), sedangkan F hanya mengalahkan E (1), sehingga SB D = 2 dan SB F = 1. E memiliki Buchholz 4.

### Urutan akhir

**A, C, B, D, F, E.** A mengungguli C lewat Buchholz; C mengungguli B lewat Sonneborn-Berger.

## 6. Undian terakhir: deterministik karena tercatat

**Urutan tie-break:** poin → pertemuan langsung → SG → skor cetak → `DRAW_LOT`.

### Data laga

| Laga | Hasil |
| --- | --- |
| Alpha (`team-alpha`) vs Beta (`team-beta`) | Seri 1–1 |

### Hitungan manual

- Alpha dan Beta masing-masing memiliki 1 poin, 1 skor cetak, 1 skor kebobolan, dan SG 0.
- Pertemuan langsung juga seri 1–1. Semua kriteria sebelum undian habis.
- Panitia melakukan undian terakhir dan menyimpan catatan berikut sebagai input tetap untuk perhitungan ulang:

```json
{
  "id": "LOT-T6-001",
  "criterion": "DRAW_LOT",
  "drawSeed": "NGE-SPORT/T6/2026-12-02/001",
  "orderedTeamIds": ["team-beta", "team-alpha"]
}
```

- Mesin **tidak boleh mengundi ulang** saat menghitung ulang. Deterministik di sini berarti catatan undian yang sama selalu menghasilkan urutan yang sama.

### Urutan akhir

**Beta, Alpha.** Urutan datang dari `orderedTeamIds` pada catatan undian terakhir dan harus ditampilkan pada jejak audit.
