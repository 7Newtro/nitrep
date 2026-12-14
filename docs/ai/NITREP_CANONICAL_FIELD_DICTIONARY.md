# NITREP Canonical Field Dictionary

Documentation only. Fields are listed from actual source schemas.

## 1. Canonical report state fields (`src/schema/types.ts`)

| Canonical field name | Original field label | Description | Data type | Unit | Required/optional/conditional | Applicable report categories | Normalization rule | Validation rule | Source evidence |
|---|---|---|---|---|---|---|---|---|---|
| isParsed | Parsed state | Whether report state has structured data. | boolean | none | Required | All | Set by parser. | Boolean only. | `src/schema/types.ts` |
| rawReportText | Raw report text | Original report text preserved. | string | none | Required | All | Store input unchanged. | Non-empty when parsed. | `src/schema/types.ts` |
| metadata.reportTitle | Report title | Report title. | string | none | Required | All | From input or document context. | Non-empty. | `src/schema/types.ts` |
| metadata.reportDayDate | Report date | Report date. | string | none | Required | All | From input or context. | Non-empty. | `src/schema/types.ts` |
| metadata.weather | Weather | Weather condition. | string | none | Optional | Patrol, Security, Building | From input. | Text. | `src/schema/types.ts` |
| executiveSummary.seaUsStatus | SEA-US status | SEA-US optical status. | MeasurementStatus | none | Conditional | Daily Report Perangkat & ALPRO | From optical extraction. | Enum status. | `src/schema/types.ts` |
| optical.seaUsChannels[].txPower | TX power | SEA-US TX power. | number/null | dBm | Conditional | Daily Report Perangkat & ALPRO | Regex extraction. | Finite number or null. | `src/schema/types.ts`, `src/parser/masterParser.ts` |
| optical.seaUsChannels[].rxPower | RX power | SEA-US RX power. | number/null | dBm | Conditional | Daily Report Perangkat & ALPRO | Regex extraction. | Finite number or null. | `src/schema/types.ts`, `src/parser/masterParser.ts` |
| pfe.seaUsTotal.currentMa | PFE current | PFE SEA-US total current. | number/null | mA | Conditional | Daily Report Perangkat & ALPRO | Regex extraction. | Finite number or null. | `src/schema/types.ts`, `src/parser/masterParser.ts` |
| pfe.seaUsTotal.voltageV | PFE voltage | PFE SEA-US total voltage. | number/null | V | Conditional | Daily Report Perangkat & ALPRO | Regex extraction. | Finite number or null. | `src/schema/types.ts`, `src/parser/masterParser.ts` |
| siteCondition[].locationGroup | Location group | Site group for room. | enum | none | Required per row | Power, Security, Patrol | From section/site context. | Allowed enum values. | `src/schema/types.ts` |
| siteCondition[].roomName | Room name | Room name. | string | none | Required per row | Power, Security, Patrol | From report text. | Non-empty. | `src/schema/types.ts` |
| siteCondition[].unitAc | AC units | AC units in room. | string | none | Optional | Power, Security, Patrol | From report text. | Text. | `src/schema/types.ts` |
| siteCondition[].temperatureC | Room temperature | Room temperature. | number/null | °C | Conditional | Power, Security, Patrol | From report text. | Finite number or null. | `src/schema/types.ts` |
| siteCondition[].humidityPct | Humidity | Room humidity. | number/null | %RH | Conditional | Building Security | From `Temperature: x/y` format. | Finite number or null. | `src/schema/types.ts` |
| siteCondition[].status | Room status | Room condition status. | MeasurementStatus | none | Required per row | Power, Security, Patrol | Threshold evaluation. | Enum status. | `src/schema/types.ts` |
| bbmGenset[].locationName | Genset location | Genset location. | string | none | Required per row | Power, Generator | From report text. | Non-empty. | `src/schema/types.ts` |
| bbmGenset[].dailyTankLiters | Daily tank | Daily tank liters. | number/null | L | Conditional | Power, Generator | From report text. | Finite number or null. | `src/schema/types.ts` |
| bbmGenset[].mainTankLiters | Main tank | Main tank liters. | number/null | L | Conditional | Power, Generator | From report text. | Finite number or null. | `src/schema/types.ts` |
| bmhSecurity[].itemName | BMH/OSP item | BMH/OSP item name. | string | none | Required per row | BMH & OSP, Security | From report text. | Non-empty. | `src/schema/types.ts` |
| bmhSecurity[].statusText | Status text | Original status text. | string | none | Required per row | BMH & OSP, Security | From report text. | Non-empty. | `src/schema/types.ts` |
| bmhSecurity[].status | Status | Classified status. | MeasurementStatus | none | Required per row | BMH & OSP, Security | classifyBmhStatus. | Enum status. | `src/schema/types.ts`, `src/parser/masterParser.ts` |
| onDuty.nitManado | NIT on duty | NIT personnel list. | string[] | none | Conditional | Patrol, Security | From report text. | Array of strings. | `src/schema/types.ts` |
| onDuty.patroli | Patrol on duty | Patrol personnel list. | string[] | none | Conditional | Patrol, Security | From report text. | Array of strings. | `src/schema/types.ts` |
| conclusion | Conclusion | Conclusion lines. | string[] | none | Optional | All | From report text. | Array of strings. | `src/schema/types.ts` |
| nextFocus | Next focus | Action items. | string[] | none | Optional | All | From report text. | Array of strings. | `src/schema/types.ts` |
| documentContext.siteLabel | Site label | Site label. | string | none | Optional | All | Context engine. | Text. | `src/schema/types.ts` |
| documentContext.reportDateIso | Report date ISO | ISO date. | string | none | Optional | All | Context engine. | ISO date. | `src/schema/types.ts` |
| documentContext.weatherLabel | Weather label | Weather label. | string | none | Optional | All | Context engine. | Text. | `src/schema/types.ts` |
| semanticObservations | Semantic observations | Structured observations. | SemanticObservation[] | none | Optional | All | Semantic extraction. | Array. | `src/schema/types.ts` |
| thirdPartyActivity.status | Third-party status | Third-party activity status. | enum | none | Optional | BMH & OSP, Security | From report text. | NO_ACTIVITY/DETECTED/NOT_REPORTED. | `src/schema/types.ts` |
| conflicts | Conflicts | Conflicting values. | string[] | none | Optional | All | Conflict detection. | Array. | `src/schema/types.ts` |
| unmatchedSegments | Unmatched segments | Segments not mapped. | string[] | none | Optional | All | Parser. | Array. | `src/schema/types.ts` |

