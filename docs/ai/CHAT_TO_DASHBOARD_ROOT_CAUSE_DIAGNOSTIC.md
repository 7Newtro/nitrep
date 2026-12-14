# NITREP — Chat-to-Dashboard Root Cause Diagnostic

Tanggal: 2026-12-14. Audit ini bersifat offline. Tidak ada perubahan kode. Tidak ada panggilan OpenRouter baru.

## 1. Ringkasan eksekutif

- Penyebab utama kegagalan laporan panjang (2494 karakter) adalah **HTTP 402 (kredit OpenRouter habis)**, bukan timeout, rate limit, parser, atau schema.
- Kegagalan dashboard mapping CLS pada budget lama 8192 adalah **output token exhaustion**: seluruh 8192 token completion dipakai reasoning tokens, content 0.
- Document Understanding CLS berhasil pada budget 16384 (2 dari 3 run). Run ke-3 gagal karena kredit habis.
- Konfigurasi runtime saat ini: OpenRouter configured + available + enabled. Gemini configured false (key tidak ada), jadi `GEMINI_ENABLED=true` tidak berarti Gemini aktif.
- Kualitas semantic pada benchmark CLS 330 karakter baik: fakta dan sumber terlacak. Kualitas pada laporan panjang belum terverifikasi karena 402.
- Ada temuan mapping: AI dapat mengeluarkan `destinationPath` yang bukan field kanonik (hanya root yang divalidasi frontend). Ini dapat membuat field tambahan di luar skema canonical.
- Fallback deterministik lulus uji 45/45 dan tidak mengarang fakta.

## 2. Audit konfigurasi runtime

| Item | Nilai aktual | Catatan |
|---|---|---|
| OPENROUTER_ENABLED | true | Health + status endpoint mengonfirmasi enabled true. |
| GEMINI_ENABLED | true (di .env) | Tidak berarti Gemini aktif. |
| GEMINI_API_KEY | tidak tersedia | `geminiConfigured: false`. AI fallback tetap deterministik. |
| Model identifier | openrouter/auto | Routed ke `deepseek/deepseek-v4.1-flash-1017` pada run yang berhasil. |
| Shared provider | Ya | Document Understanding dan Dashboard Mapping memanggil `callOpenRouterChat` yang sama. |
| Shared credentials | Ya | `readApiKey()` yang sama. |
| Shared config | Ya | `readOpenRouterConfig()` yang sama. |
| Shared error handling | Ya | HTTP 402, timeout, empty, refusal, truncation, malformed JSON diklasifikasikan di `callOpenRouterChat`. |
| Deterministic fallback | Ya | `generateGroundedAnswer` dipakai saat OpenRouter tidak ready atau gagal. |

Perbedaan state yang harus dibedakan:

| State | Bukti |
|---|---|
| Provider configured | `openrouterConfigured: true` (key ada). |
| Provider available | `isOpenRouterReady(): true`. |
| Request sent | maxTokensSent 16384/8192 pada diag-attempts. |
| Request succeeded | HTTP 200 pada run 1, 2, 4, 5. |
| Semantic processing succeeded | resultOk true pada run 1, 2 (DU). |
| Dashboard mapping succeeded | Tidak ada run live yang sukses pada budget 16384. |

## 3. Audit pipeline

| Tahap | Input | Output | Status | Sumber hasil | Masalah |
|---|---|---|---|---|---|
| 1. Raw report input | Teks laporan dari pengguna. | String raw. | OK | Pengguna | Tidak ada. |
| 2. Document Understanding | Teks (slice 16000). | JSON Document IR atau error. | CLS sukses 2/3 run; long 402. | OpenRouter | Kredit habis untuk long. |
| 3. Document Segmentation | Di dalam model. | Section/subsection. | Sukses pada CLS. | OpenRouter | Belum terverifikasi untuk long. |
| 4. Document IR generation | Output model. | IR JSON. | Sukses pada CLS. | OpenRouter | Belum terverifikasi untuk long. |
| 5. Document IR validation | JSON mentah. | IR tervalidasi atau null. | Lulus (7 + 8 test). | Deterministik | Tidak ada. |
| 6. Semantic Dashboard Mapping | Teks + reportSummary. | fields + documentIR atau error. | 8192 truncated; 16384 belum live. | OpenRouter | Token exhaustion pada 8192; kredit pada long. |
| 7. Canonical path/type validation | destinationPath + value. | path valid/invalid, value coerced. | Lulus (47 test). | Deterministik | Root-only validation menerima leaf non-kanonik. |
| 8. Dynamic Sections generation | documentIR.dynamicSections. | Section pending. | approvalStatus pending. | OpenRouter + validasi | Belum ada apply tanpa approval. |
| 9. Human Review | fields + sections. | Pilihan user. | Membutuhkan APPLY. | Pengguna | Semua section tercentang default. |
| 10. Apply Approved Data | Approved fields/sections. | CanonicalReportState diperbarui. | Hanya pada approval. | Deterministik | Field non-kanonik dapat dibuat. |

