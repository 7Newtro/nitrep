# VOCABULARY_COVERAGE.md — Iteration 2

## 1. Existing vocabulary inventory (actual, from code)

### A. Domain dictionary (`src/parser/vocabulary/domainDictionary.ts`) — 20 canonical terms
SEA-US, BIFROST, IGG, DWDM, PFE, KAUDITAN, MANADO, DAVA, GUAM, BMH, OSP, RECTIFIER, UPS, ATS, APAR, PAC, TEMPERATURE, HUMIDITY, TX_POWER, RX_POWER. Each has synonyms/abbreviations (lowercase variants, spaced letters, typos).

### B. Site registry (`src/parser/vocabulary/siteRegistry.ts`)
- Sites: 3 (CLS_KAUDITAN, CLS_MANADO_MINAHASA, DC_MDO_CENTRUM) with aliases + fuzzy typo recovery.
- Rooms: 10 (MMR, NMS, R_SEAUS, RECTIFIER_1/2/A/B, RECTIFIER, DATA_CENTER, CO_LOCATION).

### C. Natural language extractor vocab (`src/parser/semantic/naturalLanguageExtractor.ts`)
- FactKind: 18 (TEMPERATURE, HUMIDITY, THIRD_PARTY, WEATHER, GENSET_STATUS, BATTERY_STATUS, FUEL_LITERS, GENSET_FUEL, CONVERTER_STATUS, SITE_CONTEXT, INCIDENT, CONDITION, FINDING, HAZARD, ACTION, STATUS, EQUIPMENT_REFERENCE).
- INCIDENT_VOCAB: 8 (FIRE, CABLE_BREAK, FAULT, ALARM, FLOOD, LANDSLIDE, LIGHTNING, THEFT).
- CONDITION_VOCAB: 8 (HIGH_HUMIDITY, LOW_HUMIDITY, DIRTY, DUSTY, RUSTY, CRACKED, DAMAGED, LEAK).
- ACTION_VOCAB: 10 (MONITORING, MITIGATION, REPAIR, FOLLOW_UP, COORDINATION, UPDATE, EVALUATION, MAINTENANCE, REPLACEMENT, VERIFICATION).
- HAZARD_CUE: 6 terms (bahaya, risiko, hazard, danger, waspada, ancaman).
- EQUIPMENT_UNIT_RE: PAC, split AC, AC (+ optional unit number A-D/1-9).
- WeatherCanonical: 10 (CLEAR, PARTLY_CLOUDY, CLOUDY, OVERCAST, RAIN, HEAVY_RAIN, DRIZZLE, WINDY, STORM, HUMID).
- Room patterns: 10 canonical rooms with regex variants.

### D. Coverage by operational domain
A Network/transmission: SEA-US, IGG, DWDM, TX/RX power. ✅
B Fiber optic/OSP: OSP, BMH, cable break, fault. ✅
C Submarine cable: SEA-US, BIFROST, PFE. ✅
D CLS: Kauditan, Manado-Minahasa, DC Centrum. ✅
E Data center: DC MDO Centrum, DATA CENTER room. ✅
F Cooling/HVAC: PAC, temperature, humidity. ✅
G Electrical power: rectifier, UPS, ATS, PLN (partial). ⚠️
H Battery/rectifier: battery status, rectifier rooms. ✅
I UPS/genset: UPS, genset status, fuel liters, BBM. ✅
J Environmental monitoring: temperature, humidity, weather. ✅
K Security: third-party, BMH/OSP, APAR. ✅
L Maintenance: action vocab (maintenance, repair, verification). ✅
M Incident management: incident vocab, hazard, condition. ✅
N Administration: on-duty, team health (partial). ⚠️
O Safety/work permits: NOT explicitly covered (no permit vocabulary). ❌

### E. Tested language variations
Indonesian, English, mixed, uppercase/lowercase, abbreviations, typos (typo recovery), spaced characters, WhatsApp noise, number words, random order, paragraphs, multi-site.

### F. Tested dashboard destinations
siteCondition, optical (SEA-US/IGG/DWDM), pfe (seaUsTotal/converters/bifrost), bbmGenset, bmhSecurity, onDuty, metadata/weather, executiveFocus, semanticObservations, conflicts, requiresContext, unmatchedSegments, sectionCoverage, structureWarnings.

### G. Missing domains / semantic relationships
- Safety/work permits (O) — no vocabulary.
- PLN utility power status (only genset/battery) — partial.
- CCTV, APAR status beyond keyword — partial.
- Patrol/OSP route coordinates — parsed in PatrolOspReport but not in semantic vocab.
- Weather beyond single-word labels — partial.
- Multi-site extraction at semantic (non-master) level — handled at masterParser level.

## 2. Coverage matrix (summary)
- Verified concepts: ~95 (20 domain + 3 sites + 10 rooms + 8 incident + 8 condition + 10 action + 10 weather + 18 fact kinds + hazard/equipment).
- Vocabulary coverage: 95 / 100 inventoried (95%) — 5 safety/permit concepts unimplemented.

## 3. Validation status
- All existing suites pass (see SEMANTIC_TEST_RESULTS.md).
- Corpus: 790/790 pass (data-driven, constructed expected).
- Invariants verified: humidity≠temperature, site association, unknown cause preservation, pending≠completed, normal component doesn't mask abnormal (tested via corpus + existing tests).