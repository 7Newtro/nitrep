# RAW_INPUT_FULL_AUDIT — Audit RAW REPORT INPUT, Generate, dan Tampilan Dashboard

> Tanggal audit: **2027-01-01**.
> Lingkup: `src/App.tsx`, `src/utils/userPreferences.ts`, `src/utils/rawReportSync.ts`,
> `src/dashboard/VisualDashboard.tsx`, `src/parser/masterParser.ts`, `server.ts`,
> browser lokal (`http://localhost:3000`) dan live (`https://nitrep.onrender.com`)
> memakai Chrome headless + `puppeteer-core`.
> Tidak ada secret yang ditulis di dokumen ini.
> Perubahan audit ini ada di working tree dan **belum di-push/deploy**.

---

## 1. Ringkasan

Keluhan yang diaudit: RAW REPORT INPUT tidak menampilkan data yang seharusnya
saat input dan setelah GENERATE DASHBOARD, serta perubahan belum terlihat di browser.

Hasil audit:

1. **Data RAW tidak hilang.** Untuk `contoh inputan laporan tim/New Input Laporan.txt`,
   textarea tetap berisi seluruh laporan setelah input, setelah Generate, setelah reload,
   dan tersimpan di localStorage. Panjang 3.931 karakter setelah normalisasi baris
   (file 4.117 karakter karena 186 pasangan CRLF). Isinya sama dengan input.
2. **Dashboard menampilkan data RAW.** Semua nilai kunci dari laporan uji muncul di
   dashboard: SEA-US, IGG, DWDM CIENA6500 PNK-MDO, DWDM NOKIA MDO-MAMI, PFE SEA-US,
   PFE BIFROST, Site Condition, BBM, BMH/OSP, On Duty, Kesimpulan. Tidak ada pesan
   `NO STRUCTURED DATA` atau `EMPTY STATE`.
3. **Penyebab tampak "tidak menampilkan data":**
   - Textarea panjang dibatasi tinggi layar dan scroll di dalam. Saat paste, posisi
     scroll/caret bisa di bawah, sehingga yang terlihat hanya sebagian laporan.
   - Browser bisa masih memakai cache `index.html` lama yang menunjuk bundle lama.
     Live sekarang sudah menyajikan bundle baru, tetapi cache browser tetap perlu
     di-bypass.
4. **Perbaikan yang diterapkan:**
   - `src/App.tsx`: tinggi textarea konsisten 80vh, ada info jumlah karakter/baris,
     petunjuk scroll, tombol **Tampilkan semua / Perkecil tampilan**, dan scroll
     kembali ke atas saat GENERATE DASHBOARD.
   - `server.ts`: `index.html` dikirim dengan `Cache-Control: no-cache, no-store,
     must-revalidate`, `Pragma: no-cache`, `Expires: 0` agar browser mengambil
     bundle terbaru setelah deploy.

---

## 2. Bukti audit browser

Skrip: `scratchpad/audit_raw_full.cjs`, `scratchpad/audit_persistence.cjs`,
`scratchpad/audit_raw_expand.cjs` (tidak di-commit).

| Cek | Hasil |
|---|---|
| Textarea sama dengan input (normalisasi CRLF→LF) | PASS — 3.931 karakter |
| Setelah GENERATE DASHBOARD | PASS — textarea tetap 3.931 karakter |
| Setelah reload halaman | PASS — RAW + dashboard dipulihkan dari `rival.userPreferences.v1` |
| Setelah Clear + reload | PASS — RAW kosong, dashboard empty state |
| Nilai kunci dashboard (CIENA, NOKIA, PFE, suhu, BBM, On Duty) | PASS — tidak ada yang hilang |
| `Tampilkan semua` | PASS — tinggi 718px → 3.366px |
| Scroll textarea setelah Generate | PASS — kembali ke 0 |
| Error console / page error | 0 |
| `node tests/view-check.cjs` | 11 OK, JS errors NONE |
| `node tests/mobile-375-check.cjs` | 6 PASS, 0 FAIL |
| `npm test` | exit 0 (semua suite) |
| `pnpm exec tsc --noEmit` / `pnpm run build` | PASS |
| Audit live pra-deploy (`BASE_URL=https://nitrep.onrender.com`) | PASS — raw 3.931 karakter, semua nilai kunci ada, 0 error |

