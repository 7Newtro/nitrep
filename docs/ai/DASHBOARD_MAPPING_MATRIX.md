# DASHBOARD_MAPPING_MATRIX.md — Iteration 2

## Existing sectionCoverage / structureWarnings
- Added in iteration 1 to CanonicalReportState (`sectionCoverage`, `structureWarnings`).
- Populated by sectionSegmenter in masterParser.
- Not yet visualized in VisualDashboard (deferred).

## Mapping (FactKind → dashboard section)
- TEMPERATURE/HUMIDITY → siteCondition (RoomConditionItem).
- THIRD_PARTY → thirdPartyActivity.
- WEATHER → metadata.weather.
- GENSET_STATUS → executiveSummary.sitePowerStatus.
- BATTERY_STATUS → (not mapped to a card; informational).
- FUEL_LITERS/GENSET_FUEL → bbmGenset.
- CONVERTER_STATUS → pfe.seaUsConverters.
- INCIDENT/CONDITION/FINDING/HAZARD/ACTION/STATUS/EQUIPMENT_REFERENCE → semanticObservations (with destination via dashboardRegistry).
- SITE_CONTEXT → audit trail only.

## Humidity display
- Stored as `humidityPct` on RoomConditionItem.
- Dashboard (VisualDashboard) currently does not render humidity column; status/threshold uses it.
- Recommended: add humidity column when site condition table is next updated (deferred, low risk).

## Coverage panel
- sectionCoverage tracks kind/heading/lineCount/site/extracted/status.
- structureWarnings lists sections with no extracted data.
- Visualization deferred to avoid misleading percentages.