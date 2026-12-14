# AI_BRAIN_ARCHITECTURE.md

## Siklus Kecerdasan
Engineer Input → AI Understanding → Backend Validation → Knowledge Storage → Knowledge Retrieval → Improved Analysis

## Komponen
- `server/aiBrain.ts` — orkestrasi understand/learn/retrieve/correct/analyze.
- `server/knowledgeRetention.ts` — siklus hidup pengetahuan + provenance + validasi.
- `server/knowledgeStore.ts` — dynamic few-shot examples.
- `server/aiContributionRegistry.ts` — audit kontribusi AI eksternal.
- `src/parser/semantic/naturalLanguageExtractor.ts` + `messageIntelligence.ts` — pemahaman deterministik.

## Persistensi
- Flat JSON: `data/knowledge_retention.json`, `data/knowledge_examples.json`, `data/ai_contributions.json`.
- Setiap pengetahuan memiliki sumber, waktu, status validasi, riwayat.

## Otoritas
- AI (OpenRouter) hanya mengusulkan; backend NITREP memvalidasi, menyimpan, menentukan status/threshold/alarm.
- Pengetahuan belum tervalidasi tidak dianggap fakta resmi.
- Koreksi engineer dicatat sebagai `user_correction` (unverified) dan memengaruhi analisis berikutnya via retrieval.

## Keamanan
- API key server-side; identity guard; redaksi secret; prompt injection defense di backend.
- AI tidak dapat mengubah business rules/konfigurasi produksi.