## 2. Document IR fields (`src/schema/documentIR.ts`)

| Canonical field name | Original field label | Description | Data type | Unit | Required/optional/conditional | Applicable report categories | Normalization rule | Validation rule | Source evidence |
|---|---|---|---|---|---|---|---|---|---|
| documentType | Document type | Classified document type. | enum | none | Required | All | AI/document understanding. | Allowed enum. | `src/schema/documentIR.ts` |
| documentTitleOriginal | Original title | Original title text. | string | none | Required | All | Preserve original. | Non-empty. | `src/schema/documentIR.ts` |
| documentLanguage | Language | Document language. | enum | none | Required | All | AI/document understanding. | id/en/mixed/unknown. | `src/schema/documentIR.ts` |
| metadata | Metadata | Site, date, time, personnel, weather, reportTitle. | object | none | Required | All | Extract from report. | Object. | `src/schema/documentIR.ts` |
| dynamicSections | Dynamic sections | Non-canonical sections preserved. | DynamicSection[] | none | Optional | All | AI/document understanding. | Array. | `src/schema/documentIR.ts` |
| entities | Entities | Extracted entities. | object[] | none | Optional | All | AI/document understanding. | Array. | `src/schema/documentIR.ts` |
| observations | Observations | Extracted observations. | object[] | none | Optional | All | AI/document understanding. | Array. | `src/schema/documentIR.ts` |
| measurements | Measurements | Extracted measurements. | object[] | none | Optional | All | AI/document understanding. | Array. | `src/schema/documentIR.ts` |
| operationalStates | Operational states | Extracted states. | object[] | none | Optional | All | AI/document understanding. | Array. | `src/schema/documentIR.ts` |
| sourceReferences | Source references | Source text references. | object[] | none | Required for traceability | All | Preserve source text. | Array. | `src/schema/documentIR.ts` |
| unresolvedItems | Unresolved items | Ambiguous/unresolved facts. | string[] | none | Optional | All | AI/document understanding. | Array. | `src/schema/documentIR.ts` |
| conflicts | Conflicts | Conflicting facts. | string[] | none | Optional | All | AI/document understanding. | Array. | `src/schema/documentIR.ts` |
| originalText | Original text | Full original text. | string | none | Required | All | Preserve input. | Non-empty. | `src/schema/documentIR.ts` |

