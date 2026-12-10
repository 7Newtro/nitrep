# IMPLEMENTATION_LOG.md — Detail Implementasi

> Level code yang bermakna: function/component/route/schema/state/condition.
> Source code tetap sumber kebenaran — file ini untuk menelusuri perubahan.
> Format: Problem → Root Cause → Solution → Files/Functions → Data flow →
> Side effects → Testing.

---

## LOG-001 · 2026-10-04 · Tipe observasi non-numerik (SEM-100)

- **Problem:** Engine hanya menerima fakta numerik; "kebakaran cls kauditan",
  "bmh kotor site kauditan" lolos gate tapi tidak menjadi observation/exception.
- **Root cause:** `FactKind` tidak punya tipe makna; validity gate menskor
  minimal numeric cue (1.5) sehingga input kualitatif pendek ditolak.
- **Solution:**
  - `FactKind` += INCIDENT, CONDITION, FINDING, HAZARD, ACTION, STATUS,
    EQUIPMENT_REFERENCE (`naturalLanguageExtractor.ts` ~line 26).
  - Vocabulary + fungsi: `extractIncidentFact`, `extractConditionFact`
    (`CONDITION_VOCAB`: kotor/berdebu/panas/lembab/kelembapan tinggi/...),
    `extractHazardFact` (`HAZARD_CUE` "bahaya|risiko"), STATUS multi-unit
    (working/standby/normal/down), EQUIPMENT_REFERENCE terbatas PAC/AC.
  - `inputValidityGate.ts`: tambah skor cue kualitatif (incident/hazard/finding/
    monitoring/...) → threshold turun untuk input pendek bermakna.
  - `ObservationType` + field `observationType/site/room/reason` di
    `SemanticObservation` (`types.ts`).
- **Data flow:** raw → segment → **layered extract** (cue → context binding
  site/room/equipment → label) → `ExtractedFact` → `buildSemanticObservations`
  → dashboard.
- **Side effects:** guard diperlukan agar kata deklaratif ("cls kauditan")
  tidak lagi dianggap site-only; conflict gate hanya untuk metrik numerik.
- **Testing:** `tests/semantic2.test.ts` 35 PASS; 9 suite hijau.

## LOG-002 · 2026-10-04 · Layered extraction & context binding (SEM-101)

- **Problem:** Penentuan arti dari satu keyword terdekat; segmen pendek salah
  terikat ke entity tetangga.
- **Solution:** Ekstraksi berurutan per segmen: INCIDENT → CONDITION/FINDING →
  HAZARD → STATUS → EQUIPMENT_REF → ACTION → fakta numerik, masing-masing dengan
  pengecekan konteks heading/site/room sebelum & sesudah (`isSiteDeclarationOnly`
  dijaga agar kalimat bermakna tetap jadi data, room heading = context).
- **Key functions:** binding di loop pipeline `extractFactsFromText`,
  consumed-lines `extractSiteConditionFromLines` (Set lowercase via `addConsumed`).
- **Testing:** 4 input wajib menghasilkan binding benar (lihat TEST_LOG §S-001..4).

## LOG-003 · 2026-10-04 · Threshold reaktif (EXP-100)

- **Problem:** Edit nilai manual tidak mengubah status/icon/gauge; override
  user rusak oleh recalculation.
- **Solution:** `thresholdReactive.ts`:
  - `recomputeThresholdStatuses(state, manualStatusPaths)` — deep-clone, iterasi
    siteCondition (temperature/humidity), optical (worst RX/TX), PFE (seaUs
    total/converters, bifrost V/I), setStatus lewat guard `isManual(path)`
    (CUSTOM) → `changedPaths` untuk notifikasi.
  - `collectManualStatusPaths(editedPaths)` — key berakhiran `.status`.
  - App: panggil recompute setelah edit nilai/threshold (AUTO), Reset
    Presentation menghapus override (RESET TO AUTO).
- **Data flow:** edit → `manualEdits` → recompute → status baru → render.
- **Testing:** demo runtime (RX 2.6 NORMAL → -41 ALERT → CUSTOM bertahan →
  RESET ALERT); 9 suite hijau.

## LOG-004 · 2026-10-04 · Export pipeline bersih (EXP-101..103)

- **Problem:** Export menangkap marker edit, debugger, glow; "Long" download
  otomatis; WhatsApp selalu full dashboard.
