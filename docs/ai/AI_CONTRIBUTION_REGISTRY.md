# AI_CONTRIBUTION_REGISTRY.md — External AI Contribution Registry (Objective 7)

## Lokasi
- Kode: `server/aiContributionRegistry.ts`
- Penyimpanan: `data/ai_contributions.json` (flat JSON, tanpa DB)
- Endpoint: `GET /api/ai/contributions`, `GET /api/ai/contributions/get`, `POST /api/ai/contributions/feedback`

## Field per kontribusi
Contribution ID, Request ID, Timestamp, Provider, Model, Model version, Request context ref, Prompt template version, Raw response ref, Structured response, Token usage, Estimated cost, Latency, Processing status, Validation status, Evaluation result, User feedback, Rejection reason, Knowledge candidates, Reuse count, Related operational event, Related source message, Error info.

## Keamanan
- API key/secret tidak pernah disimpan.
- Output direduksi (redacted) sebelum simpan (`sk-`, `AIza`, Bearer, api_key= patterns).
- Data minimization: raw snippet dibatasi 1000 char; related source message 500 char.
- Retention: maksimal 5000 entri terakhir.

## Integrasi
- `POST /api/openrouter/chat`: catat success/failure + latency + token usage.
- `POST /api/openrouter/analyze`: catat success/failure + latency.

## Test
`tests/ai-contribution-registry.test.ts` (14 assert).
