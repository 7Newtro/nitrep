# ALARM_ENGINE.md — Mesin Alarm Terpusat (Objective 4,5)

## Lokasi
`src/alarm/alarmEngine.ts` — fungsi murni: `evaluateDataQuality`, `evaluateOperationalCondition`, `evaluateAlarm`.

## Fitur
- Threshold evaluation (critical/warning band, configured flag).
- Data freshness (expectedIntervalMs, maxAgeMs, future timestamp invalid).
- Data validation (null/empty/NaN/unit mismatch/type).
- Alarm lifecycle (ACTIVE/ACKNOWLEDGED/CLEARED/RESOLVED).
- Severity classification (operational condition terpisah dari alarm).
- Hysteresis (recovery band) untuk mencegah flapping.
- Debounce (conditionSince + debounceMs).
- Recovery conditions (recoveryMet).
- Acknowledgment (acknowledged tidak auto-clear).
- Maintenance tidak menormalisasi kondisi.
- Audit trail via `reasons[]`.

## Aturan wajib
- NO_DATA bukan NORMAL.
- Stale/invalid data tidak masuk perhitungan health score tanpa aturan eksplisit.
- History alarm tidak dihapus saat kembali normal (caller bertanggung jawab menyimpan).
- Setiap perubahan status memiliki timestamp (conditionSince) dan sumber.

## Test
`tests/alarm-engine.test.ts` (23 assert).
