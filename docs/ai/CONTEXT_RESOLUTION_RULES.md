# CONTEXT_RESOLUTION_RULES.md — Aturan Resolusi Konteks Pesan

## 1. Prinsip
- Konteks harus punya batas eksplisit: gunakan conversation_id, report_id, event_id, site_id.
- Jangan gunakan kemiripan kata sebagai satu-satunya dasar penggabungan event.
- Jika ada beberapa kemungkinan event, jangan pilih spekulatif; minta klarifikasi atau simpan terpisah.

## 2. Relasi yang Didukung
- NEW_FACT: menambah fakta baru pada konteks yang sesuai (tanpa merge spekulatif).
- UPDATE_FACT: memperbarui fakta (status update dengan identitas sama).
- CORRECT_FACT: mengoreksi fakta sebelumnya (intent koreksi + identitas sama).
- CONFIRM_FACT: mengonfirmasi fakta (intent konfirmasi).
- COMPLETE_EVENT: menyelesaikan pekerjaan (intent completion + identitas sama).
- NEW_EVENT: event baru (domain berbeda atau identitas tidak terbukti).
- UNRELATED: tidak berhubungan dengan konteks sebelumnya.
- AMBIGUOUS: beberapa kandidat event; minta klarifikasi.

## 3. Kondisi Merge (shouldMerge=true)
Hanya: CORRECT_FACT, CONFIRM_FACT, COMPLETE_EVENT, UPDATE_FACT — dan hanya bila identitas terbukti:
- domain sama; DAN
- site sama atau salah satu tidak tersedia; DAN (untuk equipment) equipment sama atau tidak disebut.

## 4. Aturan Anti-Leakage
- Site/room tidak ditebak; jika tidak tersedia, tandai requiresContext/unknown.
- Room context lama tidak bocor ke section site berikutnya.
- Incident adalah kejadian baru; tidak mewarisi room context lama.
- Fuel adalah atribut equipment (genset), bukan room.

## 5. Klarifikasi
Ambigu (multiple candidate events dengan domain/site sama) -> clarificationNeeded=true + clarificationQuestion. Penyimpanan preliminary tetap berjalan (tidak memblokir).