## 4. Audit kualitas semantic understanding

Bukti dari `scratchpad/full_result2.json` (CLS 330 karakter):

- 6 dynamic sections dengan `approvalStatus: pending`.
- 9 source references, satu per kalimat sumber.
- 5 measurements, 8 operational states.
- Fakta terlacak dengan `sourceText` pada setiap item.
- Unresolved items dipertahankan: tanggal, waktu, personel, cuaca, arti "Mancarli", ambiguitas total APAR, lokasi leak, follow-up.
- Kasus semantik wajib lulus pada `tests/duse-semantic-cases.test.ts` (8/8): Generator OFF/PLN ON bukan gangguan; AC 2 OFF (OK) bukan abnormal; ATS Motorized (Normal) membedakan tipe dan kondisi; Temperature 19,5/59 tidak mengasumsikan 59; Notes: Mancarli dipertahankan; APAR total tidak mengarang total baru.

Keterbatasan:

- Kualitas semantic untuk laporan panjang (2494 karakter) belum terverifikasi karena 402.
- Nilai `ac2Status` "standby" bukan enum MeasurementStatus; dipertahankan sebagai teks. Ini bukan bug, tetapi bukan status operasional final.

## 5. Audit output dan token

Konfigurasi terverifikasi:

| Item | Nilai | Bukti |
|---|---|---|
| Document Understanding maxTokens | 16384 | Kode + mock + diag (maxTokensSent 16384). |
| Dashboard Mapping maxTokens | 16384 (setelah fix) | Kode + mock. Diag lama 8192. |
| Input slice DU/Dashboard | 16000 karakter | Kode. |
| Message slice callOpenRouterChat | 20000 karakter | Kode. |
| Timeout | 60000 ms default | Kode. |
| Retries | 1 | Kode. |

Temuan token:

- Run 1 DU CLS: HTTP 200, finish stop, completion 10490, reasoning 7951, content 9638. Sukses.
- Run 2 DU CLS: HTTP 200, finish stop, completion 11786, reasoning 8725, content 11882. Sukses.
- Run 4-5 Dashboard CLS (8192): HTTP 200, finish length, completion 8192, reasoning 8192, content 0. Token exhaustion.
- Run 7-9 DU long: HTTP 402, content 0. Kredit habis.
- Run 10-12 Dashboard long: HTTP 402, content 0. Kredit habis.

Klasifikasi kegagalan tetap terpisah: timeout, empty choices, refusal, truncation/token exhaustion, empty output, malformed JSON, credit 402.

Reasoning tokens tidak dianggap hasil pemetaan. Response gagal/terpotong/tidak valid mengembalikan `{ ok: false, reason }` dan tidak dianggap lengkap.

## 6. Audit deterministic fallback

| Pemeriksaan | Hasil | Bukti |
|---|---|---|
| Tidak mengarang fakta | Lulus | `tests/ai-fallback-integrity.test.ts`: 45 pass. |
| Tidak berpura-pura AI | Lulus | `isAiGenerated: false` pada fallback. |
| Status sumber diketahui | Lulus | Response menandai fallback. |
| Kegagalan OpenRouter tidak disamarkan | Lulus | Server mengembalikan error; frontend menampilkan notifikasi. |
| Hasil parsial tidak dianggap lengkap | Lulus sebagian | `ok: false` pada gagal. JSON parsial yang valid tetap `ok: true` dengan missingInformation. |
| Tidak ada mutasi state akibat gagal | Lulus | `handleAnalyzeAndMapToDashboard` return sebelum menyimpan hasil. |
| Dynamic Sections butuh approval | Lulus | Checkbox + APPLY. |

## 7. Bukti konkret: satu fakta dari laporan asli

Fakta sumber: "Temperature 21.5°C" (CLS Kauditan benchmark).

| Tahap | Representasi |
|---|---|
| Raw report | "Temperature 21.5°C." |
| Document IR | Measurement `{ name: "Temperature", value: 21.5, unit: "°C" }`; item `ITEM_TEMPERATURE` extractedValue 21.5, sourceText "Temperature 21.5°C.", validationStatus VALID. |
| Semantic mapping | Field `temperatureC` value 21.5, extractionStatus EXPLICIT, sourceText "Temperature 21.5°C", destinationPath `siteCondition.0.temperatureC`. |
| Hasil akhir setelah validasi | `validateValueForPath` menerima 21.5; `applyFieldToState` menulis ke `siteCondition[0].temperatureC` setelah approval. |

