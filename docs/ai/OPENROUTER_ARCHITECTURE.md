# OPENROUTER_ARCHITECTURE.md — Integrasi OpenRouter (RIVAL.AI)

## Ringkasan

NITREP menggunakan OpenRouter sebagai provider AI eksternal melalui API OpenAI-compatible.
Implementasi server-side berada di `server/openrouter.ts`. API key (`OPENAI_API_KEY` /
`OPENROUTER_API_KEY`) **hanya dibaca backend**, tidak pernah dikirim ke frontend, dicetak
ke log, atau dimasukkan ke response AI.

## Konfigurasi (env)

- `OPENAI_API_KEY` / `OPENROUTER_API_KEY` — secret server-side.
- `OPENAI_BASE_URL` / `OPENROUTER_BASE_URL` — host (default `https://openrouter.ai`).
- `OPENROUTER_MODEL` / `OPENAI_MODEL` — model (default `openrouter/auto`).
- `OPENROUTER_ENABLED` / `OPENAI_ENABLED` / `AI_ENABLED` — switch privasi data.
- `OPENROUTER_TIMEOUT_MS`, `OPENROUTER_MAX_INPUT_CHARS`, `OPENROUTER_MAX_OUTPUT_TOKENS`,
  `OPENROUTER_MAX_RETRIES` — guard teknis.

Switch privasi: default production = off (aman) sampai kebijakan data disetujui;
development default on bila key ada.

## Endpoint

- `GET /api/openrouter/status` — status (boolean + model, tanpa secret).
- `POST /api/openrouter/chat` — chat operasional (scope guard + identity guard + fallback deterministik).
- `POST /api/openrouter/analyze` — AI Analysis terstruktur (membedakan fakta vs interpretasi).

## Keamanan

- Key tidak pernah keluar proses server (`readApiKey` privat, redaksi di error).
- Scope guard `isOperationalInput` menolak input non-operasional sebelum AI dipanggil.
- Identity guard `shouldBlockRequest` memblokir percobaan ekstraksi secret / prompt injection.
- Output disanitasi (`sanitizeOutputForSecrets`) sebelum dikirim ke client.
- Kegagalan OpenRouter → fallback deterministik; raw input tidak hilang.

## Knowledge Retention

Setiap respons OpenRouter yang berhasil disimpan sebagai Raw AI Response, lalu diusulkan
sebagai AI Proposed Knowledge (`proposeKnowledge`). Validasi memisahkan:
raw_response → proposed → validated/rejected → operational_fact (membutuhkan bukti).

Lihat `docs/ai/KNOWLEDGE_RETENTION.md`.
