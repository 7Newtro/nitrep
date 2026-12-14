# NITREP Report Mapping Matrix

Documentation only. Mappings are evidenced from source code, schemas, and available samples.

## 1. Mapping legend

- Canonical field: field in `CanonicalReportState` or Document IR.
- Normalization: `src/report/normalization.ts` or parser functions.
- Validation: `src/report/validation.ts`, `src/utils/dashboardMapping.ts`, or schema validation.
- Dashboard destination: canonical dashboard field or dynamic section.

## 2. Available report family mappings

| Raw report | Category | Canonical fields | Normalization | Validation | Dashboard destination |
|---|---|---|---|---|---|
| `contoh inputan laporan tim/Patrol Report.txt` | DAILY_SITE_PATROL | metadata, onDuty.patroli, conclusion, siteCondition | `normalizeAutomatic` or masterParser | Report template required fields; reportStateValidator | onDuty, conclusion, siteCondition cards |
| `contoh inputan laporan tim/Laporan Patroli Gedung.txt` | DAILY_SITE_PATROL | siteCondition.temperatureC, conclusion | masterParser site condition extraction | thresholdEngine | siteCondition card |
| `contoh inputan laporan tim/CLS Kauditan Building Security Report 1.txt` | SECURITY_MONITORING | bmhSecurity, siteCondition, onDuty | masterParser BMH/site extraction | classifyBmhStatus, thresholdEngine | BMH_OSP card, siteCondition card |
| `contoh inputan laporan tim/CLS Manado Minahasa Building Security 1.txt` | SECURITY_MONITORING | bmhSecurity, siteCondition, onDuty | masterParser BMH/site extraction | classifyBmhStatus, thresholdEngine | BMH_OSP card, siteCondition card |
| `src/fixtures/sampleReports.ts` | Daily Report Perangkat & ALPRO (composite) | optical.seaUsChannels, optical.iggChannels, optical.dwdmChannels, pfe, siteCondition, bbmGenset, bmhSecurity, onDuty, conclusion, nextFocus | masterParser extraction functions | reportStateValidator, thresholdEngine | Optical cards, PFE cards, siteCondition, BBM, BMH, personnel, conclusion |
| `contoh inputan laporan tim/07-whatsapp-freeform.txt` | CUSTOM_OPERATIONAL_REPORT or DAILY_SITE_PATROL | metadata, siteCondition, thirdPartyActivity | masterParser or AI document understanding | inputValidityGate | Dynamic sections and semanticObservations |
| `contoh inputan laporan tim/Laporan Kesehatan Team Patroli.txt` | NEEDS_USER_CONFIRMATION | personnel health status | Not evidenced | Not evidenced | Unknown |

## 3. AI document understanding mapping

| Raw report | Category | Canonical fields | Normalization | Validation | Dashboard destination |
|---|---|---|---|---|---|
| Any supported report text | DocumentIR.documentType | Document IR fields | `understandDocument` (server/documentUnderstanding.ts) | `validateDocumentIR` | Dynamic sections (pending approval) |
| Any supported report text | Dashboard mapping | DashboardMappingResult.fields | `dashboardMapOperational` (server/openrouter.ts) | `validateDestinationPath`, `validateValueForPath` | CanonicalReportState fields after approval |

## 4. Unknown destinationPath

- `src/utils/dashboardMapping.ts` only validates the root key. Any string under a known root can pass.
- `scratchpad/dm_result2.json` shows AI-emitted paths such as `siteCondition.0.ac1Status`, `siteCondition.0.ac2Status`, `siteCondition.0.generatorRoomStatus`, `siteCondition.0.plnStatus`, `siteCondition.0.atsStatus`, `bmhSecurity.0.cctvDisplayCount`, `bmhSecurity.0.cctvNotDisplayCount`, `bmhSecurity.0.aparCount`, `bmhSecurity.0.aparLowPressureCount`.
- These leaves are not defined in `RoomConditionItem` or `BmhSecurityItem`.

## 5. Non-canonical paths

- `siteCondition.0.ac1Status`
- `siteCondition.0.ac2Status`
- `siteCondition.0.generatorRoomStatus`
- `siteCondition.0.plnStatus`
- `siteCondition.0.atsStatus`
- `bmhSecurity.0.cctvDisplayCount`
- `bmhSecurity.0.cctvNotDisplayCount`
- `bmhSecurity.0.aparCount`
- `bmhSecurity.0.aparLowPressureCount`

## 6. Duplicate mappings

- `generatorStatus` mapped to `bbmGenset.0.statusText` in `scratchpad/dm_result2.json`, though it is not a fuel/genset metric.
- `securityNote` mapped to `bmhSecurity.0.statusText`, which can overwrite status with "Mancarli".
- `securityNote` also appears as a dynamic section observation.

## 7. Missing mappings

- Humidity is stored as `humidityPct` but not rendered in the dashboard table (per `docs/ai/DASHBOARD_MAPPING_MATRIX.md`).
- Battery voltage and fuel level rules are `NOT_CONFIGURED` in `src/report/rules.ts`.
- Generator runtime rule is `NOT_CONFIGURED` in `src/report/rules.ts`.
- Regional infrastructure report families have no dedicated canonical fields.

## 8. Ambiguous fields

- Temperature value with humidity suffix, e.g. `19,5°C/59`; the second number meaning is not evidenced.
- `Notes: Mancarli` has no evidenced interpretation.
- `APAR Total: 8 (OK) 1 (Low Pressure)` total count is not evidenced as a new derived total.
- `Generator OFF (PLN ON)` is not automatically an incident.
- `AC 2 OFF (OK)` is not automatically abnormal.

## 9. Regional variations

- Site groups: CLS Kauditan, DC MDO Centrum, CLS Manado-Minahasa.
- Building security report variants: Kauditan and Manado-Minahasa.
- Site-specific room sets: SEA-US, Rectifier, NMS, Data Center, Co-Location, Rectifier A/B.
- BBM genset slots differ by site and backup/main configuration.

## 10. Notes

- No universal thresholds are assumed; configured and unconfigured rules are separated in `src/report/rules.ts`.
- Dynamic sections are the intended channel for facts without canonical dashboard fields.