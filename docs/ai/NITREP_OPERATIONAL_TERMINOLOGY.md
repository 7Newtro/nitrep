# NITREP Operational Terminology Registry

Documentation only. Meanings are recorded only where evidenced.

## 1. Abbreviations and terms

| Term | Meaning (evidence only) | Evidence | Notes |
|---|---|---|---|
| TX | Transmit power | `src/fixtures/sampleReports.ts`; `src/parser/masterParser.ts` | Unit dBm in samples. |
| RX | Receive power | `src/fixtures/sampleReports.ts`; `src/parser/masterParser.ts` | Unit dBm in samples. |
| dBm | Decibel-milliwatts (unit for optical power) | `src/fixtures/sampleReports.ts` | Used for TX/RX. |
| PAC | Air conditioner unit label | `src/fixtures/sampleReports.ts` | Full expansion not evidenced. |
| AC | Air conditioner | `src/fixtures/sampleReports.ts` | Contextual. |
| PFE | Power feed equipment (context) | `src/fixtures/sampleReports.ts`; `src/schema/types.ts` | Full expansion not evidenced. |
| PU | Power unit in PFE BIFROST | `src/fixtures/sampleReports.ts` | Full expansion not evidenced. |
| Conv | Converter in PFE SEA-US | `src/fixtures/sampleReports.ts` | Full expansion not evidenced. |
| BMH | BMH monitoring item | `src/fixtures/sampleReports.ts`; `src/schema/types.ts` | Full expansion not evidenced. |
| OSP | OSP monitoring item | `src/fixtures/sampleReports.ts`; `src/schema/types.ts` | Full expansion not evidenced. |
| DWDM | DWDM network | `src/fixtures/sampleReports.ts` | Full expansion not evidenced. |
| IGG | IGG optical route | `src/fixtures/sampleReports.ts` | Full expansion not evidenced. |
| SEA-US | SEA-US optical route | `src/fixtures/sampleReports.ts` | Route name. |
| BIFROST | BIFROST PFE system | `src/fixtures/sampleReports.ts` | System name. |
| FP | FP optical route number | `src/fixtures/sampleReports.ts` | e.g. FP1000. |
| MMR | Room label | `src/parser/masterParser.ts` | Full expansion not evidenced. |
| NMS | Room label | `src/parser/masterParser.ts` | Full expansion not evidenced. |
| CLS | Site label | `src/fixtures/sampleReports.ts` | Full expansion not evidenced. |
| DC | Data center site label | `src/fixtures/sampleReports.ts` | Contextual. |
| NIT | Network Indonesia Timur | `src/fixtures/sampleReports.ts` | Evidenced in report title. |
| WITA | Time zone label | `contoh inputan laporan tim/CLS Kauditan Building Security Report 1.txt` | Full expansion not evidenced. |
| BBM | Fuel | `src/fixtures/sampleReports.ts` | Contextual. |
| GENSET | Generator set | `src/fixtures/sampleReports.ts` | Contextual. |
| OTDR | OTDR test reference | `src/fixtures/sampleReports.ts` | Full expansion not evidenced. |
| NEC | Vendor reference | `src/fixtures/sampleReports.ts` | Full expansion not evidenced. |
| CCTV | CCTV camera system | `contoh inputan laporan tim/CLS Kauditan Building Security Report 1.txt` | Contextual. |
| APAR | Fire extinguisher | `contoh inputan laporan tim/CLS Kauditan Building Security Report 1.txt` | Contextual. |
| DB (vehicle plate prefix) | Vehicle plate prefix | `contoh inputan laporan tim/CLS Kauditan Building Security Report 1.txt` | Contextual. |

## 2. Status vocabulary

| Status | Meaning | Evidence |
|---|---|---|
| NORMAL | Normal condition | `src/report/rules.ts`; `src/status/statusStandard.ts` |
| MONITORING | Monitoring condition | `src/report/rules.ts` |
| WARNING | Warning condition | `src/report/rules.ts` |
| ABNORMAL | Abnormal condition | `src/report/rules.ts` |
| CRITICAL | Critical condition | `src/report/rules.ts` |
| NO_DATA | No data reported | `src/report/rules.ts` |
| NOT_REPORTED | Reported without value | `src/parser/masterParser.ts` |
| UNRESOLVED | Ambiguous value | `src/schema/documentIR.ts` |
| CONFLICT | Conflicting values | `src/schema/documentIR.ts` |
| NOT_CONFIGURED | Threshold not configured | `src/report/rules.ts` |

## 3. Notes

- Abbreviations without evidenced full expansion are marked as not evidenced.
- No abbreviation meaning was inferred beyond source text.