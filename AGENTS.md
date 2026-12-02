<!-- BEGIN:nextjs-agent-rules -->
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

<!-- END:nextjs-agent-rules -->
