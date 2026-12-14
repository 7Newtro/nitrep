# KNOWLEDGE_RETENTION.md — Penyimpanan & Pemanfaatan Pengetahuan Internal

## Prinsip

NITREP tidak melakukan fine-tuning model. Knowledge Retention adalah penyimpanan dan
pemanfaatan pengetahuan internal yang tervalidasi (flat JSON, tanpa DB).

## Siklus Hidup (terpisah tegas)

1. `raw_response` — respons mentah AI (OpenRouter).
2. `proposed` — AI Proposed Knowledge (belum diverifikasi).
3. `validated` — lolos validasi (auto untuk istilah/sinonim low-risk; manual untuk lainnya).
4. `rejected` — ditolak.
5. `operational_fact` — fakta operasional kritis (membutuhkan bukti + persetujuan).
6. `user_correction` — koreksi pengguna sebagai kandidat pembelajaran (unverified).

## Validasi sesuai risiko

- Istilah & sinonim low-risk → auto-validasi dengan aturan aman (`isSafeTerm`).
- Fakta operasional kritis → membutuhkan bukti (`promoteToOperationalFact` menolak tanpa evidence
  atau tanpa status validated).
- Informasi ambigu → tetap `unverified` (proposed).

## Provenance

Setiap entri mencatat: sumber (openrouter/user/parser/historical), model, rawResponseId,
inputHash, waktu pembuatan, status validasi, validator, alasan.

## Modul & Endpoint

- Modul: `server/knowledgeRetention.ts`.
- File data: `data/knowledge_retention.json`.
- Endpoint: `/api/knowledge/propose`, `/validate`, `/reject`, `/promote`, `/correction`,
  `/list`, `/get`, `/relevant`.

## Aturan keras

- AI tidak boleh otomatis mengubah yang belum diverifikasi menjadi fakta operasional.
- Hasil analisis AI bukan fakta terverifikasi (verificationLevel selalu ditandai).
- User corrections diproses sebagai kandidat, tidak langsung menjadi fakta.
