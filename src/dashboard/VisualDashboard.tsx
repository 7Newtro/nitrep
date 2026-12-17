/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Visual Dashboard Renderer (Refined Master with Telin Logo & Adaptive Sections)
 * 
 * Mengimplementasikan:
 * 1. Logo Telin asli (Rule Q)
 * 2. Adaptive Section Visibility (Rules J, K, L, M, N): Menyembunyikan section yang tidak dilaporkan
 * 3. Linear Fiber Route Subsea Fault Map (Rules AE, AG, BV)
 * 4. Presets REFERENCE_EXECUTIVE vs REFERENCE_ENGINEERING (Rule O)
 * 5. Global Font Scaling (Rule Y)
 * 6. Inline Direct Editing (Rule T, U, V)
 * 7. Empty State bersih tanpa dummy data (Rule B, E, BO).
 */

import React from 'react';
import { createPortal as _createPortal } from 'react-dom';
import { 
  CanonicalReportState, 
  MeasurementStatus, 
  DashboardTheme, 
  DashboardBackground, 
  DashboardFont,
  DashboardFontSizeConfig,
  CustomBackground,
  DEFAULT_FONT_SIZES
} from '../schema/types';
import { resolveThreshold, evaluateThresholdValue } from '../parser/rules/thresholdEngine';
import { computeSpanLossDb } from '../parser/rules/opticalMath';
import { APP_VERSION } from '../version';
import { deriveActionParts } from '../parser/semantic/actionTitle';
import { TelinLogo } from '../components/TelinLogo';
import { SubseaFaultRouteMap } from '../components/SubseaFaultRouteMap';
import { 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  Activity, 
  Calendar, 
  Sun, 
  Radio, 
  Fuel, 
  Users, 
  CheckSquare, 
  Target,
  Shield,
  Layers,
  Info,
  ChevronDown
} from 'lucide-react';

interface VisualDashboardProps {
  state: CanonicalReportState;
  isEditMode: boolean;
  theme: DashboardTheme;
  background: DashboardBackground;
  fontFamily: DashboardFont;
  fontScale?: number; // 80 to 130 (global multiplier)
  fontSizes?: DashboardFontSizeConfig; // font size per kategori (Requirement #10)
  customBackground?: CustomBackground | null; // background upload operator (Requirement #12)
  editedPaths?: Record<string, boolean>;
  onUpdateField: (path: string, value: any) => void;
}