Fakta tidak hilang pada benchmark CLS. Untuk laporan panjang, tidak ada bukti karena 402.

## 8. Klasifikasi temuan

### 8.1 Confirmed root cause

1. Laporan panjang 2494 karakter gagal karena OpenRouter HTTP 402 (kredit habis), bukan token exhaustion, timeout, parser, atau schema.
2. Dashboard mapping CLS pada budget 8192 gagal karena output token exhaustion: 8192 reasoning tokens, 0 content.

### 8.2 Probable root cause

1. Laporan panjang kemungkinan membutuhkan lebih dari 16384 output tokens, tetapi belum terverifikasi karena kredit habis.
2. Mapping dapat menghasilkan `destinationPath` non-kanonik (hanya root divalidasi), sehingga nilai dapat masuk ke field di luar skema canonical dan mungkin tidak tampil di dashboard standar.

### 8.3 Configuration issue

1. `GEMINI_ENABLED=true` tidak berarti Gemini aktif karena `GEMINI_API_KEY` tidak ada. Health menunjukkan `geminiConfigured: false`.
2. `.env.example` default `OPENROUTER_MAX_OUTPUT_TOKENS=2048` berbeda dengan default kode 8192, tetapi mapping dan DU menggunakan 16384 eksplisit, sehingga tidak memengaruhi kedua tugas.

### 8.4 Semantic understanding issue

1. Tidak ada bukti kehilangan semantic pada benchmark CLS 330 karakter.
2. Kualitas semantic untuk laporan panjang belum terverifikasi.

### 8.5 Mapping issue

1. AI dapat mengeluarkan path seperti `siteCondition.0.ac1Status`, `siteCondition.0.ac2Status`, `siteCondition.0.generatorRoomStatus`, `siteCondition.0.plnStatus`, `siteCondition.0.atsStatus`, `bmhSecurity.0.cctvDisplayCount`, `bmhSecurity.0.cctvNotDisplayCount`, `bmhSecurity.0.aparCount`, `bmhSecurity.0.aparLowPressureCount`. Field ini tidak ada di `RoomConditionItem` atau `BmhSecurityItem`.
2. `generatorStatus` dipetakan ke `bbmGenset.0.statusText`, meski bukan metrik BBM/genset.
3. `securityNote` dipetakan ke `bmhSecurity.0.statusText`, yang dapat menimpa status dengan "Mancarli".

### 8.6 Output/token issue

1. Budget 8192 terlalu kecil untuk dashboard mapping karena reasoning tokens.
2. Budget 16384 belum diverifikasi live untuk dashboard mapping.
3. Laporan panjang belum mencapai model karena 402.

### 8.7 Fallback issue

1. Fallback deterministik aman dan lulus uji.
2. JSON parsial yang valid tetap diperlakukan sebagai sukses dengan `missingInformation`. Ini dapat disalahartikan sebagai hasil lengkap bila pengguna menyetujui tanpa review.

### 8.8 Unverified assumptions

1. Apakah 16384 cukup untuk laporan panjang.
2. Apakah mapping non-kanonik tampil benar di dashboard.
3. Apakah dynamic section rendering end-to-end berjalan.
4. Apakah source containment check cukup untuk mencegah halusinasi pada laporan panjang.

## 9. Rekomendasi perbaikan paling kecil (belum diterapkan)

1. Tambah kredit OpenRouter, lalu jalankan ulang dashboard mapping CLS dan laporan panjang untuk verifikasi live.
2. Perketat validasi `destinationPath` pada level leaf (allow-list field kanonik), bukan hanya root, agar AI tidak membuat field di luar skema. Pertahankan dynamic sections untuk data non-kanonik.
3. Tambahkan uji E2E otomatis untuk rendering dynamic section dan alur apply.
4. Jangan ubah threshold, canonical rules, atau arsitektur.

Tidak ada perubahan kode yang dilakukan selama diagnostik ini.

## 10. Hasil uji offline

- `tests/document-understanding.test.ts`: 7 pass, 0 fail.
- `tests/duse-semantic-cases.test.ts`: 8 pass, 0 fail.
- `tests/dashboard-mapping.test.ts`: 47 pass, 0 fail.
- `tests/openrouter-integration.test.ts`: 12 pass, 0 fail.
- `tests/ai-fallback-integrity.test.ts`: 45 pass, 0 fail.
- `npm test`: exit code 0.
- `pnpm exec tsc --noEmit`: pass.
- `pnpm run build`: pass.
- `scratchpad/verify_audit.ts`: 20 pass, 0 fail.

STOP. Menunggu persetujuan sebelum perbaikan.