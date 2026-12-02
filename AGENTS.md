<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

<!-- END:nextjs-agent-rules -->

# ATURAN REPO NGE-SPORT

- Acuan produk: proposal PKM-K terbaru (Mesin Klasemen + alur multi-tahap). SPEC lama usang.
- Klasemen dan bagan gugur adalah dua format berbeda; urutan tahap bebas.
- Logika bisnis hanya di src/lib sebagai pure function. Jangan taruh logika di komponen.
- Hasil laga append-only (MatchResultLog). Dilarang menimpa atau menghapus hasil.
- Hanya registrasi berstatus PAID yang masuk tahap.
- UI berbahasa Indonesia, Rupiah via Intl.NumberFormat('id-ID'), data dummy saja.
- Secret hanya lewat environment variable, jangan di-commit (.env.local masuk .gitignore).
- Kerjakan satu langkah per sesi. Berhenti dan laporkan: file yang berubah, output tes, cara uji manual.
- Dilarang menyatakan "selesai" tanpa menampilkan output tes/lint/build yang benar-benar dijalankan.
Hemat konteks: jangan audit ulang repo; hanya sentuh src/lib/standings.ts, tests/standings.test.ts,
tests/benchmark.test.ts. Jalankan hanya npm test (lint dan build nanti). Laporan maksimal 15 baris.