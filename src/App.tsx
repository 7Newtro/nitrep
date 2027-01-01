/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Main Application Component (Final Refined Architecture)
 * 
 * Mengimplementasikan:
 * 1. Single Raw Report Input (Rule G)
 * 2. Input Validity Gate (Rules B, C, D, E): Menolak "A", "test", "hello"
 * 3. Empty State pada awal tanpa dummy data (Rules B, BO)
 * 4. Adaptive Section Visibility (Rules J, K, L, M)
 * 5. Direct Inline Editing & "Rebuild from Report" (Rules T, U, V)
 * 6. Presets: REFERENCE_EXECUTIVE vs REFERENCE_ENGINEERING (Rule O)
 * 7. Background, Font Family, Font Scale, dan Zoom controls (Rules W, X, Y, Z)
 * 8. Segregated Export Pipelines: WhatsApp HD vs Full PNG vs Standalone HTML vs Print (Rules AV, AW, AX, AY, BA, BB).
 */

import React, { useEffect, useRef, useState } from 'react';
import { 
  CanonicalReportState, 
  DashboardTheme, 
  DashboardBackground, 
  DashboardFont,
  DashboardFontSizeConfig,
  DEFAULT_FONT_SIZES,
  CustomBackground,
  getCurrentReportDate,
  DASHBOARD_THEME_OPTIONS,
  FONT_SCALE_PRESETS,
  createEmptyReportState 
} from './schema/types';
import { parseRawOperationalReport } from './parser/masterParser';
import { tryParseJsonReport } from './parser/validation/reportStateValidator';
import { evaluateInputValidity } from './parser/validity/inputValidityGate';
import { ExtractionContext } from './parser/semantic/naturalLanguageExtractor';
import { runAiFallbackExtraction } from './services/aiExtraction';
import { decideAiAssist } from './services/aiGap';
import { runSemanticPipeline, PIPELINE_STAGE_LABELS, PIPELINE_READY_STAGE } from './services/semanticPipeline';
import { describeKnowledgeGraph } from './parser/semantic/knowledgeGraph';
import { recomputeThresholdStatuses, collectManualStatusPaths } from './parser/rules/thresholdReactive';
import { validateDestinationPath, validateValueForPath, applyDashboardMapping, applyDynamicSections } from './utils/dashboardMapping';
import { DashboardMappingReviewModal } from './components/DashboardMappingReviewModal';
import { loadUserPreferences, saveUserPreferences } from './utils/userPreferences';
import { syncRawReportText } from './utils/rawReportSync';
import { DashboardSettingsPanel } from './components/DashboardSettingsPanel';
import { MASTER_SAMPLE_REPORT_TEXT } from './fixtures/sampleReports';
import { VisualDashboard } from './dashboard/VisualDashboard';
import { exportFullStandaloneHtml } from './export/htmlExport';
import { triggerPrintDashboard, exportDashboardA4Pdf } from './export/exportEngine';

const WhatsAppExportModalLazy = React.lazy(() => import('./components/WhatsAppExportModal').then(m => ({ default: m.WhatsAppExportModal })));
const AiAssistantDrawerLazy = React.lazy(() => import('./components/AiAssistantDrawer').then(m => ({ default: m.AiAssistantDrawer })));


import { GlowCursor } from './components/GlowCursor';
import { toPng } from 'html-to-image';

