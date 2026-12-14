# NITREP Master Report Registry

Phase 1 operational report knowledge collection. Documentation only.

## 1. Purpose

This registry is the reference foundation for report structure recognition. It preserves original meaning and does not normalize or change application data.

## 2. Registry entries

| Report category ID | Report name | Purpose | Operational domain | Source evidence | Known regional variations | Existing application form mapping | Collection completeness | Outstanding information |
|---|---|---|---|---|---|---|---|---|
| DAILY_SITE_PATROL | Daily Site Patrol Report | Record routine site patrol findings and status. | Site operations / patrol | `src/report/registry.ts`; `contoh inputan laporan tim/Patrol Report.txt`; `contoh inputan laporan tim/Laporan Patroli Gedung.txt` | Manado area wording; WhatsApp freeform variant in `contoh inputan laporan tim/07-whatsapp-freeform.txt` | `DAILY_SITE_PATROL` in `src/report/formSchemas.ts` and `src/report/registry.ts` | PARTIALLY_AVAILABLE | Exact regional template variants beyond Manado are not evidenced. |
| FIELD_ENGINEERING_ACTIVITY | Field Engineering Activity Report | Record field engineering tasks and results. | Field engineering | `src/report/registry.ts`; `src/report/formSchemas.ts` | None evidenced | `FIELD_ENGINEERING_ACTIVITY` | SOURCE_MISSING | No original field-engineering sample report is present in repository. |
| SECURITY_MONITORING | Security Monitoring Report | Record building security conditions, CCTV, vehicles, guards. | Building security | `contoh inputan laporan tim/CLS Kauditan Building Security Report 1.txt`; `contoh inputan laporan tim/CLS Manado Minahasa Building Security 1.txt`; `src/report/registry.ts` | CLS Kauditan and CLS Manado-Minahasa variants | `SECURITY_MONITORING` | SOURCE_AVAILABLE | Full patrol/security variants may exist but are not in repository. |
| BMH_OSP_MONITORING | BMH & OSP Monitoring Report | Record BMH, OSP, and third-party activity. | OSP / BMH | `src/fixtures/sampleReports.ts` (BMH SEA-US, IGG, OSP Telin); `src/report/registry.ts` | SEA-US, IGG, BIFROST, OSP Telin segments | `BMH_OSP_MONITORING` | PARTIALLY_AVAILABLE | Additional regional OSP routes are not evidenced. |
| DWDM_NETWORK_MONITORING | DWDM Network Monitoring Report | Record DWDM line power and status. | Optical network | `src/fixtures/sampleReports.ts` (DWDM 6500 PNK-MDO); `src/report/registry.ts` | PNK-MDO route | `DWDM_NETWORK_MONITORING` | PARTIALLY_AVAILABLE | Other DWDM routes are not evidenced. |
| POWER_SYSTEM_MONITORING | Power System Monitoring Report | Record PLN, rectifier, battery, UPS status. | Power systems | `src/fixtures/sampleReports.ts`; `src/report/registry.ts` | Site-specific room sets | `POWER_SYSTEM_MONITORING` | PARTIALLY_AVAILABLE | Thresholds for battery and fuel are not configured. |
| GENERATOR_OPERATION | Generator Operation Report | Record generator fuel, runtime, status. | Generator systems | `src/fixtures/sampleReports.ts` (BBM GENSET); `src/report/registry.ts` | Kauditan and Manado-Minahasa genset slots | `GENERATOR_OPERATION` | PARTIALLY_AVAILABLE | Generator runtime samples are not evidenced. |
| BATTERY_INSPECTION_TEST | Battery Inspection & Test Report | Record battery voltage, capacity, internal resistance. | Battery systems | `src/report/registry.ts`; `src/report/formSchemas.ts` | None evidenced | `BATTERY_INSPECTION_TEST` | SOURCE_MISSING | No battery inspection sample report is present. |
| PREVENTIVE_MAINTENANCE | Preventive Maintenance Report | Record preventive maintenance activities. | Maintenance | `src/report/registry.ts`; `src/report/formSchemas.ts` | None evidenced | `PREVENTIVE_MAINTENANCE` | SOURCE_MISSING | No preventive maintenance sample report is present. |
| CORRECTIVE_MAINTENANCE | Corrective Maintenance Report | Record faults and repairs. | Maintenance | `src/report/registry.ts`; `src/report/formSchemas.ts` | None evidenced | `CORRECTIVE_MAINTENANCE` | SOURCE_MISSING | No corrective maintenance sample report is present. |
| OPERATIONAL_INCIDENT | Operational Incident Report | Record incidents, impact, root cause. | Incident management | `src/report/registry.ts`; `src/report/formSchemas.ts` | None evidenced | `OPERATIONAL_INCIDENT` | SOURCE_MISSING | No incident sample report is present. |
| CUSTOM_OPERATIONAL_REPORT | Custom Operational Report | Capture reports not matching standard categories. | Mixed | `src/report/registry.ts`; `src/report/formSchemas.ts` | Freeform WhatsApp report | `CUSTOM_OPERATIONAL_REPORT` | PARTIALLY_AVAILABLE | Criteria for custom classification are not evidenced. |

