# MESSAGE_INTELLIGENCE_ARCHITECTURE.md — Context-Free & Context-Aware Message Processing

## 1. Tujuan
NITREP dapat menerima pesan bebas (pendek, tidak terstruktur, tanpa konteks sebelumnya, dari luar konteks laporan) dan menginterpretasikannya menjadi fakta operasional, tanpa mengarang data yang hilang.

## 2. Entitas (Req §2)
- **RawMessage**: pesan asli pengguna (id, text, receivedAt, conversationId, reportId, siteId).
- **MessageInterpretation**: hasil interpretasi (intent, domains, facts, unknowns, dashboardEligibility, preliminary, clarificationNeeded, contextRelation).
- **OperationalFact**: fakta yang diekstrak (provenance lengkap).
- **OperationalEvent**: kejadian/aktivitas operasional (id, domain, site, status, factIds).
- **Report**: kumpulan informasi pelaporan (CanonicalReportState existing).
- **ConversationContext**: konteks percakapan (conversationId, reportId, eventIds, siteContext, messages).
- **SiteContext**: identitas lokasi (siteId, siteLabel, confidence, source).

Satu pesan dapat menghasilkan beberapa fakta. Beberapa pesan dapat memperbarui satu event HANYA jika hubungan dan identitas terbukti. Pesan tidak otomatis dianggap laporan baru; event tidak digabung hanya karena kata kunci sama.

## 3. Modul
- `src/parser/semantic/messageIntelligence.ts` — lapisan baru di atas `extractFactsFromText`.
- Reuse: `naturalLanguageExtractor.ts`, `documentContext.ts`, `siteRegistry.ts`, `sectionSegmenter.ts`, `masterParser.ts`.
- Tidak ada parser/context engine/database baru selain modul ini (reuse existing).

## 4. Alur
```
RawMessage.text
  -> classifyIntent (context-free)
  -> classifyDomains / classifyPrimaryDomain
  -> extractFactsFromText (existing, reuse)
  -> toOperationalFact (provenance)
  -> detectUnknowns
  -> mapToDashboardBuckets
  -> (opsional) resolveContextRelation (context-aware)
  -> MessageInterpretation
```

## 5. Intent
FACT_REPORT, STATUS_UPDATE, PLANNED_ACTIVITY, CORRECTION, CONFIRMATION, COMPLETION, NEW_EVENT, QUERY, UNRELATED, UNKNOWN.

## 6. Operational Domain (hierarchy)
OSP/Fiber Optic, Cable Landing Station, Submarine Cable, Optical Transmission, Network, Data Center, Power System, PLN, ATS, Genset, UPS, Rectifier, Battery, PFE, PAC/HVAC, Environmental Monitoring, Civil Work, Maintenance, Preventive/Corrective Maintenance, Incident, Safety, Security, Work Permit, Inspection.

Klasifikasi yang belum pasti diberi label provisional (melalui confidence/origin), bukan dipaksakan.

## 7. Provenance OperationalFact
rawMessageId, rawText, extractedValue, entity, domain, domains, site, room, equipment, eventAssociation, originalTimestamp, inputTimestamp, confidence, verificationStatus, origin, extractionMethod, revisionHistory, kind, unit, requiresContext, contextMissing, dashboardEligible, preliminary.

Origin: OBSERVED/REPORTED/INFERRED/SUSPECTED/CONFIRMED/VERIFIED. Inference (fromContext) tidak ditampilkan sebagai fakta terkonfirmasi.

## 8. Uncertainty & Clarification
Unknowns dideteksi: site, time, contextMissing, contractor, purpose, network_impact, verification. Pesan tetap disimpan sebagai preliminary; pertanyaan klarifikasi hanya jika ada beberapa kandidat event (ambigu) — tidak memblokir penyimpanan.

## 9. Dashboard Mapping
Buckets: confirmed, preliminary, planned, ongoing, completed, unverified. Fakta belum terverifikasi tidak masuk metrik kondisi aktual (confirmed). Informasi parsial ditampilkan sebagai preliminary.

## 10. Context-Aware Resolution
resolveContextRelation(prevEvent, interpretation, candidates) mengembalikan relation: NEW_FACT, UPDATE_FACT, CORRECT_FACT, CONFIRM_FACT, COMPLETE_EVENT, NEW_EVENT, UNRELATED, AMBIGUOUS, plus shouldMerge & clarificationNeeded. Penggabungan event hanya jika identitas terbukti (domain + site/equipment); bila ambigu, minta klarifikasi atau simpan terpisah.

## 11. Backward Compatibility
Tidak mengubah parser laporan existing. `extractFactsFromText` tetap sumber fakta. Modul baru hanya menambah lapisan interpretasi pesan. Semua test existing tetap PASS.