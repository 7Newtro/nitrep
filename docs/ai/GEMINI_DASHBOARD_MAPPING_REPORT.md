# Gemini Dashboard Mapping Report

Date: 2026-12-17.

## Scope
Menambahkan alur pemetaan laporan teks ke dashboard menggunakan Gemini, menggantikan ketergantungan OpenRouter pada fitur mapping.

## Changes
- Backend: endpoint baru `POST /api/gemini/analyze` dengan `task=dashboard_mapping`.
- Backend: fungsi `geminiDashboardMap()` memanggil Gemini dan mengembalikan fields, missing information, conflicts, dan ringkasan.
- Frontend: tombol `ANALYZE & MAP TO DASHBOARD (GEMINI)` pada RAW REPORT INPUT.
- Frontend: modal review mapping (`DashboardMappingReviewModal`) untuk menyetujui/menolak field sebelum diterapkan.
- Apply menggunakan `applyDashboardMapping()` dari `src/utils/dashboardMapping.ts`.

## Verification
- `pnpm exec tsc --noEmit`: PASS.
- `pnpm run build`: PASS.
- Live test terbatas oleh kuota Gemini (429 Quota exceeded). Fallback deterministik tetap aktif.

## Next Steps
- Tambah kuota/billing Gemini agar mapping live dapat diuji.
- Uji end-to-end dengan laporan CLS Kauditan.