export const VisualDashboard: React.FC<VisualDashboardProps> = ({
  state,
  isEditMode,
  theme,
  background,
  fontFamily,
  fontScale = 100,
  fontSizes = DEFAULT_FONT_SIZES,
  customBackground = null,
  editedPaths = {},
  onUpdateField
}) => {
  const { 
    isParsed, 
    metadata, 
    executiveSummary, 
    optical, 
    pfe, 
    siteCondition, 
    bbmGenset, 
    bmhSecurity, 
    onDuty, 
    conclusion, 
    nextFocus,
    visibility,
    subseaFault,
    executiveFocus,
    dynamicSections
  } = state;

  // Visibility flags (Default to true if visibility is not populated)
  const showOptOverview = !isParsed || (visibility?.showOpticalOverview ?? true);
  const showOptTables = !isParsed || (visibility?.showOpticalTables ?? true);
  const showPfe = !isParsed || (visibility?.showPfeSeaUs || visibility?.showPfeBifrost);
  const showSite = !isParsed || (visibility?.showSiteCondition ?? true);
  const showFuel = !isParsed || (visibility?.showBbmGenset ?? true);
  const showSecurity = !isParsed || (visibility?.showSecurity ?? true);
  const showDuty = !isParsed || (visibility?.showOnDuty ?? true);
  const showSubseaMap = isParsed && (visibility?.showSubseaFaultRoute && subseaFault?.isDetected);

  // Detail threshold optik disembunyikan default agar tidak memakan space
  // pada dashboard hasil generate; operator bisa membukanya lewat tombol.
  const [showThresholdDetail, setShowThresholdDetail] = React.useState(false);

  // Urutan tampil temuan: insiden dulu, kondisi informasi terakhir.

  // Status Badge Helper — V27 (Req #12): SELALU editable tanpa pindah mode;
  // koreksi masuk presentation state (onUpdateField), bukan semantic facts.
  const renderStatusBadge = (status: MeasurementStatus, path?: string) => {
    if (!isParsed || status === 'NO_DATA') {
      return (
        <span 
          onClick={() => {
            if (path) onUpdateField(path, 'NORMAL');
          }}
          className={`inline-flex items-center text-[10px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-full ${
            path ? 'cursor-pointer hover:bg-emerald-100 hover:text-emerald-800 transition' : ''
          }`}
          title={path ? 'Klik untuk set status NORMAL' : undefined}
        >
          —
        </span>
      );
    }

    const cycleStatus = () => {
      if (!path) return;
      const next: Record<MeasurementStatus, MeasurementStatus> = {
        NORMAL: 'MONITORING',
        MONITORING: 'ABNORMAL',
        ABNORMAL: 'NORMAL',
        NO_DATA: 'NORMAL',
        WATCH: 'NORMAL',
        OK: 'MONITORING',
        ALERT: 'NORMAL',
        NOT_REPORTED: 'NORMAL'
      };
      onUpdateField(path, next[status] || 'NORMAL');
    };

    let badgeElement = (
      <div role="img" aria-label={`Status ${status}`} className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs">
        <CheckCircle2 className="w-3.5 h-3.5" />
      </div>
    );

    if (status === 'MONITORING' || status === 'WATCH') {
      badgeElement = (
        <div role="img" aria-label={`Status ${status}`} className="w-5 h-5 rounded-full bg-amber-400 text-slate-900 flex items-center justify-center shadow-xs font-bold text-xs">
          !
        </div>
      );
    } else if (status === 'ABNORMAL' || status === 'ALERT') {
      badgeElement = (
        <div role="img" aria-label={`Status ${status}`} className="w-5 h-5 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-xs">
          <XCircle className="w-3.5 h-3.5" />
        </div>
      );
    }

    if (!path) {
      return badgeElement;
    }

    return (
      <div 
        onClick={cycleStatus}
        className="cursor-pointer hover:scale-115 transition-transform"
        title="Klik untuk ubah status (NORMAL / MONITORING / ABNORMAL)"
      >
        {badgeElement}
      </div>
    );
  };

  // Status Text Helper (Ensures NO_DATA is not colored green)
  const renderStatusLabel = (status: MeasurementStatus) => {
    if (!isParsed || status === 'NO_DATA') {
      return <span className="text-[10px] font-bold text-slate-400 mt-1.5">—</span>;
    }
    if (status === 'NORMAL' || status === 'OK') {
      return <span className="text-[10px] font-extrabold text-emerald-600 mt-1.5">NORMAL</span>;
    }
    if (status === 'MONITORING' || status === 'WATCH') {
      return <span className="text-[10px] font-extrabold text-amber-600 mt-1.5">MONITORING</span>;
    }
    return <span className="text-[10px] font-extrabold text-rose-600 mt-1.5">ABNORMAL</span>;
  };

  // ============================================================
  // Preset & Theme Styling (IMPROVEMENT 2 — Req #18)
  // Token per-tema: container, banner, table header, sub-header.
  // 10 tema profesional: dark industrial/midnight blue/slate/graphite/
  // steel/arctic/forest/amber/neutral light/high-contrast.
  // ============================================================
  interface ThemeTokens {
    container: string;
    banner: string;
    tableHeader: string;
    tableSubHeader: string;
  }

  const THEME_TOKENS: Record<DashboardTheme, ThemeTokens> = {
    PROFESSIONAL:         { container: 'bg-white text-slate-900 border-slate-200 shadow-lg',          banner: 'bg-[#0f4c81] text-white',      tableHeader: 'bg-[#0284c7] text-white',    tableSubHeader: 'bg-[#e0f2fe] text-slate-800' },
    REFERENCE_EXECUTIVE:  { container: 'bg-white text-slate-900 border-slate-200 shadow-lg',          banner: 'bg-[#0f4c81] text-white',      tableHeader: 'bg-[#0284c7] text-white',    tableSubHeader: 'bg-[#e0f2fe] text-slate-800' },
    ENGINEERING:          { container: 'bg-white text-slate-900 border-slate-300 shadow-sm',          banner: 'bg-slate-800 text-white',      tableHeader: 'bg-slate-700 text-white',    tableSubHeader: 'bg-slate-100 text-slate-800 border-b border-slate-200' },
    REFERENCE_ENGINEERING:{ container: 'bg-white text-slate-900 border-slate-300 shadow-sm',          banner: 'bg-slate-800 text-white',      tableHeader: 'bg-slate-700 text-white',    tableSubHeader: 'bg-slate-100 text-slate-800 border-b border-slate-200' },
    LIGHT:                { container: 'bg-white text-slate-900 border-slate-200 shadow-sm',          banner: 'bg-[#0f4c81] text-white',      tableHeader: 'bg-[#0284c7] text-white',    tableSubHeader: 'bg-sky-50 text-slate-800' },
    DARK:                 { container: 'bg-slate-950 text-slate-100 border-slate-800',                banner: 'bg-slate-900 text-white',      tableHeader: 'bg-slate-800 text-slate-100', tableSubHeader: 'bg-slate-800/60 text-slate-300' },
    MONO:                 { container: 'bg-white text-slate-950 border-slate-400',                    banner: 'bg-slate-900 text-white',      tableHeader: 'bg-slate-900 text-white',    tableSubHeader: 'bg-slate-100 text-slate-900' },
    CUSTOM:               { container: 'bg-white text-slate-900 border-slate-200 shadow-lg',          banner: 'bg-[#0f4c81] text-white',      tableHeader: 'bg-[#0284c7] text-white',    tableSubHeader: 'bg-[#e0f2fe] text-slate-800' },
    // ---- IMPROVEMENT 2: tema profesional tambahan ----
    DARK_INDUSTRIAL:      { container: 'bg-[#16181d] text-slate-100 border-[#2a2e35]',                banner: 'bg-[#23272e] text-slate-100',  tableHeader: 'bg-[#3a4048] text-slate-100', tableSubHeader: 'bg-[#23272e] text-slate-300' },
    MIDNIGHT_BLUE:        { container: 'bg-[#0b1b33] text-slate-100 border-[#1e3a5f]',                banner: 'bg-[#12294a] text-slate-100',  tableHeader: 'bg-[#1d4ed8] text-white',    tableSubHeader: 'bg-[#12294a] text-slate-300' },
    SLATE:                { container: 'bg-slate-50 text-slate-900 border-slate-300',                 banner: 'bg-slate-700 text-white',      tableHeader: 'bg-slate-600 text-white',    tableSubHeader: 'bg-slate-100 text-slate-800' },
    GRAPHITE:             { container: 'bg-[#1f2226] text-slate-100 border-[#363b42]',                banner: 'bg-[#2b2f34] text-slate-100',  tableHeader: 'bg-[#454b52] text-white',    tableSubHeader: 'bg-[#2b2f34] text-slate-300' },
    STEEL:                { container: 'bg-[#f4f6f8] text-slate-900 border-slate-300',                banner: 'bg-[#4a6274] text-white',      tableHeader: 'bg-[#5c7a8a] text-white',    tableSubHeader: 'bg-[#e2e8ee] text-slate-800' },
    ARCTIC:               { container: 'bg-[#f6fafc] text-slate-900 border-sky-200',                  banner: 'bg-[#155e75] text-white',      tableHeader: 'bg-[#0e7490] text-white',    tableSubHeader: 'bg-[#e0f2fe] text-slate-800' },
    FOREST:               { container: 'bg-[#f4faf5] text-slate-900 border-emerald-200',              banner: 'bg-[#14532d] text-white',      tableHeader: 'bg-[#166534] text-white',    tableSubHeader: 'bg-[#dcfce7] text-emerald-950' },
    AMBER:                { container: 'bg-[#fffbeb] text-stone-900 border-amber-200',                banner: 'bg-[#92400e] text-white',      tableHeader: 'bg-[#b45309] text-white',    tableSubHeader: 'bg-[#fef3c7] text-amber-950' },
    NEUTRAL_LIGHT:        { container: 'bg-[#fafaf9] text-stone-900 border-stone-200',                banner: 'bg-[#57534e] text-white',      tableHeader: 'bg-[#78716c] text-white',    tableSubHeader: 'bg-[#f5f5f4] text-stone-800' },
    HIGH_CONTRAST:        { container: 'bg-white text-black border-2 border-black',                   banner: 'bg-black text-white',          tableHeader: 'bg-black text-white',        tableSubHeader: 'bg-slate-100 text-black border-b border-black' }
  };

  const tokens = THEME_TOKENS[theme] ?? THEME_TOKENS.PROFESSIONAL;
  const isDark = theme === 'DARK' || theme === 'DARK_INDUSTRIAL' || theme === 'MIDNIGHT_BLUE' || theme === 'GRAPHITE';
  const containerBg = tokens.container;
  const subBannerBg = tokens.banner;
  const tableHeaderBg = tokens.tableHeader;
  const tableSubHeaderBg = tokens.tableSubHeader;

  // Inline font style + per-category sizing (Requirement #10)
  const fontStyle = {
    fontFamily: fontFamily === 'System' 
      ? '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
      : fontFamily,
    fontSize: `${fontScale}%`
  } as React.CSSProperties;

  // Skala px per kategori, dikali global fontScale. Tailwind text-[Npx]
  // di-tone-down via CSS variables agar konsisten di dashboard & export.
  const px = (cat: keyof DashboardFontSizeConfig) => Math.round(fontSizes[cat] * (fontScale / 100));
  const fontCss = `
#telin-visual-dashboard h1 { font-size: ${px('title')}px !important; }
#telin-visual-dashboard h3 { font-size: ${px('sectionTitle')}px !important; }
#telin-visual-dashboard td, #telin-visual-dashboard th { font-size: ${px('table')}px; }
#telin-visual-dashboard .font-mono.font-bold { font-size: ${px('value')}px; }
#telin-visual-dashboard footer { font-size: ${px('footer')}px; }
`;

  // ============ OPTICAL BAR HELPERS (Requirement #1) ============
  // Sumbu dBm LINEAR (bukan formula non-linear), zona warning/critical
  // diambil dari threshold engine (configurable), null = NO DATA.
  const rxRule = resolveThreshold({ parameter: 'RX_POWER' });
  const txRule = resolveThreshold({ parameter: 'TX_POWER' });
  // SPAN LOSS DWDM — ambang configurable (USER_OVERRIDE > GLOBAL_DEFAULT).
  const spanLossRule = resolveThreshold({ parameter: 'SPAN_LOSS' });
  const spanLossEval = (loss: number | null) =>
    loss === null ? null : evaluateThresholdValue(loss, { parameter: 'SPAN_LOSS' });
  const spanLossClass = (loss: number | null) => {
    const ev = spanLossEval(loss);
    if (!ev) return 'text-slate-400';
    return ev.status === 'ALERT' ? 'text-rose-600' : ev.status === 'WATCH' ? 'text-amber-600' : 'text-emerald-600';
  };
  const spanLossTitle = (loss: number | null) => {
    const ev = spanLossEval(loss);
    return ev ? `Span loss ${loss!.toFixed(2)} dB — ${ev.status}. ${ev.note}` : 'Span loss tidak dihitung: TX/RX belum lengkap';
  };
  // Status indikator DWDM mengikuti hasil evaluasi Span Loss (single source of truth).
  const spanLossStatus = (loss: number | null): MeasurementStatus => {
    if (loss === null) return 'NO_DATA';
    const ev = spanLossEval(loss);
    if (!ev) return 'NO_DATA';
    if (ev.status === 'ALERT') return 'ALERT';
    if (ev.status === 'WATCH') return 'WATCH';
    return 'NORMAL';
  };
  const axisMin = rxRule.visualMin ?? -45;
  const axisMax = Math.max(rxRule.visualMax ?? 10, txRule.visualMax ?? 25);
  const dbmToPct = (v: number) => Math.max(0, Math.min(100, ((v - axisMin) / (axisMax - axisMin)) * 100));

  const opticalStatusOf = (kind: 'RX_POWER' | 'TX_POWER', v: number | null): 'OK' | 'WATCH' | 'ALERT' | null => {
    if (v === null) return null;
    const rule = resolveThreshold({ parameter: kind });
    const inBand = (x: number, b: { min: number | null; max: number | null }) =>
      (b.min === null || x >= b.min) && (b.max === null || x <= b.max);
    if (!inBand(v, rule.critical)) return 'ALERT';
    if (!inBand(v, rule.warning)) return 'WATCH';
    return 'OK';
  };

  const barColorClass = (s: 'OK' | 'WATCH' | 'ALERT' | null) =>
    s === null ? 'bg-slate-300' : s === 'OK' ? 'bg-emerald-500' : s === 'WATCH' ? 'bg-amber-400' : 'bg-rose-500';

  const valueColorClass = (s: 'OK' | 'WATCH' | 'ALERT' | null) =>
    s === null ? 'text-slate-400' : s === 'OK' ? 'text-emerald-600' : s === 'WATCH' ? 'text-amber-600' : 'text-rose-600';

  const wLoRX = Math.max(rxRule.warning.min ?? axisMin, axisMin);
  const wHiRX = Math.min(rxRule.warning.max ?? axisMax, axisMax);

  // Inline Editable Span Helper (IMPROVEMENT 2 — Req #8/#10):
  // - TANPA label "EDITED" / dot penanda (dirty state tampil di toolbar, bukan
  //   di dalam dashboard — tidak pernah ikut export).
  // - Affordance edit (garis putus-putus) diberi class `edit-affordance` dan
  //   DISEMBUNYIKAN saat export (body.exporting) & print — hasil export bersih.
  const EditableSpan = ({
    value,
    path,
    className = '',
    placeholder = '—',
    numeric = false,
    displayValue
  }: {
    value: string | number | null;
    path: string;
    className?: string;
    placeholder?: string;
    /** true = simpan sebagai number|null, bukan string (cegah "+0.13" palsu). */
    numeric?: boolean;
    /** Teks ringkas untuk tampilan; nilai asli tetap disimpan saat diedit. */
    displayValue?: string;
  }) => {
    const shown = displayValue ?? (value !== null && value !== '' ? value : placeholder);
    if (!isEditMode) {
      return <span className={className}>{shown}</span>;
    }

    return (
      <span className="inline-flex items-center">
        <span
          contentEditable
          suppressContentEditableWarning
          data-edit-path={path}
          onBlur={e => {
            const raw = (e.currentTarget.textContent || '').trim();
            if (numeric) {
              const cleaned = raw.replace(/[^\d.+-]/g, '');
              const parsed = cleaned === '' ? null : Number(cleaned);
              if (cleaned === '' || Number.isFinite(parsed)) {
                if (parsed !== value) onUpdateField(path, parsed);
              } else {
                // Input bukan angka: kembalikan nilai lama, jangan simpan NaN.
                e.currentTarget.textContent = value !== null && value !== '' ? String(value) : placeholder;
              }
              return;
            }
            if (raw !== shown) {
              onUpdateField(path, raw);
            }
          }}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          className={`${className} edit-affordance outline-none border-b-2 border-dashed border-sky-400 bg-sky-50/40 hover:bg-sky-100/60 px-0.5 rounded-xs transition cursor-text`}
          title="Klik untuk mengedit langsung (Tekan Enter atau klik di luar untuk simpan)"
        >
          {shown}
        </span>
      </span>
    );
  };

  return (
    <div 
      id="telin-visual-dashboard" 
      style={{
        ...fontStyle,
        ...(customBackground
          ? {
              backgroundImage: `linear-gradient(rgba(255,255,255,${1 - customBackground.opacity / 100}), rgba(255,255,255,${1 - customBackground.opacity / 100})), url(${customBackground.dataUrl})`,
              backgroundSize: customBackground.size === 'cover' ? 'cover' : customBackground.size === 'contain' ? 'contain' : 'auto',
              backgroundPosition: 'center'
            }
          : {})
      }}
      className={`w-full max-w-[1240px] mx-auto p-4 sm:p-6 lg:p-7 rounded-xl border ${containerBg} transition-all duration-200 print:p-0 print:border-none print:shadow-none`}
    >
      {/* Per-category font sizes (Requirement #10) — juga ikut terekspor */}
      <style>{fontCss}</style>

      {/* V2 Req #26/#27/#50: banner CONFLICT & REQUIRES CONTEXT = DEBUG ONLY.
          Dirender via Portal DI LUAR node export (#telin-visual-dashboard),
          sehingga tidak mungkin ikut ke PNG/PDF/WhatsApp/HTML export.
          E2E tetap bisa menemukannya via selector CSS di App-level. */}
      {isParsed && (state.conflicts?.length ?? 0) > 0 && _createPortal(
        <div className="debug-overlay-banner bg-rose-50 border border-rose-300 rounded-lg px-3 py-2 mb-2 text-xs text-rose-900">
          <div className="font-extrabold uppercase tracking-wide mb-1 flex items-center space-x-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>CONFLICT DETECTED ({state.conflicts!.length})</span>
          </div>
          <ul className="list-disc list-inside space-y-0.5">
            {state.conflicts!.map((c, i) => (
              <li key={i}>
                <strong>{c.entity}</strong> — {c.metric}: <span className="font-mono">{c.valueA}</span>{' '}
                ("{c.segmentA}") vs <span className="font-mono">{c.valueB}</span> ("{c.segmentB}").
                Nilai terakhir ditampilkan; mohon verifikasi operator.
              </li>
            ))}
          </ul>
        </div>,
        document.getElementById('debug-banner-root') || document.body
      )}

      {isParsed && (state.requiresContext?.length ?? 0) > 0 && _createPortal(
        <div className="debug-overlay-banner bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 mb-2 text-xs text-amber-900">
          <div className="font-extrabold uppercase tracking-wide mb-1 flex items-center space-x-1.5">
            <Info className="w-3.5 h-3.5" />
            <span>REQUIRES CONTEXT / AMBIGUOUS INPUT ({state.requiresContext!.length})</span>
          </div>
          <ul className="list-disc list-inside space-y-0.5">
            {state.requiresContext!.map((rc, i) => (
              <li key={i}>
                <span className="italic">"{rc.segment}"</span> — {rc.message}
              </li>
            ))}
          </ul>
          <span className="text-[11px] text-amber-700 block mt-1">
            Sistem tidak mengarang nilai untuk input ambigu. Tambahkan site/ruangan/nilai lalu generate ulang.
          </span>
        </div>,
        document.getElementById('debug-banner-root') || document.body
      )}

      {/* Empty State Banner (Jika belum ada laporan yang dimuat) */}
      {!isParsed && (
        <div className="bg-slate-100 border-2 border-dashed border-slate-300 rounded-lg p-3 mb-4 text-center text-xs text-slate-600 flex items-center justify-center space-x-2">
          <Info className="w-4 h-4 text-slate-500" />
          <span>
            <strong>DASHBOARD READY (EMPTY STATE):</strong> Belum ada laporan operasional yang diproses. Paste teks laporan mentah di atas lalu klik <strong>GENERATE DASHBOARD</strong>.
          </span>
        </div>
      )}

      {/* Scope Metadata Pill jika laporan parsial */}
      {isParsed && visibility?.reportScopeLabel && visibility.reportScopeLabel !== 'FULL INFRASTRUCTURE REPORT' && (
        <div className="bg-sky-50 border border-sky-200 rounded-lg px-3 py-1.5 mb-3 flex items-center justify-between text-xs text-sky-900">
          <span className="font-semibold flex items-center space-x-1.5">
            <Layers className="w-3.5 h-3.5 text-sky-600" />
            <span>CAKUPAN LAPORAN ADAPTIF: <strong>{visibility.reportScopeLabel}</strong></span>
          </span>
        </div>
      )}

      {/* ============================================================== */}
      {/* 1. HEADER UTAMA (Dengan Logo Telin Asli) */}
      {/* ============================================================== */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4 border-b pb-4 mb-4 border-slate-200">
        
        {/* Logo Telin Asli & Brand */}
        <div className="flex items-center space-x-4">
          <TelinLogo className="h-10 sm:h-12" />
          
          <div className="border-l border-slate-300 pl-3.5">
            <div className="text-[11px] font-bold tracking-tight text-slate-600 uppercase">
              Network Indonesia Timur
            </div>
            <div className="text-xl font-black tracking-tight text-[#0f4c81] leading-none">
              Manado
            </div>
          </div>

          <div className="hidden xl:block text-[10px] tracking-widest text-[#0284c7] font-bold border-l pl-3.5 border-slate-200">
            {metadata.sloganLeft}
          </div>
        </div>

        {/* Center: Title & Date Badges */}
        <div className="flex flex-col items-center text-center">
          <h1 className="text-xl sm:text-2xl font-black text-[#0f4c81] tracking-tight uppercase">
            {metadata.reportTitle}
          </h1>
          <div className="text-xs sm:text-sm font-bold text-slate-700 -mt-1 tracking-wider uppercase mb-1.5">
            <EditableSpan value={metadata.subTitle} path="metadata.subTitle" />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <div className="flex items-center space-x-1.5 bg-[#0f4c81] text-white px-3 py-1 rounded-full text-xs font-semibold shadow-xs">
              <Calendar className="w-3.5 h-3.5 text-sky-300" />
              <EditableSpan value={metadata.reportDayDate} path="metadata.reportDayDate" />
            </div>

            <div className="flex items-center space-x-1.5 bg-[#0f4c81] text-white px-3 py-1 rounded-full text-xs font-semibold shadow-xs">
              <Sun className="w-3.5 h-3.5 text-amber-400" />
              <EditableSpan value={metadata.weather} path="metadata.weather" />
            </div>
          </div>
        </div>

        {/* Right: Manado North Sulawesi Calligraphy Badge */}
        <div className="text-right flex flex-col items-end">
          <div className="text-2xl font-serif italic font-bold text-[#0f4c81] tracking-wide leading-none">
            Manado
          </div>
          <div className="text-[10px] font-extrabold tracking-widest text-slate-500 uppercase">
            North Sulawesi
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 2. EXECUTIVE SUMMARY (7 Kartu Status) */}
      {/* ============================================================== */}
      <div className={`rounded-xl p-3 sm:p-4 mb-4 shadow-sm ${subBannerBg}`}>
        <div className="flex items-center justify-between border-b border-sky-600/40 pb-2 mb-3">
          <div className="flex items-center space-x-2">
            <Activity className="w-5 h-5 text-sky-300" />
            <div>
              <span className="text-sm font-black uppercase tracking-wider block leading-tight">
                EXECUTIVE SUMMARY
              </span>
              <span className="text-[11px] text-sky-200">
                Status Utama Infrastruktur NIT Manado
              </span>
            </div>
          </div>
          <div className="italic text-xs font-serif text-sky-200">
            {metadata.sloganRight}
          </div>
        </div>

        {/* 7 Status Cards Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          
          {/* 1. SEA-US */}
          <div className="bg-white text-slate-900 rounded-lg p-2.5 flex flex-col items-center text-center shadow-xs">
            <span className="text-[11px] font-bold text-slate-700 uppercase mb-1 min-h-[28px] flex items-center justify-center leading-tight text-center">SEA-US</span>
            {renderStatusBadge(executiveSummary.seaUsStatus, 'executiveSummary.seaUsStatus')}
            {renderStatusLabel(executiveSummary.seaUsStatus)}
            <span className="text-[10px] text-slate-500 mt-1 leading-snug line-clamp-3">
              <EditableSpan value={executiveSummary.seaUsNote} path="executiveSummary.seaUsNote" />
            </span>
          </div>

          {/* 2. IGG */}
          <div className="bg-white text-slate-900 rounded-lg p-2.5 flex flex-col items-center text-center shadow-xs">
            <span className="text-[11px] font-bold text-slate-700 uppercase mb-1 min-h-[28px] flex items-center justify-center leading-tight text-center">IGG</span>
            {renderStatusBadge(executiveSummary.iggStatus, 'executiveSummary.iggStatus')}
            {renderStatusLabel(executiveSummary.iggStatus)}
            <span className="text-[10px] text-slate-500 mt-1 leading-snug line-clamp-3">
              <EditableSpan value={executiveSummary.iggNote} path="executiveSummary.iggNote" />
            </span>
          </div>

          {/* 3. DWDM 6500 */}
          <div className="bg-white text-slate-900 rounded-lg p-2.5 flex flex-col items-center text-center shadow-xs">
            <span className="text-[11px] font-bold text-slate-700 uppercase mb-1 min-h-[28px] flex items-center justify-center leading-tight text-center">DWDM CIENA6500 PNK-MDO</span>
            {renderStatusBadge(executiveSummary.dwdmStatus, 'executiveSummary.dwdmStatus')}
            {renderStatusLabel(executiveSummary.dwdmStatus)}
            <span className="text-[10px] text-slate-500 mt-1 leading-snug line-clamp-3">
              {/* V2.1: tanpa fallback klaim — catatan hanya dari data input (Master #16). */}
              <EditableSpan value={executiveSummary.dwdmNote} path="executiveSummary.dwdmNote" />
            </span>
          </div>

          {/* 3b. DWDM NOKIA MDO-MAMI */}
          <div className="bg-white text-slate-900 rounded-lg p-2.5 flex flex-col items-center text-center shadow-xs">
            <span className="text-[11px] font-bold text-slate-700 uppercase mb-1 min-h-[28px] flex items-center justify-center leading-tight text-center">DWDM NOKIA MDO-MAMI</span>
            {renderStatusBadge(executiveSummary.nokiaStatus ?? 'NO_DATA', 'executiveSummary.nokiaStatus')}
            {renderStatusLabel(executiveSummary.nokiaStatus ?? 'NO_DATA')}
            <span className="text-[10px] text-slate-500 mt-1 leading-snug line-clamp-3">
              <EditableSpan value={executiveSummary.nokiaNote ?? 'Menunggu input laporan'} path="executiveSummary.nokiaNote" />
            </span>
          </div>

          {/* 4. PFE SEA-US */}
          <div className="bg-white text-slate-900 rounded-lg p-2.5 flex flex-col items-center text-center shadow-xs">
            <span className="text-[11px] font-bold text-slate-700 uppercase mb-1 min-h-[28px] flex items-center justify-center leading-tight text-center">PFE SEA-US</span>
            {renderStatusBadge(executiveSummary.pfeSeaUsStatus, 'executiveSummary.pfeSeaUsStatus')}
            {renderStatusLabel(executiveSummary.pfeSeaUsStatus)}
            <span className="text-[10px] text-slate-500 mt-1 leading-snug line-clamp-3">
              <EditableSpan value={executiveSummary.pfeSeaUsNote} path="executiveSummary.pfeSeaUsNote" />
            </span>
          </div>

          {/* 5. PFE BIFROST */}
          <div className="bg-white text-slate-900 rounded-lg p-2.5 flex flex-col items-center text-center shadow-xs">
            <span className="text-[11px] font-bold text-slate-700 uppercase mb-1 min-h-[28px] flex items-center justify-center leading-tight text-center">PFE BIFROST</span>
            {renderStatusBadge(executiveSummary.pfeBifrostStatus, 'executiveSummary.pfeBifrostStatus')}
            {renderStatusLabel(executiveSummary.pfeBifrostStatus)}
            <span className="text-[10px] text-slate-500 mt-1 leading-snug line-clamp-3">
              <EditableSpan value={executiveSummary.pfeBifrostNote || 'Catuan tegangan & arus stabil'} path="executiveSummary.pfeBifrostNote" />
            </span>
          </div>

          {/* 6. SITE & POWER */}
          <div className="bg-white text-slate-900 rounded-lg p-2.5 flex flex-col items-center text-center shadow-xs">
            <span className="text-[11px] font-bold text-slate-700 uppercase mb-1 min-h-[28px] flex items-center justify-center leading-tight text-center">SITE & POWER</span>
            {renderStatusBadge(executiveSummary.sitePowerStatus, 'executiveSummary.sitePowerStatus')}
            {renderStatusLabel(executiveSummary.sitePowerStatus)}
            <span className="text-[10px] text-slate-500 mt-1 leading-snug line-clamp-3">
              <EditableSpan value={executiveSummary.sitePowerNote} path="executiveSummary.sitePowerNote" />
            </span>
          </div>

          {/* 7. OSP & BMH */}
          <div className="bg-white text-slate-900 rounded-lg p-2.5 flex flex-col items-center text-center shadow-xs">
            <span className="text-[11px] font-bold text-slate-700 uppercase mb-1 min-h-[28px] flex items-center justify-center leading-tight text-center">OSP & BMH</span>
            {renderStatusBadge(executiveSummary.ospBmhStatus, 'executiveSummary.ospBmhStatus')}
            {renderStatusLabel(executiveSummary.ospBmhStatus)}
            <span className="text-[10px] text-slate-500 mt-1 leading-snug line-clamp-3">
              <EditableSpan value={executiveSummary.ospBmhNote} path="executiveSummary.ospBmhNote" />
            </span>
          </div>

        </div>
      </div>


      {/* ============================================================== */}
      {/* SUBSEA FAULT LINEAR ROUTE MAP (Jika ada insiden kabel laut) */}
      {/* ============================================================== */}
      {showSubseaMap && subseaFault && (
        <SubseaFaultRouteMap
          faultDistanceKm={subseaFault.distanceKm}
          faultDescription={subseaFault.description}
          affectedSystem={subseaFault.system}
        />
      )}

      {/* ============================================================== */}
      {/* 3. OPTICAL POWER OVERVIEW (Hanya jika OPTICAL terlaporkan) */}
      {/* ============================================================== */}
      {showOptOverview && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 mb-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-2.5 mb-3 border-slate-200">
            <div className="flex items-center space-x-2">
              <Radio className="w-4 h-4 text-[#0284c7]" />
              <h3 className="text-sm font-extrabold text-[#0f4c81] tracking-wide uppercase">
                OPTICAL POWER OVERVIEW
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600">
              <div className="flex items-center space-x-1.5">
                <span className="w-3 h-3 bg-emerald-500 rounded-xs" />
                <span>Normal</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <span className="w-3 h-3 bg-amber-400 rounded-xs" />
                <span>Warning</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <span className="w-3 h-3 bg-rose-500 rounded-xs" />
                <span>Critical</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <span className="w-3 h-3 bg-slate-300 rounded-xs" />
                <span>NO DATA</span>
              </div>
              <div className="text-slate-500 text-[11px] font-mono">
                Satuan : <strong>dBm</strong> (skala linear)
              </div>
              <button
                type="button"
                onClick={() => setShowThresholdDetail(v => !v)}
                aria-expanded={showThresholdDetail}
                title={showThresholdDetail ? 'Sembunyikan detail threshold' : 'Tampilkan detail threshold operasional'}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <Info className="w-3 h-3" />
                <span>Threshold</span>
                <ChevronDown className={`w-3 h-3 transition-transform ${showThresholdDetail ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>

          <div className={`grid grid-cols-1 gap-4 items-center ${showThresholdDetail ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
            
            {/* 3 Kolom Baris Batang */}
            <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
              
              {/* SEA-US (RX) Bars — threshold-driven, axis dBm linear */}
              <div className="bg-slate-50/80 p-3 rounded-lg border border-slate-200">
                <span className="text-xs font-extrabold text-[#0f4c81] mb-3 block text-center">SEA-US (RX)</span>
                <div className="relative h-32 border-l-2 border-b-2 border-slate-300">
                  <div
                    className="absolute left-0 right-0 bg-sky-100/50 border-y border-dashed border-sky-300 pointer-events-none"
                    style={{ bottom: `${dbmToPct(wLoRX)}%`, height: `${dbmToPct(wHiRX) - dbmToPct(wLoRX)}%` }}
                  />
                  {rxRule.critical.min !== null && (
                    <div className="absolute left-0 right-0 border-b border-dashed border-rose-500" style={{ bottom: `${dbmToPct(rxRule.critical.min)}%` }} />
                  )}
                  {rxRule.critical.max !== null && (
                    <div className="absolute left-0 right-0 border-b border-dashed border-rose-500" style={{ bottom: `${dbmToPct(rxRule.critical.max)}%` }} />
                  )}
                  <div className="absolute inset-0 flex items-end justify-around gap-1 px-1">
                    {optical.seaUsChannels.map(ch => {
                      const st = opticalStatusOf('RX_POWER', ch.rxPower);
                      return (
                        <div key={ch.id} className="flex flex-col items-center justify-end h-full flex-1 min-w-0">
                          <span className={`text-[10px] font-mono font-bold mb-0.5 ${valueColorClass(st)}`}>
                            {ch.rxPower !== null ? `${ch.rxPower > 0 ? '+' : ''}${ch.rxPower}` : '—'}
                          </span>
                          <div
                            className={`w-4 sm:w-6 rounded-t-xs transition-all duration-300 ${barColorClass(st)}`}
                            style={{ height: ch.rxPower !== null ? `${Math.max(3, dbmToPct(ch.rxPower))}%` : '3%' }}
                            title={ch.rxPower !== null ? `RX ${ch.rxPower} dBm — ${st === 'OK' ? 'NORMAL' : st === 'WATCH' ? 'WATCH' : 'ALERT'}` : 'NO DATA (tidak dilaporkan)'}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="flex justify-between text-[10px] font-mono text-slate-500 mt-0.5 pl-1">
                  <span>{axisMin}</span><span>dBm</span><span>{axisMax}</span>
                </div>
                <div className="flex items-start justify-around gap-1 px-1 mt-1 min-h-[26px]">
                  {optical.seaUsChannels.map(ch => (
                    <span key={ch.id} className="flex-1 min-w-0 text-[10px] font-bold text-slate-600 text-center leading-tight break-words" title={ch.name}>
                      {ch.name.replace(/\s*Line\s*/i, '-')}
                    </span>
                  ))}
                </div>
              </div>

              {/* IGG (RX) Bars — threshold-driven, axis dBm linear */}
              <div className="bg-slate-50/80 p-3 rounded-lg border border-slate-200">
                <span className="text-xs font-extrabold text-[#0f4c81] mb-3 block text-center">IGG (RX)</span>
                <div className="relative h-32 border-l-2 border-b-2 border-slate-300">
                  <div
                    className="absolute left-0 right-0 bg-sky-100/50 border-y border-dashed border-sky-300 pointer-events-none"
                    style={{ bottom: `${dbmToPct(wLoRX)}%`, height: `${dbmToPct(wHiRX) - dbmToPct(wLoRX)}%` }}
                  />
                  {rxRule.critical.min !== null && (
                    <div className="absolute left-0 right-0 border-b border-dashed border-rose-500" style={{ bottom: `${dbmToPct(rxRule.critical.min)}%` }} />
                  )}
                  {rxRule.critical.max !== null && (
                    <div className="absolute left-0 right-0 border-b border-dashed border-rose-500" style={{ bottom: `${dbmToPct(rxRule.critical.max)}%` }} />
                  )}
                  <div className="absolute inset-0 flex items-end justify-around gap-1 px-1">
                    {optical.iggChannels.map(ch => {
                      const st = opticalStatusOf('RX_POWER', ch.rxPower);
                      return (
                        <div key={ch.id} className="flex flex-col items-center justify-end h-full flex-1 min-w-0">
                          <span className={`text-[10px] font-mono font-bold mb-0.5 ${valueColorClass(st)}`}>
                            {ch.rxPower !== null ? `${ch.rxPower > 0 ? '+' : ''}${ch.rxPower}` : '—'}
                          </span>
                          <div
                            className={`w-2.5 sm:w-3.5 rounded-t-xs transition-all duration-300 ${barColorClass(st)}`}
                            style={{ height: ch.rxPower !== null ? `${Math.max(3, dbmToPct(ch.rxPower))}%` : '3%' }}
                            title={ch.rxPower !== null ? `RX ${ch.rxPower} dBm — ${st === 'OK' ? 'NORMAL' : st === 'WATCH' ? 'WATCH' : 'ALERT'}` : 'NO DATA'}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="flex justify-between text-[10px] font-mono text-slate-500 mt-0.5 pl-1">
                  <span>{axisMin}</span><span>dBm</span><span>{axisMax}</span>
                </div>
                <div className="flex items-start justify-around gap-1 px-1 mt-1 min-h-[26px]">
                  {optical.iggChannels.map(ch => (
                    <span key={ch.id} className="flex-1 min-w-0 text-[10px] font-bold text-slate-600 text-center leading-tight" title={ch.name}>
                      <span className="block">{ch.name.replace(/\s*L\d$/i, '').replace(/^FP(\d)000$/i, 'FP$1k')}</span>
                      <span className="block text-slate-500">{ch.name.match(/L\d$/i)?.[0] ?? ''}</span>
                    </span>
                  ))}
                </div>
              </div>

              {/* DWDM 6500 (RX) Bars — threshold-driven, axis dBm linear */}
              <div className="bg-slate-50/80 p-3 rounded-lg border border-slate-200">
                <span className="text-xs font-extrabold text-[#0f4c81] mb-3 block text-center">DWDM CIENA6500 (RX)</span>
                <div className="relative h-32 border-l-2 border-b-2 border-slate-300">
                  <div
                    className="absolute left-0 right-0 bg-sky-100/50 border-y border-dashed border-sky-300 pointer-events-none"
                    style={{ bottom: `${dbmToPct(wLoRX)}%`, height: `${dbmToPct(wHiRX) - dbmToPct(wLoRX)}%` }}
                  />
                  {rxRule.critical.min !== null && (
                    <div className="absolute left-0 right-0 border-b border-dashed border-rose-500" style={{ bottom: `${dbmToPct(rxRule.critical.min)}%` }} />
                  )}
                  {rxRule.critical.max !== null && (
                    <div className="absolute left-0 right-0 border-b border-dashed border-rose-500" style={{ bottom: `${dbmToPct(rxRule.critical.max)}%` }} />
                  )}
                  <div className="absolute inset-0 flex items-end justify-around gap-1 px-1">
                    {optical.dwdmChannels.map(ch => {
                      const st = opticalStatusOf('RX_POWER', ch.rxPower);
                      return (
                        <div key={ch.id} className="flex flex-col items-center justify-end h-full flex-1 min-w-0">
                          <span className={`text-[10px] font-mono font-bold mb-0.5 ${valueColorClass(st)}`}>
                            {ch.rxPower !== null ? `${ch.rxPower > 0 ? '+' : ''}${ch.rxPower}` : '—'}
                          </span>
                          <div
                            className={`w-3.5 sm:w-5 rounded-t-xs transition-all duration-300 ${barColorClass(st)}`}
                            style={{ height: ch.rxPower !== null ? `${Math.max(3, dbmToPct(ch.rxPower))}%` : '3%' }}
                            title={ch.rxPower !== null ? `RX ${ch.rxPower} dBm — ${st === 'OK' ? 'NORMAL' : st === 'WATCH' ? 'WATCH' : 'ALERT'}` : 'NO DATA'}
                          />
                          
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="flex justify-between text-[10px] font-mono text-slate-500 mt-0.5 pl-1">
                  <span>{axisMin}</span><span>dBm</span><span>{axisMax}</span>
                </div>
                <div className="flex items-start justify-around gap-1 px-1 mt-1 min-h-[26px]">
                  {optical.dwdmChannels.map(ch => {
                    const [from, to] = ch.direction.split('->').map(s => s.trim());
                    return (
                      <span key={ch.id} className="flex-1 min-w-0 text-[10px] font-bold text-slate-600 text-center leading-tight" title={ch.direction}>
                        <span className="block">{from}→</span>
                        <span className="block text-slate-500">{to}</span>
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* DWDM NOKIA MDO-MAMI (RX) Bars */}
              <div className="bg-slate-50/80 p-3 rounded-lg border border-slate-200">
                <span className="text-xs font-extrabold text-[#0f4c81] mb-3 block text-center">DWDM NOKIA MDO-MAMI (RX)</span>
                <div className="relative h-32 border-l-2 border-b-2 border-slate-300">
                  <div
                    className="absolute left-0 right-0 bg-sky-100/50 border-y border-dashed border-sky-300 pointer-events-none"
                    style={{ bottom: `${dbmToPct(wLoRX)}%`, height: `${dbmToPct(wHiRX) - dbmToPct(wLoRX)}%` }}
                  />
                  {rxRule.critical.min !== null && (
                    <div className="absolute left-0 right-0 border-b border-dashed border-rose-500" style={{ bottom: `${dbmToPct(rxRule.critical.min)}%` }} />
                  )}
                  {rxRule.critical.max !== null && (
                    <div className="absolute left-0 right-0 border-b border-dashed border-rose-500" style={{ bottom: `${dbmToPct(rxRule.critical.max)}%` }} />
                  )}
                  <div className="absolute inset-0 flex items-end justify-around gap-1 px-1">
                    {(optical.nokiaChannels || []).map(ch => {
                      const st = opticalStatusOf('RX_POWER', ch.rxPower);
                      return (
                        <div key={ch.id} className="flex flex-col items-center justify-end h-full flex-1 min-w-0">
                          <span className={`text-[10px] font-mono font-bold mb-0.5 ${valueColorClass(st)}`}>
                            {ch.rxPower !== null ? `${ch.rxPower > 0 ? '+' : ''}${ch.rxPower}` : '—'}
                          </span>
                          <div
                            className={`w-3.5 sm:w-5 rounded-t-xs transition-all duration-300 ${barColorClass(st)}`}
                            style={{ height: ch.rxPower !== null ? `${Math.max(3, dbmToPct(ch.rxPower))}%` : '3%' }}
                            title={ch.rxPower !== null ? `RX ${ch.rxPower} dBm — ${st === 'OK' ? 'NORMAL' : st === 'WATCH' ? 'WATCH' : 'ALERT'}` : 'NO DATA'}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="flex justify-between text-[10px] font-mono text-slate-500 mt-0.5 pl-1">
                  <span>{axisMin}</span><span>dBm</span><span>{axisMax}</span>
                </div>
                <div className="flex items-start justify-around gap-1 px-1 mt-1 min-h-[26px]">
                  {(optical.nokiaChannels || []).map(ch => {
                    const [from, to] = ch.direction.split('->').map(s => s.trim());
                    return (
                      <span key={ch.id} className="flex-1 min-w-0 text-[10px] font-bold text-slate-600 text-center leading-tight" title={ch.direction}>
                        <span className="block">{from}→</span>
                        <span className="block text-slate-500">{to}</span>
                      </span>
                    );
                  })}
                </div>
              </div>

            </div>

            {/* Threshold Box (live dari threshold engine, ikut user override) */}
            {showThresholdDetail && (
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-3">
              <div>
                <span className="text-[10px] font-extrabold text-slate-500 uppercase block mb-1">
                  CONFIGURED OPERATIONAL THRESHOLD
                </span>
                <div className="text-[11px] font-mono font-bold text-slate-800 space-y-0.5">
                  <div>RX normal: <strong>{rxRule.warning.min ?? '−'} .. {rxRule.warning.max ?? '−'} dBm</strong></div>
                  <div>RX critical: &lt; <strong>{rxRule.critical.min ?? '−'}</strong> / &gt; <strong>{rxRule.critical.max ?? '−'} dBm</strong></div>
                  <div>TX normal: <strong>{txRule.warning.min ?? '−'} .. {txRule.warning.max ?? '−'} dBm</strong></div>
                  <div>TX critical: &lt; <strong>{txRule.critical.min ?? '−'}</strong> / &gt; <strong>{txRule.critical.max ?? '−'} dBm</strong></div>
                  <div>Span loss normal: ≤ <strong>{spanLossRule.warning.max ?? '−'} dB</strong></div>
                  <div>Span loss critical: &gt; <strong>{spanLossRule.critical.max ?? '−'} dB</strong></div>
                  <div className="text-[10px] text-slate-500 font-sans pt-1">
                    Sumber: {rxRule.source === 'USER_OVERRIDE' ? 'User Override' : rxRule.referenceName}
                  </div>
                  <div className="text-[10px] text-slate-500 font-sans">
                    Span loss: {spanLossRule.source === 'USER_OVERRIDE' ? 'User Override' : spanLossRule.referenceName}
                  </div>
                </div>
              </div>
            </div>
            )}

          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 4. THREE TABLES: SEA-US, IGG, DWDM 6500 */}
      {/* ============================================================== */}
      {showOptTables && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-4 items-start">
          
          {/* Table 1: SEA-US OPTICAL POWER */}
          <div className="border border-slate-200 rounded-lg overflow-hidden shadow-xs bg-white">
            <div className={`${tableHeaderBg} px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide flex items-center space-x-1.5`}>
              <span>SEA-US OPTICAL POWER</span>
            </div>
            <table className="w-full text-xs text-left">
              <thead className={`${tableSubHeaderBg} font-bold text-[11px]`}>
                <tr>
                  <th className="py-1.5 px-2">Link</th>
                  <th className="py-1.5 px-2 text-right">TX (dBm)</th>
                  <th className="py-1.5 px-2 text-right">RX (dBm)</th>
                  <th className="py-1.5 px-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {optical.seaUsChannels.map((ch, idx) => (
                  <tr key={ch.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                    <td className="py-1.5 px-2 font-bold text-slate-800">{ch.name}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      <EditableSpan
                        value={ch.txPower}
                        path={`optical.seaUsChannels.${idx}.txPower`}
                        numeric
                      />
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      <EditableSpan
                        value={ch.rxPower}
                        path={`optical.seaUsChannels.${idx}.rxPower`}
                        numeric
                      />
                    </td>
                    <td className="py-1.5 px-2 text-center">{renderStatusBadge(ch.status, `optical.seaUsChannels.${idx}.status`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Table 2: IGG OPTICAL POWER */}
          <div className="border border-slate-200 rounded-lg overflow-hidden shadow-xs bg-white">
            <div className={`${tableHeaderBg} px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide flex items-center space-x-1.5`}>
              <span>IGG OPTICAL POWER</span>
            </div>
            <table className="w-full text-xs text-left">
              <thead className={`${tableSubHeaderBg} font-bold text-[11px]`}>
                <tr>
                  <th className="py-1.5 px-2">Link</th>
                  <th className="py-1.5 px-2 text-right">TX (dBm)</th>
                  <th className="py-1.5 px-2 text-right">RX (dBm)</th>
                  <th className="py-1.5 px-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {optical.iggChannels.map((ch, idx) => (
                  <tr key={ch.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                    <td className="py-1.5 px-2 font-bold text-slate-800">{ch.name}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      <EditableSpan
                        value={ch.txPower}
                        path={`optical.iggChannels.${idx}.txPower`}
                        numeric
                      />
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      <EditableSpan
                        value={ch.rxPower}
                        path={`optical.iggChannels.${idx}.rxPower`}
                        numeric
                      />
                    </td>
                    <td className="py-1.5 px-2 text-center">{renderStatusBadge(ch.status, `optical.iggChannels.${idx}.status`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Table 3: DWDM CIENA6500 PNK-MDO */}
          <div className="border border-slate-200 rounded-lg overflow-hidden shadow-xs bg-white">
            <div className={`${tableHeaderBg} px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide flex items-center space-x-1.5`}>
              <span>DWDM CIENA6500 PNK-MDO</span>
            </div>
            <table className="w-full text-xs text-left">
              <thead className={`${tableSubHeaderBg} font-bold text-[11px]`}>
                <tr>
                  <th className="py-1.5 px-2">Arah</th>
                  <th className="py-1.5 px-2 text-right">RX (dBm)</th>
                  <th className="py-1.5 px-2 text-right">TX (dBm)</th>
                  <th
                    className="py-1.5 px-2 text-right"
                    title={`Span loss = TX − RX (dB). Normal ≤ ${spanLossRule.warning.max ?? '−'} dB, critical > ${spanLossRule.critical.max ?? '−'} dB. Rujukan: ${spanLossRule.referenceName}`}
                  >
                    Span Loss (dB)
                  </th>
                  <th className="py-1.5 px-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                <tr className="bg-slate-100 text-[10px] font-extrabold text-slate-600">
                  <td colSpan={5} className="py-1 px-2">Line 1</td>
                </tr>
                {optical.dwdmChannels.slice(0, 2).map((ch, idx) => (
                  <tr key={ch.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                    <td className="py-1.5 px-2 font-bold text-slate-800">{ch.direction}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      <EditableSpan 
                        value={ch.rxPower}
                        path={`optical.dwdmChannels.${idx}.rxPower`}
                        numeric
                      />
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      <EditableSpan 
                        value={ch.txPower}
                        path={`optical.dwdmChannels.${idx}.txPower`}
                        numeric
                      />
                    </td>
                    <td className={`py-1.5 px-2 text-right font-mono font-bold tabular-nums ${spanLossClass(computeSpanLossDb(ch.txPower, ch.rxPower))}`}>
                      {(() => {
                        const loss = computeSpanLossDb(ch.txPower, ch.rxPower);
                        return <span title={spanLossTitle(loss)}>{loss !== null ? loss.toFixed(2) : '—'}</span>;
                      })()}
                    </td>
                    <td className="py-1.5 px-2 text-center">{renderStatusBadge(ch.status, `optical.dwdmChannels.${idx}.status`)}</td>
                  </tr>
                ))}

                <tr className="bg-slate-100 text-[10px] font-extrabold text-slate-600">
                  <td colSpan={5} className="py-1 px-2">Line 2</td>
                </tr>
                {optical.dwdmChannels.slice(2, 4).map((ch, idx) => (
                  <tr key={ch.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                    <td className="py-1.5 px-2 font-bold text-slate-800">{ch.direction}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      <EditableSpan 
                        value={ch.rxPower}
                        path={`optical.dwdmChannels.${idx + 2}.rxPower`}
                        numeric
                      />
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      <EditableSpan 
                        value={ch.txPower}
                        path={`optical.dwdmChannels.${idx + 2}.txPower`}
                        numeric
                      />
                    </td>
                    <td className={`py-1.5 px-2 text-right font-mono font-bold tabular-nums ${spanLossClass(computeSpanLossDb(ch.txPower, ch.rxPower))}`}>
                      {(() => {
                        const loss = computeSpanLossDb(ch.txPower, ch.rxPower);
                        return <span title={spanLossTitle(loss)}>{loss !== null ? loss.toFixed(2) : '—'}</span>;
                      })()}
                    </td>
                    <td className="py-1.5 px-2 text-center">{renderStatusBadge(ch.status, `optical.dwdmChannels.${idx + 2}.status`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Table 4: DWDM NOKIA MDO-MAMI */}
          <div className="border border-slate-200 rounded-lg overflow-hidden shadow-xs bg-white">
            <div className={`${tableHeaderBg} px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide flex items-center space-x-1.5`}>
              <span>DWDM NOKIA MDO-MAMI</span>
            </div>
            <table className="w-full text-xs text-left">
              <thead className={`${tableSubHeaderBg} font-bold text-[11px]`}>
                <tr>
                  <th className="py-1.5 px-2">Arah</th>
                  <th className="py-1.5 px-2 text-right">RX (dBm)</th>
                  <th className="py-1.5 px-2 text-right">TX (dBm)</th>
                  <th
                    className="py-1.5 px-2 text-right"
                    title={`Span loss = TX − RX (dB). Normal ≤ ${spanLossRule.warning.max ?? '−'} dB, critical > ${spanLossRule.critical.max ?? '−'} dB. Rujukan: ${spanLossRule.referenceName}`}
                  >
                    Span Loss (dB)
                  </th>
                  <th className="py-1.5 px-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                <tr className="bg-slate-100 text-[10px] font-extrabold text-slate-600">
                  <td colSpan={5} className="py-1 px-2">Line 1</td>
                </tr>
                {(optical.nokiaChannels || []).slice(0, 2).map((ch, idx) => (
                  <tr key={ch.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                    <td className="py-1.5 px-2 font-bold text-slate-800">{ch.direction}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      <EditableSpan 
                        value={ch.rxPower}
                        path={`optical.nokiaChannels.${idx}.rxPower`}
                        numeric
                      />
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      <EditableSpan 
                        value={ch.txPower}
                        path={`optical.nokiaChannels.${idx}.txPower`}
                        numeric
                      />
                    </td>
                    <td className={`py-1.5 px-2 text-right font-mono font-bold tabular-nums ${spanLossClass(computeSpanLossDb(ch.txPower, ch.rxPower))}`}>
                      {(() => {
                        const loss = computeSpanLossDb(ch.txPower, ch.rxPower);
                        return <span title={spanLossTitle(loss)}>{loss !== null ? loss.toFixed(2) : '—'}</span>;
                      })()}
                    </td>
                    <td className="py-1.5 px-2 text-center">{renderStatusBadge(ch.status, `optical.nokiaChannels.${idx}.status`)}</td>
                  </tr>
                ))}

                <tr className="bg-slate-100 text-[10px] font-extrabold text-slate-600">
                  <td colSpan={5} className="py-1 px-2">Line 2</td>
                </tr>
                {(optical.nokiaChannels || []).slice(2, 4).map((ch, idx) => (
                  <tr key={ch.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                    <td className="py-1.5 px-2 font-bold text-slate-800">{ch.direction}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      <EditableSpan 
                        value={ch.rxPower}
                        path={`optical.nokiaChannels.${idx + 2}.rxPower`}
                        numeric
                      />
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      <EditableSpan 
                        value={ch.txPower}
                        path={`optical.nokiaChannels.${idx + 2}.txPower`}
                        numeric
                      />
                    </td>
                    <td className={`py-1.5 px-2 text-right font-mono font-bold tabular-nums ${spanLossClass(computeSpanLossDb(ch.txPower, ch.rxPower))}`}>
                      {(() => {
                        const loss = computeSpanLossDb(ch.txPower, ch.rxPower);
                        return <span title={spanLossTitle(loss)}>{loss !== null ? loss.toFixed(2) : '—'}</span>;
                      })()}
                    </td>
                    <td className="py-1.5 px-2 text-center">{renderStatusBadge(ch.status, `optical.nokiaChannels.${idx + 2}.status`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

        </div>
      )}

      {/* ============================================================== */}
      {/* 5a. PFE PAIR: SEA-US & BIFROST berdampingan (2 kolom) agar tidak
          menyisakan kolom kosong di samping kartu yang lebih pendek. */}
      {/* ============================================================== */}
      {showPfe && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-3 items-start">
          
          {/* Block 1: PFE SEA-US */}
          <div className="border border-slate-200 rounded-lg overflow-hidden shadow-xs bg-white">
            <div className={`${tableHeaderBg} px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide flex items-center space-x-1.5`}>
              <span>PFE SEA-US</span>
            </div>
            <table className="w-full text-xs text-left">
              <thead className={`${tableSubHeaderBg} font-bold text-[11px]`}>
                <tr>
                  <th className="py-1.5 px-2">System</th>
                  <th className="py-1.5 px-2 text-right">Current (mA)</th>
                  <th className="py-1.5 px-2 text-right">Voltage (V)</th>
                  <th className="py-1.5 px-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                <tr className="bg-white font-bold">
                  <td className="py-1.5 px-2">Total</td>
                  <td className="py-1.5 px-2 text-right font-mono text-black tabular-nums">
                    <EditableSpan value={pfe.seaUsTotal.currentMa} path="pfe.seaUsTotal.currentMa" numeric />
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono text-black tabular-nums">
                    <EditableSpan value={pfe.seaUsTotal.voltageV} path="pfe.seaUsTotal.voltageV" numeric />
                  </td>
                  <td className="py-1.5 px-2 text-center">{renderStatusBadge(pfe.seaUsTotal.status, 'pfe.seaUsTotal.status')}</td>
                </tr>
              </tbody>
            </table>

            <table className="w-full text-xs text-left border-t border-slate-200">
              <thead className={`${tableSubHeaderBg} font-bold text-[11px]`}>
                <tr>
                  <th className="py-1.5 px-2">Converter</th>
                  <th className="py-1.5 px-2 text-right">Current (mA)</th>
                  <th className="py-1.5 px-2 text-right">Voltage (V)</th>
                  <th className="py-1.5 px-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {pfe.seaUsConverters.map((c, idx) => (
                  <tr key={c.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                    <td className="py-1.5 px-2 font-bold text-slate-800">{c.name}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      <EditableSpan value={c.currentMa} path={`pfe.seaUsConverters.${idx}.currentMa`} numeric />
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      <EditableSpan value={c.voltageV} path={`pfe.seaUsConverters.${idx}.voltageV`} numeric />
                    </td>
                    <td className="py-1.5 px-2 text-center">{renderStatusBadge(c.status, `pfe.seaUsConverters.${idx}.status`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Block 2: PFE BIFROST */}
          <div className="border border-slate-200 rounded-lg overflow-hidden shadow-xs bg-white">
            <div className={`${tableHeaderBg} px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide flex items-center space-x-1.5`}>
              <span>PFE BIFROST</span>
            </div>
            <table className="w-full text-xs text-left">
              <thead className={`${tableSubHeaderBg} font-bold text-[11px]`}>
                <tr>
                  <th className="py-1.5 px-2">Parameter</th>
                  <th className="py-1.5 px-2 text-right">PU1</th>
                  <th className="py-1.5 px-2 text-right">PU2</th>
                  <th className="py-1.5 px-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                <tr>
                  <td className="py-2 px-2 font-bold text-slate-800">Output Voltage (V)</td>
                  <td className="py-2 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                    <EditableSpan value={pfe.bifrost.outputVoltage.pu1} path="pfe.bifrost.outputVoltage.pu1" numeric />
                  </td>
                  <td className="py-2 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                    <EditableSpan value={pfe.bifrost.outputVoltage.pu2} path="pfe.bifrost.outputVoltage.pu2" numeric />
                  </td>
                  <td className="py-2 px-2 text-center">{renderStatusBadge(pfe.bifrost.outputVoltage.status, 'pfe.bifrost.outputVoltage.status')}</td>
                </tr>
                <tr className="bg-slate-50/50">
                  <td className="py-2 px-2 font-bold text-slate-800">Output Current (mA)</td>
                  <td className="py-2 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                    <EditableSpan value={pfe.bifrost.outputCurrent.pu1} path="pfe.bifrost.outputCurrent.pu1" numeric />
                  </td>
                  <td className="py-2 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                    <EditableSpan value={pfe.bifrost.outputCurrent.pu2} path="pfe.bifrost.outputCurrent.pu2" numeric />
                  </td>
                  <td className="py-2 px-2 text-center">{renderStatusBadge(pfe.bifrost.outputCurrent.status, 'pfe.bifrost.outputCurrent.status')}</td>
                </tr>
                <tr>
                  <td className="py-2 px-2 font-bold text-slate-800">PU Current (mA)</td>
                  <td className="py-2 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                    <EditableSpan value={pfe.bifrost.puCurrent.pu1} path="pfe.bifrost.puCurrent.pu1" numeric />
                  </td>
                  <td className="py-2 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                    <EditableSpan value={pfe.bifrost.puCurrent.pu2} path="pfe.bifrost.puCurrent.pu2" numeric />
                  </td>
                  <td className="py-2 px-2 text-center">{renderStatusBadge(pfe.bifrost.puCurrent.status, 'pfe.bifrost.puCurrent.status')}</td>
                </tr>
                <tr className="bg-slate-50/50">
                  <td className="py-2 px-2 font-bold text-slate-800">Battery Voltage (V)</td>
                  <td className="py-2 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                    <EditableSpan value={pfe.bifrost.batteryVoltage.pu1} path="pfe.bifrost.batteryVoltage.pu1" numeric />
                  </td>
                  <td className="py-2 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                    <EditableSpan value={pfe.bifrost.batteryVoltage.pu2} path="pfe.bifrost.batteryVoltage.pu2" numeric />
                  </td>
                  <td className="py-2 px-2 text-center">{renderStatusBadge(pfe.bifrost.batteryVoltage.status, 'pfe.bifrost.batteryVoltage.status')}</td>
                </tr>
              </tbody>
            </table>
          </div>

        </div>
      )}

      {/* ============================================================== */}
      {/* 5b. SITE CONDITION — band lebar penuh: kolom Lokasi & Unit cukup
          lebar sehingga tiap ruangan satu baris (tidak memanjang vertikal)
          dan tidak menyisakan area kosong di samping kartu PFE. */}
      {/* ============================================================== */}
      {showSite && (
        <div className="border border-slate-200 rounded-lg overflow-hidden shadow-xs bg-white mb-4">
          <div className={`${tableHeaderBg} px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide flex items-center justify-between`}>
            <span className="whitespace-nowrap">SITE CONDITION</span>
            <span
              title="ASHRAE TC 9.9 Recommended: 18–27°C"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
              ASHRAE 18–27°C
            </span>
          </div>
          {/* Di layar sempit tabel digulir horizontal agar kolom Status tidak
              terpotong (desktop & export tetap penuh tanpa scroll). */}
          <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-xs text-left">
            <thead className={`${tableSubHeaderBg} font-bold text-[11px]`}>
              <tr>
                <th className="py-1.5 px-2 whitespace-nowrap">Site</th>
                <th className="py-1.5 px-2 whitespace-nowrap">Lokasi / Ruangan</th>
                <th className="py-1.5 px-2">Unit AC (Working | Standby)</th>
                <th className="py-1.5 px-2 text-right w-[8%]">Suhu (°C)</th>
                <th className="py-1.5 px-2 text-center w-[8%]">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {/* Grouping DINAMIS per site group — baris ruangan tambahan dari
                  input operator (mis. "R. MMR") selalu ikut ter-render.
                  V2.1 PROJECTION MURNI (Master #9): HANYA baris ber-evidence
                  (ada nilai/status dilaporkan) yang dirender — baris template
                  kosong (NO_DATA) tidak muncul sebagai kartu kosong. */}
              {['CLS KAUDITAN', 'DC MDO CENTRUM', 'CLS MANADO - MINAHASA', 'SITE TIDAK DISEBUT'].map(group => {
                // Path edit HARUS memakai indeks array (bukan r.id):
                // handleUpdateField & applyManualEdits menelusuri array per indeks.
                const rows = siteCondition
                  .map((r, idx) => ({ r, idx }))
                  .filter(({ r }) =>
                    r.locationGroup === group &&
                    (r.temperatureC !== null || r.status === 'NOT_REPORTED')
                  );
                if (rows.length === 0) return null;
                return (
                  <React.Fragment key={group}>
                    {rows.map(({ r, idx }, rowIdx) => (
                      <tr key={r.id}>
                        {/* Label site di-gabung (rowSpan) — tidak lagi makan
                            baris penuh selebar tabel. */}
                        {rowIdx === 0 && (
                          <td
                            rowSpan={rows.length}
                            className="py-1 px-2 align-middle text-[10px] leading-tight font-extrabold uppercase tracking-wide whitespace-nowrap text-[#0f4c81] bg-slate-50 border-r border-slate-100"
                          >
                            {group}
                          </td>
                        )}
                        <td className="py-1 px-2 font-semibold text-slate-800 whitespace-nowrap">{r.roomName}</td>
                        {/* Unit AC/PAC editable saat edit mode (Requirement #10):
                            "PAC 1 | PAC 2", Working/Standby, dll. -> State -> Dashboard */}
                        <td className="py-1 px-2 text-slate-600 font-mono text-[11px] leading-snug">
                          <EditableSpan value={r.unitAc} path={`siteCondition.${idx}.unitAc`} placeholder="—" />
                        </td>
                        <td className="py-1 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                          <EditableSpan value={r.temperatureC} path={`siteCondition.${idx}.temperatureC`} numeric />
                        </td>
                        <td className="py-1 px-2 text-center">{renderStatusBadge(r.status, `siteCondition.${idx}.status`)}</td>
                      </tr>
                    ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 6. BMH & OSP SECURITY — panel lebar penuh: narasi panjang tetap
          terbaca tanpa memanjangkan kolom sempit 1/4. */}
      {/* ============================================================== */}
      {showSecurity && (
        <div className="border border-slate-200 rounded-lg overflow-hidden shadow-xs bg-white mb-3">
          <div className={`${tableHeaderBg} px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide flex items-center space-x-1.5`}>
            <Shield className="w-3.5 h-3.5" />
            <span>BMH & OSP SECURITY</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {/* V2.1 PROJECTION MURNI (Master #9): hanya item yang dilaporkan. */}
            {bmhSecurity.map((item, idx) =>
              item.status === 'NO_DATA' ? null : (
              <div key={item.id} className="px-3 py-2 border-b border-slate-100 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800 text-[11px] leading-tight">{item.itemName}</span>
                  <span className="shrink-0">{renderStatusBadge(item.status, `bmhSecurity.${idx}.status`)}</span>
                </div>
                <div className="mt-1 text-[10.5px] leading-snug text-slate-600 text-left">
                  <EditableSpan
                    value={item.statusText}
                    path={`bmhSecurity.${idx}.statusText`}
                    displayValue={(item.statusText || '')
                      .replace(/^(?:OK|🆗|✅|✔️|☑️)\s*[:\-–—]?\s*/iu, '')
                      .replace(/^\((.*)\)\.?$/, '$1')
                      .replace(/^./, m => m.toUpperCase())}
                    className="font-medium text-slate-600 text-[10.5px] leading-snug"
                  />
                </div>
              </div>
              )
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 7. BOTTOM ROW: BBM GENSET, ON DUTY, KESIMPULAN */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-6 items-start">
        
        {/* Block 1: BBM GENSET (Hanya jika dilaporkan) */}
        {showFuel && (
          <div className="border border-slate-200 rounded-lg overflow-hidden shadow-xs bg-white">
            <div className={`${tableHeaderBg} px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide flex items-center space-x-1.5`}>
              <Fuel className="w-3.5 h-3.5" />
              <span>BBM GENSET</span>
            </div>
            <table className="w-full text-xs text-left">
              <thead className={`${tableSubHeaderBg} font-bold text-[11px]`}>
                <tr>
                  <th className="py-1.5 px-2">Lokasi</th>
                  <th className="py-1.5 px-2 text-right">Daily Tank (L)</th>
                  <th className="py-1.5 px-2 text-right">Main Tank (L)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {/* V2.1 PROJECTION MURNI (Master #9): hanya genset yang benar-benar
                    dilaporkan; index asli dipertahankan agar path edit tetap valid. */}
                {bbmGenset.map((b, idx) =>
                  b.dailyTankLiters === null && b.mainTankLiters === null ? null : (
                  <tr key={b.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                    <td className="py-2 px-2 font-bold text-slate-800 text-[11px]">{b.locationName}</td>
                    <td className="py-2 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      <EditableSpan value={b.dailyTankLiters} path={`bbmGenset.${idx}.dailyTankLiters`} />
                    </td>
                    <td className="py-2 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      <EditableSpan value={b.mainTankLiters ? b.mainTankLiters.toLocaleString() : '—'} path={`bbmGenset.${idx}.mainTankLiters`} />
                    </td>
                  </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Block 2: ON DUTY TODAY */}
        {showDuty && (
          <div className="border border-slate-200 rounded-lg overflow-hidden shadow-xs bg-white">
            <div className={`${tableHeaderBg} px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide flex items-center space-x-1.5`}>
              <Users className="w-3.5 h-3.5" />
              <span>ON DUTY TODAY</span>
            </div>
            {/* NIT MANADO & PATROLI berdampingan (bukan bertumpuk) agar kartu
                tidak memanjang vertikal dan ruang kanan terpakai. */}
            <div className="p-3 bg-white text-xs">
              <div className="grid grid-cols-2 gap-x-3">
                <div className="min-w-0">
                  <span className="text-[11px] font-black uppercase text-[#0f4c81] block mb-1 pb-0.5 border-b border-slate-100">
                    NIT MANADO
                  </span>
                  <ol className="list-decimal list-inside space-y-0.5 text-[11px] text-slate-800 font-medium">
                    {onDuty.nitManado.length > 0 ? (
                      onDuty.nitManado.map((name, idx) => (
                        <li key={idx}>
                          <EditableSpan value={name} path={`onDuty.nitManado.${idx}`} />
                        </li>
                      ))
                    ) : (
                      <span className="text-slate-400 italic">Belum ada data petugas</span>
                    )}
                  </ol>
                </div>

                <div className="min-w-0">
                  <span className="text-[11px] font-black uppercase text-[#0f4c81] block mb-1 pb-0.5 border-b border-slate-100">
                    PATROLI
                  </span>
                  <ol className="list-decimal list-inside space-y-0.5 text-[11px] text-slate-800 font-medium">
                    {onDuty.patroli.length > 0 ? (
                      onDuty.patroli.map((name, idx) => (
                        <li key={idx}>
                          <EditableSpan value={name} path={`onDuty.patroli.${idx}`} />
                        </li>
                      ))
                    ) : (
                      <span className="text-slate-400 italic">Belum ada data petugas</span>
                    )}
                  </ol>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Block 4: KESIMPULAN & NEXT FOCUS (Selalu tampil adaptif) */}
        <div className="border border-slate-200 rounded-lg overflow-hidden shadow-xs flex flex-col bg-white">
          <div className={`${tableHeaderBg} px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide flex items-center space-x-1.5`}>
            <CheckSquare className="w-3.5 h-3.5" />
            <span>KESIMPULAN & NEXT FOCUS</span>
          </div>
          <div className="p-3 bg-white text-xs flex-1 flex flex-col justify-between space-y-3">
            <div>
              <span className="text-[11px] font-black uppercase text-[#0f4c81] flex items-center space-x-1 mb-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>KESIMPULAN</span>
              </span>
              <ul className="space-y-1.5 text-[11px] text-slate-700 leading-relaxed">
                {conclusion.map((c, idx) => (
                  <li key={idx} className="flex items-start space-x-1.5">
                    <span className="text-emerald-500 font-bold shrink-0">✓</span>
                    <span><EditableSpan value={c} path={`conclusion.${idx}`} /></span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <span className="text-[11px] font-black uppercase text-[#0f4c81] flex items-center space-x-1 mb-1.5">
                <Target className="w-3.5 h-3.5 text-sky-600" />
                <span>NEXT FOKUS</span>
              </span>
              {/* IMPROVEMENT 2 (Req #13): editorial compact — nomor 01/02/03 +
                  judul action + deskripsi. Isi tetap dari semantic analysis. */}
              <ol className="space-y-2">
                {nextFocus.map((f, idx) => {
                  const parts = deriveActionParts(f);
                  return (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-[10px] font-mono font-black text-[#0f4c81] bg-sky-50 border border-sky-200 rounded px-1.5 py-0.5 mt-0.5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[10px] font-black uppercase tracking-wide text-[#0f4c81] leading-tight">
                          {parts.title}
                        </div>
                        <div className="text-[11px] text-slate-600 leading-snug">
                          <EditableSpan value={f} path={`nextFocus.${idx}`} />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </div>

      </div>


      {/* ============================================================== */}
      {/* DYNAMIC SECTIONS (DUSE) — generic renderer, data-driven */}
      {/* ============================================================== */}
      {Array.isArray(dynamicSections) && dynamicSections.length > 0 && (
        <div className="space-y-3 mb-4">
          {dynamicSections.map((section: any, sIdx: number) => {
            const sectionTitle = section?.title || section?.originalTitle || section?.normalizedTitle || `Section ${sIdx + 1}`;
            const items = Array.isArray(section?.items) ? section.items : [];
            const subs = Array.isArray(section?.subsections) ? section.subsections : [];
            const renderItems = (its: any[]) => (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {its.map((it: any, i: number) => {
                  const label = it?.label || it?.originalLabel || it?.normalizedLabel || `Item ${i + 1}`;
                  const value = it?.value ?? it?.extractedValue ?? it?.normalizedValue;
                  const unit = it?.unit;
                  const status = it?.reviewStatus || it?.validationStatus;
                  return (
                    <div key={it?.id || it?.itemId || i} className="border border-slate-200 rounded-lg px-2.5 py-2 bg-white shadow-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">{label}</span>
                        {status && status !== 'VALID' && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border bg-amber-50 text-amber-700 border-amber-200">{status}</span>
                        )}
                      </div>
                      <div className="mt-1 text-sm font-mono font-bold text-[#0f4c81] tabular-nums">
                        {value === null || value === undefined || value === '' ? '—' : `${value}${unit ? ` ${unit}` : ''}`}
                      </div>
                      {it?.sourceText && (
                        <div className="mt-1 text-[9px] text-slate-400 italic truncate" title={it.sourceText}>“{it.sourceText}”</div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
            const renderSection = (sec: any, depth: number): React.ReactNode => {
              const t = sec?.title || sec?.originalTitle || sec?.normalizedTitle || 'Section';
              const its = Array.isArray(sec?.items) ? sec.items : [];
              const children = Array.isArray(sec?.subsections) ? sec.subsections : [];
              return (
                <div key={sec?.id || sec?.sectionId || t} className={`border border-slate-200 rounded-lg overflow-hidden shadow-xs bg-white ${depth > 0 ? 'ml-3 border-l-4 border-l-sky-200' : ''}`}>
                  <div className={`${tableHeaderBg} px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide flex items-center justify-between`}>
                    <span>{t}</span>
                    {sec?.location && <span className="text-[10px] font-normal normal-case opacity-80">{sec.location}</span>}
                  </div>
                  <div className="p-3 space-y-2">
                    {sec?.description && <p className="text-[11px] text-slate-600">{sec.description}</p>}
                    {its.length > 0 && renderItems(its)}
                    {Array.isArray(sec?.observations) && sec.observations.length > 0 && (
                      <ul className="list-disc pl-4 text-[11px] text-slate-700 space-y-0.5">
                        {sec.observations.map((o: string, i: number) => <li key={i}>{o}</li>)}
                      </ul>
                    )}
                    {Array.isArray(sec?.unresolvedFields) && sec.unresolvedFields.length > 0 && (
                      <div className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                        Unresolved: {sec.unresolvedFields.join(', ')}
                      </div>
                    )}
                    {children.length > 0 && (
                      <div className="space-y-2 mt-2">
                        {children.map((c: any) => renderSection(c, depth + 1))}
                      </div>
                    )}
                  </div>
                </div>
              );
            };
            return renderSection(section, 0);
          })}
        </div>
      )}

      {/* ============================================================== */}
      {/* 7. FOOTER RESMI (Sesuai Contoh 1 Dashboard.jpeg) */}
      {/* ============================================================== */}
      <footer className="border-t border-slate-200 pt-3 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-500 gap-2">
        <div className="font-bold text-[#0f4c81] tracking-wide flex items-center gap-2">
          <span>Network for a Brighter Indonesia</span>
          <span className="text-[10px] font-mono font-bold text-slate-500 no-underline">v{APP_VERSION}</span>
        </div>
        {/* flex-wrap + text-center: banner 4 kata (~400px) melebihi 375px —
            tanpa wrap menyebabkan overflow horizontal di mobile. */}
        <div className="text-[10px] tracking-widest font-extrabold text-slate-500 uppercase flex flex-wrap items-center justify-center space-x-2 max-w-full">
          <span>INTEGRITY</span>
          <span>·</span>
          <span>COLLABORATION</span>
          <span>·</span>
          <span>EXCELLENCE</span>
          <span>·</span>
          <span>SUSTAINABILITY</span>
        </div>
        <div className="text-right shrink-0">
          <span className="italic font-serif text-sm font-bold text-[#0f4c81]">Manado</span>
          <span className="text-[10px] font-extrabold uppercase text-slate-500 block -mt-1">NORTH SULAWESI</span>
        </div>
      </footer>

    </div>
  );
};