import { 
  Play, 
  Trash2, 
  FileText, 
  Sparkles, 
  Download, 
  Printer, 
  RotateCcw, 
  Palette, 
  Type, 
  ZoomIn, 
  Layout, 
  Smartphone, 
  FileCode,
  Sliders,
  Loader2,
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

export function App() {
  // Muat preferensi pengguna (tema, huruf, bentuk, warna, pengaturan) dari localStorage.
  const initialPrefs = loadUserPreferences();
  // 1. STATE INITIALIZATION (Empty State by default, Rule B, E, BO)
  const initialReportState = (() => {
    const r = initialPrefs.reportState;
    const hasReport = !!(r && r.isParsed && (initialPrefs.rawInputText || '').trim());
    if (!r || !hasReport) return createEmptyReportState();
    if (!r.metadata) r.metadata = {} as any;
    if (!r.metadata.reportDayDate || r.metadata.reportDayDate === '—' || r.metadata.reportDayDate === '— (Belum Ada Laporan)') {
      r.metadata.reportDayDate = getCurrentReportDate();
    }
    return r;
  })();
  const [reportState, setReportState] = useState<CanonicalReportState>(initialReportState);
  const [rawInputText, setRawInputText] = useState<string>(initialPrefs.rawInputText ?? '');
  const [rawExpanded, setRawExpanded] = useState<boolean>(false);
  const [isMapping, setIsMapping] = useState(false);
  const [mappingResult, setMappingResult] = useState<any>(null);
  const [isMappingModalOpen, setIsMappingModalOpen] = useState(false);
  // RAW REPORT INPUT mengikuti tinggi teks (paste laporan panjang tidak
  // scroll di dalam kotak) — dihitung ulang setiap input berubah.
  const rawInputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = rawInputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    if (rawExpanded) {
      el.style.height = `${Math.max(el.scrollHeight, 240)}px`;
      el.style.overflowY = 'hidden';
      return;
    }
    const maxH = Math.min(window.innerHeight * 0.8, 900);
    const next = Math.min(el.scrollHeight, maxH);
    el.style.height = `${Math.max(next, 240)}px`;
    el.style.overflowY = el.scrollHeight > maxH ? 'auto' : 'hidden';
  }, [rawInputText, rawExpanded]);
  
  // Customization & Controls States
  // V27 (Req #12): dashboard hasil generate LANGSUNG editable tanpa pindah mode —
  // isEditMode selalu true (state hanya dipegang untuk kompatibilitas prop).
  const [isEditMode] = useState<boolean>(true);
  // V27 (Req #12): manual presentation edits terpisah dari semantic facts —
  // persist lintas regenerate (hanya Rebuild/Clear yang menghapusnya).
  const [manualEdits, setManualEdits] = useState<Record<string, unknown>>(initialPrefs.manualEdits || {});
  const [editedPaths, setEditedPaths] = useState<Record<string, boolean>>(initialPrefs.editedPaths || {});
  const [hasManualEdits, setHasManualEdits] = useState<boolean>(initialPrefs.hasManualEdits || false);
  const [theme, setTheme] = useState<DashboardTheme>(initialPrefs.theme || 'PROFESSIONAL');
  const [background, setBackground] = useState<DashboardBackground>(initialPrefs.background || 'PLAIN');
  const [fontFamily, setFontFamily] = useState<DashboardFont>(initialPrefs.fontFamily || 'Inter');
  const [fontScale, setFontScale] = useState<number>(initialPrefs.fontScale || 100); // 80% to 130%
  const [fontSizes, setFontSizes] = useState<DashboardFontSizeConfig>(initialPrefs.fontSizes || { ...DEFAULT_FONT_SIZES });
  const [customBackground, setCustomBackground] = useState<CustomBackground | null>(initialPrefs.customBackground || null);
  // Session context: CURRENT SITE / CURRENT ROOM (Requirement #18) — di-reset saat Clear
  const [sessionContext, setSessionContext] = useState<ExtractionContext>({});
  // REPORT SESSION MODEL (Requirement #14, #15):
  // default = session BARU setiap generate. Merge (patch update) hanya jika
  // operator SENGAJA menyalakan toggle "Gabung dengan laporan sebelumnya".
  const [zoomLevel, setZoomLevel] = useState<number>(initialPrefs.zoomLevel || 100);
  const [printMode, setPrintMode] = useState<'A4' | 'LONG'>(initialPrefs.printMode || 'A4');

  // Simpan preferensi pengguna setiap kali berubah.
  useEffect(() => {
    saveUserPreferences({
      theme,
      background,
      fontFamily,
      fontScale,
      fontSizes,
      customBackground,
      zoomLevel,
      printMode,
      manualEdits,
      editedPaths,
      hasManualEdits,
      rawInputText,
      reportState
    });
  }, [theme, background, fontFamily, fontScale, fontSizes, customBackground, zoomLevel, printMode, manualEdits, editedPaths, hasManualEdits, rawInputText, reportState]);

  // IMPROVEMENT 2 (Req #8): dirty state internal — BUKAN label "EDITED" di
  // dashboard. Edit langsung tersimpan ke presentation state sesi ini.
  const [saveState, setSaveState] = useState<'SAVED' | 'UNSAVED' | 'SAVING'>('SAVED');
  // IMPROVEMENT 2 (Req #16): debugger collapsible di bawah raw report.
  // Default HIDE (semantic trace tidak memenuhi layar saat halaman dibuka).

  // V2 Req #33/#58: pipeline semantic bertahap [1]..[9].
  // V27 (Req #11/#16): status engine AI TIDAK ditampilkan ke user — hanya state internal.
  const [pipelineStage, setPipelineStage] = useState<number>(0);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  // V2 Req #11: knowledge graph eksplisit (cached) — ringkasan utk debug view
  const kgSummary = describeKnowledgeGraph();

  // Modals & Drawers
  const [isAiDrawerOpen, setIsAiDrawerOpen] = useState<boolean>(false);
  const [isAiEnhancing, setIsAiEnhancing] = useState<boolean>(false);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState<boolean>(false);
  const [notification, setNotification] = useState<string | null>(null);

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3800);
  };

  // 2. GENERATE DASHBOARD — V2 Req #58: pipeline semantic bertahap [1]..[9].
  // Parsing berjalan di Web Worker (Req #34/#35) dengan progres dari batas
  // fase NYATA parser; worker gagal -> fallback main-thread (Req #39).
  // PATCH UPDATE (Requirement #19): merge hanya jika operator memilihnya.
  // V27 (Req #12): manual presentation edits (editedPaths/manualEdits) TIDAK
  // dihapus oleh regenerate — di-apply kembali ke state hasil parsing.
  const applyManualEdits = (state: CanonicalReportState): CanonicalReportState => {
    const entries = Object.entries(manualEdits);
    if (entries.length === 0) return state;
    const next = JSON.parse(JSON.stringify(state)) as CanonicalReportState;
    for (const [path, value] of entries) {
      const keys = path.split('.');
      let cur: Record<string, unknown> = next as unknown as Record<string, unknown>;
      let ok = true;
      for (let i = 0; i < keys.length - 1; i++) {
        const nxt = cur[keys[i]] as Record<string, unknown> | undefined;
        if (nxt === undefined || nxt === null) { ok = false; break; }
        cur = nxt;
      }
      if (ok) cur[keys[keys.length - 1]] = value;
    }
    return next;
  };

  // DYNAMIC FEW-SHOT: simpan pasangan input-output baru ke knowledge bank
  // setelah dashboard berhasil dirender (fire-and-forget, tidak blokir UI).
  const persistKnowledgeExample = (input: string, state: CanonicalReportState) => {
    if (!input || input.trim().length < 3) return;
    fetch('/api/knowledge/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputText: input, dashboard: state })
    }).catch(() => { /* penyimpanan opsional, jangan ganggu UI */ });
  };

  const handleGenerateDashboard = async () => {
    // Tampilkan awal laporan lagi setelah operator menekan Generate, agar isi
    // RAW REPORT INPUT tidak terlihat hanya bagian bawah karena posisi scroll.
    if (rawInputRef.current) rawInputRef.current.scrollTop = 0;
    // Lapisan parser/validasi JSON: jika input adalah JSON valid, parse langsung
    // dengan fallback empty-state bila data kosong/invalid.
    const jsonState = tryParseJsonReport(rawInputText);
    if (jsonState) {
      setReportState(applyManualEdits(jsonState));
      setSessionContext({});
      setPipelineStage(PIPELINE_READY_STAGE);
      showNotification('Dashboard berhasil digenerate dari input JSON!');
      persistKnowledgeExample(rawInputText, jsonState);
      const jsonAiDecision = decideAiAssist(jsonState, rawInputText);
      if (jsonAiDecision.action === 'analyze') void runGeminiMapping(jsonAiDecision.analyzeText);
      setTimeout(() => setPipelineStage(prev => (prev === PIPELINE_READY_STAGE ? 0 : prev)), 1400);
      return;
    }

    // Jalankan validasi input terlebih dahulu
    const validity = evaluateInputValidity(rawInputText);
    
    if (!validity.isValid) {
      // Tolak pembuatan dashboard: NO STRUCTURED DATA (Requirement #20, #30)
      // STATE ISOLATION (#31): state lama TIDAK dipertahankan.
      setReportState(createEmptyReportState());
      setSessionContext({});
      setHasManualEdits(false);
      setEditedPaths({});
      showNotification(`Gagal: ${validity.reason} — NO STRUCTURED DATA.`);
      return;
    }

    if (rawInputText.length > MAX_INPUT_LENGTH) {
      setReportState(createEmptyReportState());
      showNotification('Input terlalu panjang (maks 100.000 karakter).');
      return;
    }

    setIsGenerating(true);
    setPipelineStage(1);
    try {
      const mergeBase = undefined;
      const parsed = await runSemanticPipeline(rawInputText, mergeBase, sessionContext, (s) => setPipelineStage(s));
      // V27 (Req #12): manual edits di-apply kembali ke state hasil parsing
      setReportState(applyManualEdits(parsed));
      setSessionContext(parsed.requiresContext?.length ? sessionContext : {});
      persistKnowledgeExample(rawInputText, parsed);
      const aiDecision = decideAiAssist(parsed, rawInputText);
      if (aiDecision.action === 'analyze') void runGeminiMapping(aiDecision.analyzeText);
      setPipelineStage(PIPELINE_READY_STAGE); // [9] Ready.
      showNotification(
        mergeBase
          ? 'Laporan di-merge (patch update): hanya entity yang dilaporkan yang berubah.'
          : `Dashboard berhasil digenerate! (${parsed.visibility?.reportScopeLabel || 'Laporan Siap'})`
      );

      // V27 (Req #16): AI fallback internal tetap berjalan utk input ambigu,
      // tapi status/model TIDAK pernah ditampilkan ke user.
      // AI FALLBACK (Requirement #5, #6, #15): hanya bila ada input ambigu.
      // AI menghasilkan JSON terstruktur -> divalidasi parser -> patch state.
      if (aiDecision.action === 'extract') {
        setIsAiEnhancing(true);
        runAiFallbackExtraction(rawInputText, parsed, sessionContext)
          .then(result => {
            if (result.ok) {
              setReportState(prev => ({ ...prev })); // trigger re-render setelah merge in-place
            }
          })
        .finally(() => setIsAiEnhancing(false));
      }
    } catch {
      // Req #39: pipeline tidak boleh mematikan aplikasi.
      setReportState(createEmptyReportState());
      showNotification('Gagal memproses laporan (NO STRUCTURED DATA). Silakan ulangi.');
    } finally {
      setIsGenerating(false);
      // Tahan label [9] Ready. sesaat, lalu sembunyikan bar progres —
      // tidak mengubah stage jika run baru sudah dimulai.
      setTimeout(() => {
        setPipelineStage(prev => (prev === PIPELINE_READY_STAGE ? 0 : prev));
      }, 1400);
    }
  };


  // Gemini assist terintegrasi ke Generate Dashboard: setelah parsing selesai,
  // Gemini mencoba membantu menempatkan field yang sulit/berubah. Best-effort,
  // gagal/kuota habis tidak mengganggu dashboard hasil parsing.
  const runGeminiMapping = async (sourceText?: string) => {
    const text = (sourceText ?? rawInputText).trim();
    if (!text) return;
    setIsMapping(true);
    try {
      const res = await fetch('/api/gemini/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Kirim hanya teks yang perlu dipetakan; state penuh tidak dikirim ke
        // endpoint ini (server tidak memakainya) agar request ringan.
        body: JSON.stringify({ task: 'dashboard_mapping', question: text })
      });
      const data = await res.json();
      if (res.ok && data && !data.error) {
        setMappingResult(data);
        setIsMappingModalOpen(true);
      }
    } catch {
      // Best-effort: jangan ganggu dashboard hasil parsing.
    } finally {
      setIsMapping(false);
    }
  };

  const handleApplyDashboardMapping = (fields: any[], dynamicSections?: any[]) => {
    const { applied, rejected, state } = applyDashboardMapping(reportState, fields);
    const secRes = applyDynamicSections(state, dynamicSections || []);
    setReportState(secRes.state);
    setEditedPaths(prev => {
      const next = { ...prev };
      for (const f of fields || []) {
        if (f?.destinationPath) next[String(f.destinationPath)] = true;
      }
      return next;
    });
    setHasManualEdits(prev => prev || applied > 0);
    setIsMappingModalOpen(false);
    showNotification(`Mapping diterapkan: ${applied} field, ${rejected} ditolak, ${secRes.applied} dynamic section.`);
  };

  const handleRejectMapping = () => {
    setIsMappingModalOpen(false);
    setMappingResult(null);
    showNotification('Mapping ditolak.');
  };

  // 2b. Konstanta pipeline (dipakai handler async di atas)
  const MAX_INPUT_LENGTH = 100000; // oversized-input guard (security audit #35)

  // 3. LOAD SAMPLE REPORT SECARA EKSPLISIT (Rule 12, 13)
  const handleLoadSampleReport = () => {
    setRawInputText(MASTER_SAMPLE_REPORT_TEXT);
    const parsed = parseRawOperationalReport(MASTER_SAMPLE_REPORT_TEXT);
    // V27 (Req #12): manual edits dipertahankan lintas muat laporan
    setReportState(applyManualEdits(parsed));
    setPipelineStage(0);
    showNotification('Sample report operasional Telin NIT berhasil dimuat.');
  };

  // 4. CLEAR DASHBOARD (Rule B, BP) — reset penuh termasuk session context.
  // V27 (Req #12): ini satu-satunya jalur selain Rebuild yang menghapus manual edits.
  const handleClear = () => {
    setRawInputText('');
    setReportState(createEmptyReportState());
    setSessionContext({});
    setHasManualEdits(false);
    setEditedPaths({});
    setManualEdits({});
    // Persist state Clear agar saat masuk kembali tidak memulihkan laporan lama.
    saveUserPreferences({
      theme,
      background,
      fontFamily,
      fontScale,
      fontSizes,
      customBackground,
      zoomLevel,
      printMode,
      manualEdits: {},
      editedPaths: {},
      hasManualEdits: false,
      rawInputText: '',
      reportState: createEmptyReportState()
    });
    showNotification('Input dibersihkan. Dashboard kembali ke Empty State.');
  };

  // 5. REBUILD FROM REPORT (Rule 23, V)
  const handleRebuildFromReport = () => {
    if (!rawInputText.trim()) {
      showNotification('Tidak ada laporan mentah untuk me-rebuild.');
      return;
    }
    if (!window.confirm('Batalkan seluruh koreksi manual dan kembalikan ke hasil parsing asli?')) {
      return;
    }
    const parsed = parseRawOperationalReport(rawInputText);
    setReportState(parsed);
    setHasManualEdits(false);
    setEditedPaths({});
    setManualEdits({}); // V27 (Req #12): user eksplisit minta reset
    showNotification('Perubahan manual dibuang. Dashboard kembali ke hasil parsing asli.');
  };


  // 6. INLINE FIELD EDIT HANDLER (Rule T, U, V)
  // IMPROVEMENT 2 (Req #9): setelah nilai diubah, STATUS turunannya dihitung
  // ulang otomatis (threshold-reactive). Path status yang pernah diubah manual
  // (CUSTOM) tidak ditimpa — konsep AUTO/CUSTOM/RESET TO AUTO.
  const handleUpdateField = (path: string, value: any): boolean => {
    const validPath = validateDestinationPath(path);
    if (!validPath) {
      showNotification('Field tidak dikenal atau path tidak valid — tidak diterapkan.');
      return false;
    }
    const { ok: typeOk, value: coerced } = validateValueForPath(validPath, value);
    if (!typeOk) {
      showNotification('Tipe data tidak valid untuk field ini — tidak diterapkan.');
      return false;
    }
    value = coerced;

    // Nilai lama (sebelum edit) untuk sinkronisasi teks RAW REPORT INPUT.
    let oldValue: any;
    try {
      const keys = validPath.split('.');
      let cur: any = reportState;
      for (const k of keys) {
        if (cur === null || cur === undefined) { cur = undefined; break; }
        cur = cur[k];
      }
      oldValue = cur;
    } catch {
      oldValue = undefined;
    }

    setReportState(prev => {
      const next = JSON.parse(JSON.stringify(prev)); // Deep clone
      const keys = validPath.split('.');
      let cur = next;
      for (let i = 0; i < keys.length - 1; i++) {
        if (!cur[keys[i]]) cur[keys[i]] = {};
        cur = cur[keys[i]];
      }
      cur[keys[keys.length - 1]] = value;

      // Sinkronkan teks mentah (rawReportText) dengan nilai yang baru diedit.
      if (next.rawReportText) {
        next.rawReportText = syncRawReportText(next.rawReportText, validPath, oldValue, value);
      }

      // Threshold-reactive: status AUTO mengikuti nilai baru (22 -> 30)
      const manualPaths = collectManualStatusPaths({ ...editedPaths, [validPath]: true });
      const { next: recomputed } = recomputeThresholdStatuses(next, manualPaths);
      // pertahankan rawReportText yang sudah disinkronkan
      if (next.rawReportText) recomputed.rawReportText = next.rawReportText;
      return recomputed;
    });

    // Sinkronkan textarea RAW REPORT INPUT agar ikut berubah.
    setRawInputText(prev => syncRawReportText(prev, validPath, oldValue, value));
    setEditedPaths(prev => ({ ...prev, [validPath]: true }));
    setManualEdits(prev => ({ ...prev, [validPath]: value })); // V27 (Req #12): persist lintas regenerate
    setHasManualEdits(true);

    // IMPROVEMENT 2 (Req #8): dirty state Unsaved -> Saving -> Saved
    setSaveState('UNSAVED');
    window.setTimeout(() => setSaveState(s => (s === 'UNSAVED' ? 'SAVING' : s)), 350);
    window.setTimeout(() => setSaveState(s => (s === 'SAVING' ? 'SAVED' : s)), 900);
    return true;
  };

  // 6b. THRESHOLD CHANGE HANDLER (Req #9): threshold diubah -> seluruh status
  // AUTO dihitung ulang; override manual (CUSTOM) tetap utuh.
  const handleThresholdsChanged = () => {
    setReportState(prev => {
      // Perubahan threshold adalah tindakan konfigurasi eksplisit: seluruh
      // indikator (AUTO) wajib mengikuti threshold baru, termasuk yang sebelumnya
      // di-override manual (CUSTOM) — jika tidak, indikator tidak berubah.
      const { next, changedPaths } = recomputeThresholdStatuses(prev, new Set());
      if (changedPaths.length >= 0) {
        showNotification(`Threshold reaktif: ${changedPaths.length} status dihitung ulang (AUTO).`);
      }
      return next;
    });
  };

  // 6c. RESET PRESENTATION (Req #8/#9): buang semua presentation override,
  // kembali ke semantic state hasil parsing — status kembali AUTO.
  const handleResetPresentation = () => {
    if (!rawInputText.trim()) {
      showNotification('Tidak ada laporan untuk di-reset.');
      return;
    }
    const parsed = parseRawOperationalReport(rawInputText);
    setReportState(parsed);
    setHasManualEdits(false);
    setEditedPaths({});
    setManualEdits({});
    setSaveState('SAVED');
    showNotification('Presentation di-reset. Dashboard kembali ke semantic state (AUTO).');
  };

  // 7. EXPORT FULL PNG (Rule 16 & AV)
  // IMPROVEMENT 2 (Req #10): affordance edit (garis putus-putus/handles) TIDAK
  // ikut export — body.exporting menyembunyikan .edit-affordance saat capture.
  const handleExportFullPng = async () => {
    const el = document.getElementById('telin-visual-dashboard');
    if (!el) return;
    try {
      showNotification('Menyiapkan ekspor Full PNG resolusi tinggi...');
      document.body.classList.add('exporting');
      el.classList.add('exporting');
      const dataUrl = await toPng(el, { quality: 0.95, pixelRatio: 2, backgroundColor: '#ffffff' });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `Telin_NIT_Full_Dashboard_${Date.now()}.png`;
      a.click();
      showNotification('Full PNG berhasil diunduh!');
    } catch (err) {
      console.error(err);
      showNotification('Gagal mengekspor Full PNG.');
    } finally {
      document.body.classList.remove('exporting');
      el.classList.remove('exporting');
    }
  };

  // 8. EXPORT STANDALONE HTML DENGAN VALIDASI (Rule 18, 19, 59, BA, BB)
  const handleExportHtml = () => {
    const res = exportFullStandaloneHtml(reportState, theme, fontFamily, background, zoomLevel);
    if (res.success) {
      showNotification('Standalone HTML mandiri (100% offline) berhasil diunduh!');
    } else {
      showNotification(res.error || 'Gagal mengekspor HTML.');
    }
  };

  // 9. EXPORT A4 PDF & CETAK (IMPROVEMENT 2 — Req #12)
  // - A4 PDF : klik -> generate -> LANGSUNG download .pdf (tanpa print dialog).
  // - Cetak  : buka print preparation / browser print dialog (print CSS),
  //            TIDAK mengunduh otomatis. (Nama lama: "Long".)
  const handlePrint = async (mode: 'A4' | 'LONG' = printMode) => {
    if (mode === 'A4') {
      const el = document.getElementById('telin-visual-dashboard');
      try {
        showNotification('Menyiapkan A4 PDF...');
        document.body.classList.add('exporting');
        if (el) el.classList.add('exporting');
        await exportDashboardA4Pdf();
        showNotification('A4 PDF berhasil diunduh!');
      } catch (err) {
        console.error(err);
        showNotification('Gagal membuat A4 PDF.');
      } finally {
        document.body.classList.remove('exporting');
        if (el) el.classList.remove('exporting');
      }
      return;
    }
    // Cetak (print dialog) — affordance edit disembunyikan via CSS print
    document.body.classList.add('exporting');
    triggerPrintDashboard('LONG');
    window.setTimeout(() => document.body.classList.remove('exporting'), 1500);
  };

  // Background styling classes
  const bgClass = background === 'GRID' 
    ? 'bg-pattern-grid'
    : background === 'SUBTLE'
    ? 'bg-pattern-subtle'
    : background === 'CLEAN_TECH'
    ? 'bg-pattern-clean-tech'
    : background === 'DARK_TECH'
    ? 'bg-pattern-dark-tech'
    : background === 'DOTS'
    ? 'bg-[radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:24px_24px] bg-slate-100'
    : 'bg-pattern-plain';

  return (
    <div className={`min-h-screen text-slate-900 pb-16 selection:bg-sky-500 selection:text-white ${bgClass} print:bg-white print:p-0`}>
      
      {/* V2 Req #50: mount point banner DEBUG (REQUIRES CONTEXT / CONFLICT).
          Banner dirender DI LUAR node export sehingga tak pernah ikut
          ke PNG/PDF/WhatsApp/HTML (production export bersih). */}
      <div id="debug-banner-root" className="max-w-7xl mx-auto px-4 sm:px-6 print:hidden" />

      {/* Toast Notifikasi */}
      {notification && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#0f4c81] text-white text-xs font-semibold px-4 py-2.5 rounded-lg shadow-xl border border-sky-400 animate-in fade-in slide-in-from-bottom duration-200">
          {notification}
        </div>
      )}

      {/* ============================================================== */}
      {/* TOP HEADER / APP BAR */}
      {/* ============================================================== */}
      <header className="bg-[#0f4c81] text-white px-4 py-3 shadow-md border-b border-sky-800 print:hidden">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-white text-[#0f4c81] font-black text-base flex items-center justify-center shadow-xs">
              T
            </div>
            <div>
              <h1 className="font-extrabold text-sm sm:text-base tracking-tight leading-none">
                TELIN NIT OPERATIONAL REPORT INTELLIGENCE
              </h1>
              <p className="text-[11px] text-sky-200 mt-0.5">
                Cable Landing Station Network Indonesia Timur Manado
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {/* V27 (Req #11/#16): status internal AI/engine TIDAK ditampilkan ke user.
                Tombol AI Analyst tetap ada sebagai fitur analisis opsional. */}
            <button
              onClick={() => setIsAiDrawerOpen(true)}
              className="px-3 py-1.5 bg-sky-600/80 hover:bg-sky-600 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 transition border border-sky-400/40"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Analyst</span>
            </button>
          </div>
        </div>
      </header>

      {/* ============================================================== */}
      {/* MAIN VIEWPORT */}
      {/* ============================================================== */}
      {/* IMPROVEMENT 2 (Req #16): layout desktop dua kolom —
          LEFT: RAW REPORT INPUT (tetap terlihat untuk trace laporan panjang)
                + RAW REPORT DEBUGGER collapsible di bawahnya.
          RIGHT: pengaturan + tools + DASHBOARD.
          Mobile: satu kolom responsive (input -> debugger -> dashboard). */}
      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 pt-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* ==================== KOLOM KIRI: RAW REPORT ==================== */}
        <div className="lg:col-span-4 xl:col-span-3 space-y-4 lg:sticky lg:top-4">
        {/* ============================================================== */}
        {/* 1. SINGLE RAW INPUT (Rule G, 4, 7) */}
        {/* ============================================================== */}
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-5 print:hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
            <div>
              <span className="text-xs font-black uppercase tracking-wider text-[#0f4c81] flex items-center space-x-1.5">
                <FileText className="w-4 h-4 text-sky-600" />
                <span>RAW REPORT INPUT (SATU PINTU INPUT UTAMA)</span>
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Paste laporan operasional mentah (NIT, Optik, PFE, Suhu, BBM, Security, Patroli, format WhatsApp).
              </p>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={handleLoadSampleReport}
                className="px-3 py-1.5 bg-slate-100 hover:bg-sky-50 text-sky-800 text-xs font-bold rounded-lg border border-slate-200 transition"
                title="Muat teks laporan contoh nyata Contoh 1 Dashboard"
              >
                Load Sample Report
              </button>

              <button
                onClick={handleClear}
                className="px-3 py-1.5 bg-slate-100 hover:bg-rose-50 text-rose-700 text-xs font-bold rounded-lg border border-slate-200 transition flex items-center space-x-1"
                title="Bersihkan input dan reset dashboard ke empty state"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          {/* Large Textarea */}
          <textarea
            ref={rawInputRef}
            rows={8}
            value={rawInputText}
            onChange={e => setRawInputText(e.target.value)}
            placeholder="Paste teks laporan harian operasional di sini... (Contoh: DAILY REPORT Perangkat & ALPRO, SEA-US Davao Line 1 TX +13,2 dBm RX +2,6 dBm, PFE SEA-US Current -1200 mA, Suhu NMS Kauditan 19 °C, Solar 10800 L... atau Laporan Security saja...)"
            className="w-full p-3 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50 resize-none overflow-y-auto"
            style={{ maxHeight: rawExpanded ? 'none' : '80vh' }}
          />
          <div className="flex flex-wrap items-center justify-between gap-1 mt-1.5 text-[10px] text-slate-500">
            <span>
              {rawInputText.length} karakter · {rawInputText ? rawInputText.split(/\r?\n/).length : 0} baris
              {!rawExpanded && rawInputText.length > 1500 ? ' · scroll di dalam kotak untuk melihat seluruh isi' : ''}
            </span>
            {rawInputText.trim().length > 0 && (
              <button
                type="button"
                onClick={() => setRawExpanded(v => !v)}
                className="text-[10px] font-bold text-sky-700 hover:text-sky-900 underline underline-offset-2"
              >
                {rawExpanded ? 'Perkecil tampilan' : 'Tampilkan semua'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2 border-t border-slate-100">


            <button
              onClick={handleGenerateDashboard}
              disabled={isGenerating || isMapping}
              className="px-6 py-2.5 bg-[#0f4c81] hover:bg-[#0c3c66] disabled:opacity-60 disabled:cursor-wait text-white font-extrabold text-xs rounded-lg shadow-md flex items-center space-x-2 transition"
            >
              {isGenerating || isMapping ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{isGenerating ? 'MEMPROSES…' : isMapping ? 'MAPPING…' : 'GENERATE DASHBOARD'}</span>
            </button>

          </div>
        </section>

        {/* V2 Req #58: progres pipeline semantic [1]..[9] — tahap NYATA parser,
            dilaporkan dari Web Worker saat parsing berjalan. */}
        {pipelineStage > 0 && (
          <div data-testid="semantic-pipeline" className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 mb-5 shadow-xs flex items-center space-x-3 text-xs print:hidden">
            <span className="font-black text-[#0f4c81]">[{pipelineStage}]</span>
            <span className="font-bold text-slate-700 min-w-[180px]">{PIPELINE_STAGE_LABELS[pipelineStage - 1]}</span>
            <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-sky-500 rounded-full transition-all duration-200"
                style={{ width: `${Math.round((pipelineStage / PIPELINE_READY_STAGE) * 100)}%` }}
              />
            </div>
            <span className="text-[10px] text-slate-400 font-mono">{pipelineStage}/{PIPELINE_READY_STAGE}</span>
          </div>
        )}

        </div>

        {/* ==================== KOLOM KANAN: DASHBOARD ==================== */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-4">
        {/* ============================================================== */}
        {/* 2. DASHBOARD TOOLS & CUSTOMIZATION BAR */}
        {/* ============================================================== */}
        <DashboardSettingsPanel
          fontSizes={fontSizes}
          onFontSizesChange={setFontSizes}
          customBackground={customBackground}
          onCustomBackgroundChange={setCustomBackground}
          onThresholdsChanged={handleThresholdsChanged}
        />

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 mb-5 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs print:hidden">
          
          {/* Left Controls: Save State (Req #8) & Reset Presentation */}
          <div className="flex items-center space-x-2 flex-wrap">
            {/* IMPROVEMENT 2 (Req #8): dirty state internal Unsaved/Saving/Saved —
                TANPA label "EDITED" di dashboard/export. */}
            <div
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                saveState === 'SAVED'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-300'
              }`}
              title="Perubahan presentation otomatis tersimpan ke sesi laporan ini"
            >
              {saveState === 'SAVED' ? (
                <><Check className="w-3.5 h-3.5" /><span>Saved</span></>
              ) : saveState === 'SAVING' ? (
                <><Loader2 className="w-3.5 h-3.5 animate-spin" /><span>Saving…</span></>
              ) : (
                <><AlertCircle className="w-3.5 h-3.5" /><span>Unsaved</span></>
              )}
            </div>

            {hasManualEdits && (
              <button
                onClick={handleResetPresentation}
                className="px-2.5 py-1 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 rounded-lg text-xs font-bold flex items-center space-x-1 transition"
                title="Buang semua presentation override & kembali ke semantic state (AUTO)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Presentation</span>
              </button>
            )}
          </div>

          {/* Center Controls: Presets, Font, Scale, Zoom */}
          <div className="flex items-center space-x-3 flex-wrap">
            {/* Presets & Theme Selector (IMPROVEMENT 2 — Req #18) */}
            <div className="flex items-center space-x-1">
              <Palette className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={theme}
                onChange={e => setTheme(e.target.value as DashboardTheme)}
                className="bg-slate-50 border border-slate-200 rounded-md px-2 py-1 font-semibold text-slate-700"
              >
                {DASHBOARD_THEME_OPTIONS.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>

            {/* Background Selector (Rule X) */}
            <div className="flex items-center space-x-1">
              <Layout className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={background}
                onChange={e => setBackground(e.target.value as DashboardBackground)}
                className="bg-slate-50 border border-slate-200 rounded-md px-2 py-1 font-semibold text-slate-700"
              >
                <option value="PLAIN">Bg: Plain Solid</option>
                <option value="GRID">Bg: Technical Grid</option>
                <option value="SUBTLE">Bg: Subtle Pattern</option>
                <option value="CLEAN_TECH">Bg: Clean Technical</option>
                <option value="DARK_TECH">Bg: Dark Technical</option>
              </select>
            </div>

            {/* Font Family (Rule Y) */}
            <div className="flex items-center space-x-1">
              <Type className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={fontFamily}
                onChange={e => setFontFamily(e.target.value as DashboardFont)}
                className="bg-slate-50 border border-slate-200 rounded-md px-2 py-1 font-semibold text-slate-700"
              >
                <option value="Inter">Font: Inter</option>
                <option value="Segoe UI">Font: Segoe UI</option>
                <option value="Arial">Font: Arial</option>
                <option value="Roboto">Font: Roboto</option>
                <option value="System">Font: System Native</option>
              </select>
            </div>

            {/* Global Font Scale (IMPROVEMENT 2 — Req #15): Small → WhatsApp Large;
                berlaku utk dashboard, cards, angka, label & export. */}
            <div className="flex items-center space-x-1">
              <Sliders className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={fontScale}
                onChange={e => setFontScale(parseInt(e.target.value, 10))}
                className="bg-slate-50 border border-slate-200 rounded-md px-2 py-1 font-semibold text-slate-700 font-mono"
                title="Global Font Scaling — preset WhatsApp Large utk readability gambar WA"
              >
                {FONT_SCALE_PRESETS.map(p => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </div>

            {/* View Zoom Selector (Rule Z) */}
            <div className="flex items-center space-x-1">
              <ZoomIn className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={zoomLevel}
                onChange={e => setZoomLevel(parseInt(e.target.value, 10))}
                className="bg-slate-50 border border-slate-200 rounded-md px-2 py-1 font-semibold text-slate-700 font-mono"
              >
                <option value={70}>Zoom: 70%</option>
                <option value={80}>Zoom: 80%</option>
                <option value={90}>Zoom: 90%</option>
                <option value={100}>Zoom: 100%</option>
                <option value={110}>Zoom: 110%</option>
              </select>
            </div>
          </div>

          {/* Right Controls: Segregated Exports (Rules AV, AW, AX, AY, BA, BB).
              flex-wrap WAJIB: di mobile 375px grup ini (~390px) melebihi viewport
              dan tanpa wrap menyebabkan overflow horizontal seluruh dokumen. */}
          <div className="flex items-center space-x-2 flex-wrap gap-y-2 min-w-0">
            {/* Export WhatsApp Button */}
            <button
              onClick={() => setIsWhatsAppModalOpen(true)}
              className="px-3 py-1.5 bg-[#0f4c81] hover:bg-[#0c3c66] text-white font-bold rounded-lg flex items-center space-x-1.5 transition shadow-xs"
              title="Ekspor gambar tajam khusus smartphone WhatsApp (Smart Segmentation)"
            >
              <Smartphone className="w-3.5 h-3.5 text-sky-300" />
              <span>Export WhatsApp</span>
            </button>

            {/* Export Full PNG Button */}
            <button
              onClick={handleExportFullPng}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-lg flex items-center space-x-1.5 transition"
              title="Unduh Full PNG satu dokumen continuous utuh untuk arsip / presentasi"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Full PNG</span>
            </button>

            {/* Export Standalone HTML Button */}
            <button
              onClick={handleExportHtml}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-lg flex items-center space-x-1.5 transition"
              title="Unduh Standalone HTML mandiri (100% offline & self-contained)"
            >
              <FileCode className="w-3.5 h-3.5" />
              <span>HTML</span>
            </button>

            {/* IMPROVEMENT 2 (Req #12): A4 PDF = langsung download; Cetak = print dialog */}
            <div className="flex items-center bg-slate-800 rounded-lg p-0.5 text-white min-w-0">
              <button
                onClick={() => handlePrint('A4')}
                className="px-2.5 py-1 text-xs font-bold hover:bg-slate-700 rounded-md flex items-center space-x-1 transition"
                title="Generate & download A4 PDF langsung (tanpa print dialog)"
              >
                <Download className="w-3.5 h-3.5" />
                <span>A4 PDF</span>
              </button>
              <span className="text-slate-600 px-0.5">|</span>
              <button
                onClick={() => handlePrint('LONG')}
                className="px-2 py-1 text-xs font-bold hover:bg-slate-700 rounded-md transition text-slate-300 hover:text-white"
                title="Buka dialog cetak browser (A4/Landscape sesuai layout) — tanpa download otomatis"
              >
                Cetak
              </button>
            </div>
          </div>

        </div>

        {/* ============================================================== */}
        {/* 3. VISUAL DASHBOARD CONTAINER (Zoomable view) */}
        {/* ============================================================== */}
        <div 
          className="transition-transform duration-150 origin-top overflow-visible"
          style={{ transform: zoomLevel !== 100 ? `scale(${zoomLevel / 100})` : undefined }}
        >
          <VisualDashboard
            state={reportState}
            isEditMode={isEditMode}
            theme={theme}
            background={background}
            fontFamily={fontFamily}
            fontScale={fontScale}
            fontSizes={fontSizes}
            customBackground={customBackground}
            editedPaths={editedPaths}
            onUpdateField={handleUpdateField}
          />
        </div>

        </div>{/* /kolom kanan */}
        </div>{/* /grid dua kolom */}
      </main>

      {/* IMPROVEMENT 2 (Req #20): GlowCursor — efek UI saja; di luar node
          dashboard sehingga tidak pernah ikut PNG/PDF/WhatsApp/print. */}
      <GlowCursor />


      {/* WhatsApp Modal */}
      <React.Suspense fallback={null}>
        <WhatsAppExportModalLazy
          isOpen={isWhatsAppModalOpen}
          onClose={() => setIsWhatsAppModalOpen(false)}
          reportState={reportState}
          theme={theme}
          fontFamily={fontFamily}
          fontScale={fontScale}
        />
      </React.Suspense>

      {/* AI Assistant Drawer */}
      <React.Suspense fallback={null}>
        <AiAssistantDrawerLazy
          isOpen={isAiDrawerOpen}
          onClose={() => setIsAiDrawerOpen(false)}
          reportState={reportState}
        />
      </React.Suspense>

      <DashboardMappingReviewModal
        isOpen={isMappingModalOpen}
        onClose={() => setIsMappingModalOpen(false)}
        result={mappingResult}
        onApply={handleApplyDashboardMapping}
        onReject={handleRejectMapping}
      />

    </div>
  );
}

export default App;