Catatan: textarea browser menormalkan `\r\n` menjadi `\n`. Perbedaan ini tidak
mengubah tampilan baris. Jika program lain membandingkan string persis, normalisasi
baris dulu.

---

## 3. Catatan perilaku yang bukan kehilangan data

- Dashboard tetap menampilkan baris template kosong (`—` / NO DATA) untuk item yang
  tidak dilaporkan, misalnya Line 2 DWDM NOKIA saat laporan hanya memuat Line 1.
  Ini sengaja: tidak ada nilai karangan.
- `Main tank : 5000 L` pada CLS Manado-Minahasa saat ini ditempatkan pada baris
  Main Genset. Bukan kehilangan data, tetapi pemetaan BBM multi-genset bisa
  disempurnakan terpisah.
- Live sudah memuat label `DWDM CIENA6500 PNK-MDO` dan `DWDM NOKIA MDO-MAMI`
  (dicek di bundle `assets/index-nC9z5iFv.js`). Jika browser masih menampilkan versi
  lama, lakukan hard refresh atau Clear site data.

---

## 4. Petunjuk lintas AI (baca sebelum melanjutkan)

1. Baca `docs/ai/AI_HANDOFF.md` → `CURRENT_STATE.md` → `TASK_QUEUE.md` → dokumen ini.
2. Jangan menyimpulkan RAW hilang hanya dari tangkapan layar. Ukur:
   - `document.querySelector('textarea').value` sebelum dan sesudah Generate;
   - isi `localStorage.getItem('rival.userPreferences.v1')` (`rawInputText`, `reportState`);
   - teks `#telin-visual-dashboard`.
3. Jalankan baseline sebelum mengubah kode:
   `pnpm exec tsc --noEmit && npm test && pnpm run build`.
4. Untuk audit RAW + dashboard:
   - lokal: `node scratchpad/audit_raw_full.cjs`
   - live: `BASE_URL=https://nitrep.onrender.com node scratchpad/audit_raw_full.cjs`
   (skrip ini hanya membaca UI, tidak menulis data ke server).
5. Jangan memakai AI untuk mengarang nilai yang tidak ada di RAW. Parser deterministik
   tetap sumber kebenaran.
6. Jika menambah bagian baru (contoh DWDM NOKIA), perbarui bersamaan:
   `src/schema/types.ts` (tipe + `createEmptyReportState`),
   `src/parser/validation/reportStateValidator.ts`,
   `src/parser/masterParser.ts` (ekstraksi + executive summary),
   `src/parser/rules/thresholdReactive.ts`,
   `src/dashboard/VisualDashboard.tsx` (kartu, overview, tabel),
   `src/utils/rawReportSync.ts` (sinkronisasi edit ke RAW).
7. Saat mengubah UI yang terlihat pengguna, cek desktop dan mobile 375px. Jangan
   commit `scratchpad/` atau file input tim.
8. Klaim hanya `IMPLEMENTED + TESTED` bila sudah dijalankan. Jangan klaim perbaikan
   live sebelum commit, push ke `main` + `master`, deploy Render, lalu jalankan ulang
   audit terhadap live.

---

## 5. Status git

- Basis: `main` = `origin/main` = `b2295a2`.
- Perubahan audit ini: `src/App.tsx`, `server.ts`, `docs/ai/RAW_INPUT_FULL_AUDIT.md`,
  dan pointer di `docs/ai/AI_HANDOFF.md`.
- **Belum di-commit / belum di-push / belum di-deploy.**