## 3. Canonical report object fields (`src/report/types.ts`)

| Canonical field name | Original field label | Description | Data type | Unit | Required/optional/conditional | Applicable report categories | Normalization rule | Validation rule | Source evidence |
|---|---|---|---|---|---|---|---|---|---|
| identity.reportId | Report ID | Unique report ID. | string | none | Required | All | Generated on normalization. | Non-empty. | `src/report/types.ts` |
| identity.reportCategory | Category | Report category. | ReportCategory | none | Required | All | From input. | Allowed enum. | `src/report/types.ts` |
| identity.lifecycle | Lifecycle | Draft/validated/generated/final. | ReportLifecycle | none | Required | All | Set by validation/generation. | Allowed enum. | `src/report/types.ts` |
| metadata.site | Site | Site name. | string | none | Required | All | From state or input. | Non-empty. | `src/report/types.ts` |
| metadata.date | Date | Report date. | string | none | Required | All | From state or input. | Non-empty. | `src/report/types.ts` |
| metadata.personnel | Personnel | Personnel list. | string[] | none | Required | All | From state or input. | Non-empty array. | `src/report/types.ts` |
| activity.description | Activity | Activity description. | string | none | Required | All | From input or raw text slice. | Non-empty. | `src/report/types.ts` |
| findings | Findings | Findings list. | ReportFinding[] | none | Optional | All | From state or manual input. | Non-empty observation. | `src/report/types.ts`, `src/report/validation.ts` |
| technicalMeasurements | Technical measurements | Key-value measurements. | Record | varies | Optional | All | From state. | Keys/values. | `src/report/types.ts` |
| operationalStatus | Operational status | Overall status. | ReportStatus | none | Required | All | From input. | Allowed enum. | `src/report/types.ts` |
| actions | Actions | Action list. | ReportAction[] | none | Optional | All | From input. | Array. | `src/report/types.ts` |
| recommendations | Recommendations | Recommendation list. | ReportRecommendation[] | none | Optional | All | From state or input. | Array. | `src/report/types.ts` |
| sourceProvenance | Source provenance | MANUAL/AUTOMATIC/MIXED. | enum | none | Required | All | Set by normalization. | Allowed enum. | `src/report/types.ts` |
| aiGenerated | AI generated | Whether narrative was AI-generated. | boolean | none | Required | All | Set by generator. | Boolean. | `src/report/types.ts` |

## 4. Notes

- Original labels are preserved where evidenced in sample reports and schema comments.
- Fields without configured thresholds are marked `NOT_CONFIGURED` in `src/report/rules.ts`.
- Non-canonical fields may be created by AI mapping; see `NITREP_REPORT_MAPPING_MATRIX.md`.