## 3. Additional operational report families

| Family | Proposed mapping | Source evidence | Status |
|---|---|---|---|
| Report Surveillance | SECURITY_MONITORING or BMH_OSP_MONITORING, depending on content | No sample file found | SOURCE_MISSING |
| Daily Report Perangkat & ALPRO | Composite daily report; overlaps DAILY_SITE_PATROL, DWDM, POWER_SYSTEM, PFE, BMH_OSP | `src/fixtures/sampleReports.ts`; `contoh inputan laporan tim/DAILY REPORT Perangkat & ALPRO NIT.txt` | SOURCE_AVAILABLE |
| Daily Report Line Cable | Likely DWDM or BMH_OSP | No sample file found | SOURCE_MISSING |
| Broadcast Incident / Repair | OPERATIONAL_INCIDENT or CORRECTIVE_MAINTENANCE | No sample file found | SOURCE_MISSING |
| Optical Monitoring | DWDM_NETWORK_MONITORING or part of Daily Report Perangkat & ALPRO | `src/fixtures/sampleReports.ts` | PARTIALLY_AVAILABLE |
| PFE Monitoring | POWER_SYSTEM_MONITORING or part of Daily Report Perangkat & ALPRO | `src/fixtures/sampleReports.ts` | PARTIALLY_AVAILABLE |
| CDN and Internet Based Platform Monitoring | No evidenced mapping | No sample file found | SOURCE_MISSING |
| Voice and Signaling Monitoring | No evidenced mapping | No sample file found | SOURCE_MISSING |
| Regional infrastructure reports | Regional variant of Daily Report Perangkat & ALPRO | `contoh inputan laporan tim/DAILY REPORT Perangkat & ALPRO NIT.txt` (Manado area) | PARTIALLY_AVAILABLE |

## 4. Source sample inventory

| File | Lines | Family evidenced |
|---|---|---|
| `contoh inputan laporan tim/DAILY REPORT Perangkat & ALPRO NIT.txt` | 175 | Daily Report Perangkat & ALPRO |
| `contoh inputan laporan tim/CLS Kauditan Building Security Report 1.txt` | 101 | Building Security |
| `contoh inputan laporan tim/CLS Manado Minahasa Building Security 1.txt` | 234 | Building Security |
| `contoh inputan laporan tim/Patrol Report.txt` | 102 | Patrol Report |
| `contoh inputan laporan tim/Laporan Patroli Gedung.txt` | 22 | Patrol Report |
| `contoh inputan laporan tim/Laporan Kesehatan Team Patroli.txt` | 7 | Health Team Patrol (unclassified) |
| `contoh inputan laporan tim/07-whatsapp-freeform.txt` | 16 | WhatsApp freeform |
| `src/fixtures/sampleReports.ts` | 1 | Synthetic fixture mirroring Daily Report Perangkat & ALPRO |

## 5. Collection completeness summary

- SOURCE_AVAILABLE: 2 (SECURITY_MONITORING sample, Daily Report Perangkat & ALPRO)
- PARTIALLY_AVAILABLE: 7 categories/families
- SOURCE_MISSING: 5 categories/families
- NEEDS_USER_CONFIRMATION: 1 (Health Team Patrol classification)