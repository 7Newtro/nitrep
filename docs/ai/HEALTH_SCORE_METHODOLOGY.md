# HEALTH_SCORE_METHODOLOGY.md — Metodologi Health Score (Objective 6)

## Lokasi
`src/health/healthScore.ts` — `computeHealthScore()`.

## Prinsip
- NO_DATA, STALE, INVALID, UNKNOWN tidak dihitung sebagai NORMAL.
- Health score dihitung hanya atas parameter dengan data quality VALID.
- Coverage dilaporkan terpisah: coverage = valid/total.
- Coverage < 0.5 -> INSUFFICIENT_DATA (overall null).
- Coverage < threshold (default 0.8) -> PARTIAL_COVERAGE.
- Overall = rata-rata kontribusi parameter VALID (NORMAL=100, WARNING=60, CRITICAL=0).

## Output terpisah
Overall operational condition, critical count, warning count, active alarm count, no data count, stale count, invalid count, monitoring coverage, last updated.

## Pembedaan
Equipment health, service availability, monitoring coverage, alarm severity, maintenance compliance TIDAK digabung menjadi satu angka tanpa metodologi.

## Test
`tests/health-score.test.ts` (9 assert).