- **Solution:**
  - `exportEngine.ts`: fungsi A4 PDF → jsPDF (`jspdf` dependency) → `save()` langsung.
  - App: `handlePrint` → `document.body.classList.add('exporting')` →
    `window.print()` → cleanup; CSS `.exporting .editable-marker { display:none }`.
  - `WhatsAppExportModal.tsx`: state `selectedParts` (default semua terpilih),
    `partOrder` (reorder ↑↓ `movePart`), `handleExportComposition` →
    `compositionRef` (container off-screen, width 960) → `toPng(pixelRatio 2)`.
    Font scale: `<style>` `.wa-capture { --wafs: fontScale/100 }` + override
    class text-[9..11px]/text-xs..lg via `calc(px * var(--wafs))`.
  - Capture container dipisah dari DOM dashboard → marker/glow/debug tidak ikut.
- **Testing:** presence check via demo 8 poin (PASS); visual QA = QA-001.

## LOG-005 · 2026-10-04 · Layout 2 kolom + debugger (UI-100)

- **Solution:** `App.tsx` grid desktop: LEFT (textarea raw + `RawReportDebugger`
  collapsible) / RIGHT (DashboardSettingsPanel + tools + VisualDashboard).
  Debugger trace: `span → site/room → entity → type → target dashboard →
  confidence → reason` — diambil dari `SemanticObservation` fields
  (`observationType`, `site`, `room`, `reason`, `destination`, `confidence`);
  tanpa chain-of-thought mentah. Mobile: stack (media query CSS).
- **Side effects:** `isEditMode` konstanta true (toggle View/Edit dihapus).

## LOG-006 · 2026-10-04 · SemanticProvider (AI-100)

- **Problem:** Frontend memanggil `/api/gemini/extract` langsung; tidak ada
  kontrak tunggal; status AI dikhawatirkan bocor.
- **Solution:**
  - `semanticProvider.ts`: interface `SemanticProvider`, `LocalSemanticProvider`
    (wrap `extractFactsFromText` + map `KIND_TO_TYPE/KIND_TO_METRIC`),
    `GeminiSemanticProvider` (POST `/api/semantic/interpret`; `isAvailable()`
    via `/api/health` — internal saja), `interpretWithFallback()` (lokal dulu;
    AI hanya bila `unresolved`/confidence < 0.5; hasil AI = draft).
  - `server.ts`: route interpret — scope guard → prompt structured JSON
    (skema type enum + null untuk nilai tak disebut) → parse objek JSON pertama
    → sanity filter type → `503` bila `!aiClient`.
- **Security:** key tidak pernah ke frontend; output JSON murni.
- **Testing:** curl → 503 graceful; tsc; 9 suite hijau.

## LOG-007 · 2026-10-04 · Fix regresi tiga-arah (IMP2-007)

- **Problem A:** "Conv 3 fault" tersedot `extractIncidentFact` → Conv status
  hilang. **Fix:** guard keyword CONVERTER di jalur INCIDENT.
- **Problem B:** destinasi FUEL berubah menyalahi kontrak v2 (golden fail).
  **Fix:** kembalikan mapping destination FUEL di masterParser.
- **Problem C:** `bmh kotor site kauditan` → equipment `BMH KOTOR`.
  **Fix:** regex designator BMH dibatasi `(?:\s+\d+|\s+[a-d])?` (dua lokasi:
  `extractConditionFact`, `extractHazardFact`).
- **Testing:** 9 suite hijau penuh setelah ketiga fix.

## LOG-008 · 2026-10-03 · Improvement 1 — highlight (arsip)

- **textRecovery:** root cause baris lintas-newline = pola `\s*` → `[ \t]`;
  asterisk mid-line `[ \t]+\*[ \t]+`. File: `src/parser/recovery/textRecovery.ts`.
- **masterParser:** `extractIggChannels` scope activeFp+activeLineNo (reset ganti
  section); `extractPfeSeaUs` multi-pair per baris + continuation `pendingConvIdx`;
  `extractOnDuty` contains-based; `deriveSemanticNextFocus` (exported) dengan
  cue + guard actionable + filter kalimat positif.
- **thresholdEngine:** GLOBAL_DEFAULTS band -40..+24.
- **golden-alpro.test.ts:** 65 asersi mengunci corpus ALPRO (nilai SEA-US/IGG/
  DWDM/PFE/Conv/BIFROST, 10 suhu, BBM, BMH, OnDuty, Next Fokus, exception subsea).
