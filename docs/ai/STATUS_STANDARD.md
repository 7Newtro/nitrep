# STATUS_STANDARD.md — Standar Status Terpadu (Objective 2)

## Dimensi status (sumber kebenaran)
Setiap objek operasional boleh memiliki beberapa dimensi sekaligus:
- **Operational Condition**: NORMAL / WARNING / CRITICAL
- **Data Quality**: VALID / NO_DATA / STALE / INVALID / UNKNOWN
- **Alarm State**: ACTIVE / ACKNOWLEDGED / CLEARED / RESOLVED
- **Workflow State**: PLANNED / PENDING / ONGOING / BLOCKED / AWAITING_VERIFICATION / COMPLETED / VERIFIED / CLOSED / MAINTENANCE

## Standar status global (legacy single-label)
NORMAL, WARNING, CRITICAL, ALARM, NO_DATA, STALE_DATA, INVALID_DATA, UNKNOWN, DISABLED, MAINTENANCE, ACKNOWLEDGED, RESOLVED, CLOSED.

## Aturan
- Jangan menyatukan kategori berbeda makna.
- Acknowledge alarm tidak mengubah kondisi menjadi NORMAL.
- Maintenance dibuat tidak mengubah kondisi perangkat menjadi NORMAL.
- Null bukan zero; missing bukan normal; empty string bukan data valid.
- NO_DATA/UNKNOWN tidak dihitung sebagai NORMAL.

## Implementasi
- `src/status/statusStandard.ts` — tipe, helper, `globalStatusFromDimensions()`.
- `src/alarm/alarmEngine.ts` — mesin evaluasi terpusat.
- `src/health/healthScore.ts` — metodologi health score.

## Mapping lama
`legacyMeasurementToOperational()` memetakan MeasurementStatus lama (ALERT/ABNORMAL -> CRITICAL, WATCH/MONITORING -> WARNING, NORMAL/OK -> NORMAL).
