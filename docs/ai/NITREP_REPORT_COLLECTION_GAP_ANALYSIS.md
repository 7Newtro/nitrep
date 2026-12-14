# NITREP Report Collection Gap Analysis

Documentation only.

## 1. Classification legend

- SOURCE_AVAILABLE: original or synthetic sample present.
- PARTIALLY_AVAILABLE: some evidence present, but incomplete.
- SOURCE_MISSING: no sample or source found.
- NEEDS_USER_CONFIRMATION: evidence present but classification unclear.

## 2. Report family status

| Report family | Status | Evidence | Required original samples |
|---|---|---|---|
| Daily Site Patrol | PARTIALLY_AVAILABLE | `contoh inputan laporan tim/Patrol Report.txt`; `contoh inputan laporan tim/Laporan Patroli Gedung.txt` | Additional regional patrol reports. |
| Field Engineering Activity | SOURCE_MISSING | Form schema only in `src/report/formSchemas.ts` | Field engineering report samples. |
| Security Monitoring / Building Security | SOURCE_AVAILABLE | `contoh inputan laporan tim/CLS Kauditan Building Security Report 1.txt`; `contoh inputan laporan tim/CLS Manado Minahasa Building Security 1.txt` | Additional site and date variants. |
| BMH & OSP Monitoring | PARTIALLY_AVAILABLE | `src/fixtures/sampleReports.ts` | Standalone BMH/OSP reports beyond Daily Report. |
| DWDM Network Monitoring | PARTIALLY_AVAILABLE | `src/fixtures/sampleReports.ts` | Standalone DWDM reports and other routes. |
| Power System Monitoring | PARTIALLY_AVAILABLE | `src/fixtures/sampleReports.ts` | Standalone power system reports. |
| Generator Operation | PARTIALLY_AVAILABLE | `src/fixtures/sampleReports.ts` | Generator runtime and fuel reports. |
| Battery Inspection & Test | SOURCE_MISSING | Form schema only | Battery inspection reports. |
| Preventive Maintenance | SOURCE_MISSING | Form schema only | Preventive maintenance reports. |
| Corrective Maintenance | SOURCE_MISSING | Form schema only | Corrective maintenance reports. |
| Operational Incident | SOURCE_MISSING | Form schema only | Incident reports. |
| Custom Operational Report | PARTIALLY_AVAILABLE | `contoh inputan laporan tim/07-whatsapp-freeform.txt` | More freeform reports. |
| Report Surveillance | SOURCE_MISSING | No sample found | Surveillance report samples. |
| Daily Report Perangkat & ALPRO | SOURCE_AVAILABLE | `contoh inputan laporan tim/DAILY REPORT Perangkat & ALPRO NIT.txt`; `src/fixtures/sampleReports.ts` | Additional periods and sites. |
| Daily Report Line Cable | SOURCE_MISSING | No sample found | Line cable report samples. |
| Broadcast Incident / Repair | SOURCE_MISSING | No sample found | Broadcast incident/repair reports. |
| Optical Monitoring | PARTIALLY_AVAILABLE | Embedded in Daily Report Perangkat & ALPRO | Standalone optical monitoring reports. |
| PFE Monitoring | PARTIALLY_AVAILABLE | Embedded in Daily Report Perangkat & ALPRO | Standalone PFE reports. |
| CDN and Internet Based Platform Monitoring | SOURCE_MISSING | No sample found | CDN/internet monitoring reports. |
| Voice and Signaling Monitoring | SOURCE_MISSING | No sample found | Voice/signaling monitoring reports. |
| Regional infrastructure reports | PARTIALLY_AVAILABLE | Daily Report Perangkat & ALPRO (Manado area) | Other regional variants. |
| Health Team Patrol | NEEDS_USER_CONFIRMATION | `contoh inputan laporan tim/Laporan Kesehatan Team Patroli.txt` | Confirmation of intended category. |

## 3. Source availability summary

- SOURCE_AVAILABLE: 2
- PARTIALLY_AVAILABLE: 9
- SOURCE_MISSING: 9
- NEEDS_USER_CONFIRMATION: 1

## 4. Required next collection actions

1. Collect original samples for all SOURCE_MISSING families.
2. Confirm classification of Health Team Patrol.
3. Collect additional regional variants for partially available families.
4. Preserve original raw text and source references for every new sample.
5. Do not normalize or classify beyond evidenced content.