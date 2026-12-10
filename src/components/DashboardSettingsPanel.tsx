/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Dashboard Settings Panel (Requirement #7, #9, #10, #12, #14)
 *
 * Panel modular (dropdown expand) berisi:
 * - FONT SIZE : per kategori teks (title, section, body, label, value, table, footer, status)
 * - THRESHOLD : parameter/site/room + normal-warning-critical band (disimpan via thresholdEngine)
 * - BACKGROUND: upload gambar + opacity + reset (readability teks dijaga)
 * - LOGO      : DIHAPUS — logo kini asset statis terkontrol (bukan pengaturan)
 *
 * Panel tidak mengubah struktur dashboard — hanya memodifikasi styling/nilai
 * lewat callback ke App.tsx.
 */

import React, { useState } from 'react';
import {
  Sliders, ChevronDown, ChevronUp, Type, Target, Image as ImageIcon, Upload,
  RotateCcw
} from 'lucide-react';
import {
  DashboardFontSizeConfig,
  DEFAULT_FONT_SIZES,
  CustomBackground,
  FontCategory
} from '../schema/types';
import {
  getUserThresholdOverrides,
  setUserThresholdOverride,
  removeUserThresholdOverride,
  UserThresholdOverride
} from '../parser/rules/thresholdEngine';
import { getSiteSelectOptions } from '../parser/vocabulary/siteRegistry';

const FONT_LABELS: Record<FontCategory, string> = {
  title: 'Judul Utama',
  sectionTitle: 'Judul Section',
  body: 'Body Text',
  label: 'Label',
  value: 'Value Angka',
  table: 'Tabel',
  footer: 'Footer',
  status: 'Status Text'
};

const FONT_MIN = 8;
const FONT_MAX = 36;

interface SettingsPanelProps {
  fontSizes: DashboardFontSizeConfig;
  onFontSizesChange: (cfg: DashboardFontSizeConfig) => void;
  customBackground: CustomBackground | null;
  onCustomBackgroundChange: (bg: CustomBackground | null) => void;
  /** IMPROVEMENT 2 (Req #9): threshold berubah -> status dashboard dihitung ulang. */
  onThresholdsChanged?: () => void;
}

type Tab = 'font' | 'threshold' | 'background';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export const DashboardSettingsPanel: React.FC<SettingsPanelProps> = ({
  fontSizes,
  onFontSizesChange,
  customBackground,
  onCustomBackgroundChange,
  onThresholdsChanged
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('font');

  // --- Threshold editor state ---
  // V27 (Req #13): scope PFE/OPTICAL TETAP per sistem (tidak dipilih user):
  //   RX_POWER / TX_POWER / PFE_CURRENT -> CLS KAUDITAN (sistem SEA-US)
  //   PFE BIFROST (BIFROST_CURRENT)     -> CLS MANADO-MINAHASA
  // FUEL_LITERS dihapus dari UI (bukan konfigurasi threshold operator).
  const [thParam, setThParam] = useState<'TEMPERATURE' | 'RX_POWER' | 'TX_POWER' | 'PFE_CURRENT' | 'BIFROST_CURRENT' | 'SPAN_LOSS'>('TEMPERATURE');
  const [thSite, setThSite] = useState(''); // CanonicalSiteId | '' (semua) — hanya utk TEMPERATURE
  const [thWarnMin, setThWarnMin] = useState<number | ''>('');
  const [thWarnMax, setThWarnMax] = useState<number | ''>('');
  const [thCritMin, setThCritMin] = useState<number | ''>('');
  const [thCritMax, setThCritMax] = useState<number | ''>('');
  const [overrides, setOverrides] = useState<UserThresholdOverride[]>(() => getUserThresholdOverrides());

  const setFont = (cat: FontCategory, px: number) => {
    onFontSizesChange({ ...fontSizes, [cat]: Math.max(FONT_MIN, Math.min(FONT_MAX, px)) });
  };

  const saveThreshold = () => {
    setUserThresholdOverride({
      parameter: thParam,
      // V27 (Req #13): site hanya relevan untuk TEMPERATURE; parameter lain punya
      // scope tetap (SEA-US = Kauditan, BIFROST = Manado-Minahasa) di engine.
      site: thParam === 'TEMPERATURE' ? (thSite.trim() || undefined) : undefined,
      warning: { min: thWarnMin === '' ? null : Number(thWarnMin), max: thWarnMax === '' ? null : Number(thWarnMax) },
      critical: { min: thCritMin === '' ? null : Number(thCritMin), max: thCritMax === '' ? null : Number(thCritMax) }
    });
    setOverrides(getUserThresholdOverrides());
    // IMPROVEMENT 2 (Req #9): threshold reaktif — status ikut berubah otomatis
    onThresholdsChanged?.();
  };

  const resetToAuto = (params: string[]) => {
    params.forEach(p => removeUserThresholdOverride(p));
    setOverrides(getUserThresholdOverrides());
    onThresholdsChanged?.();
  };

  /** AUTO (ikut default/override engine) vs CUSTOM (ada override user). */
  const hasOverride = (param: string) => overrides.some(o => o.parameter === param);

  const handleBgUpload = async (file: File | undefined) => {
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    onCustomBackgroundChange({ dataUrl, opacity: 12, size: 'cover' });
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl mb-4 shadow-xs print:hidden">
      <button
        onClick={() => setIsOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 rounded-xl transition"
      >
        <span className="flex items-center space-x-2">
          <Sliders className="w-4 h-4 text-[#0f4c81]" />
          <span>PENGATURAN DASHBOARD (FONT, THRESHOLD, BACKGROUND)</span>
        </span>
        {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>

      {isOpen && (
        <div className="px-4 pb-4 border-t border-slate-100 pt-3">
          {/* Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 mb-4">
            {            ([
              ['font', 'Font Size', <Type key="f" className="w-3.5 h-3.5" />],
              ['threshold', 'Threshold', <Target key="t" className="w-3.5 h-3.5" />],
              ['background', 'Background', <ImageIcon key="b" className="w-3.5 h-3.5" />]
            ] as Array<[Tab, string, React.ReactNode]>).map(([id, label, icon]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 border transition ${
                  tab === id
                    ? 'bg-[#0f4c81] text-white border-[#0f4c81]'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {icon}
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* ============ TAB: LOGO DIHAPUS (Requirement #1) ============
              Logo kini asset statis terkontrol (src/assets/telin-logo.png).
              Tidak ada UI upload/change/setting logo. */}

          {/* ============ TAB: FONT SIZE ============ */}
          {tab === 'font' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(Object.keys(FONT_LABELS) as FontCategory[]).map(cat => (
                <div key={cat} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-bold text-slate-700">{FONT_LABELS[cat]}</span>
                    <span className="text-[11px] font-mono font-bold text-[#0f4c81]">{fontSizes[cat]}px</span>
                  </div>
                  <input
                    type="range"
                    min={FONT_MIN}
                    max={FONT_MAX}
                    value={fontSizes[cat]}
                    onChange={e => setFont(cat, parseInt(e.target.value, 10))}
                    className="w-full accent-[#0f4c81]"
                  />
                </div>
              ))}
              <div className="col-span-2 sm:col-span-4 flex items-center justify-between">
                <span className="text-[11px] text-slate-500">
                  Font diterapkan konsisten ke dashboard, tabel, diagram, label, dan seluruh jalur export.
                </span>
                <button
                  onClick={() => onFontSizesChange({ ...DEFAULT_FONT_SIZES })}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded-md text-[11px] font-bold text-slate-600 flex items-center space-x-1 transition"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Font</span>
                </button>
              </div>
            </div>
          )}

          {/* ============ TAB: THRESHOLD ============ */}
          {tab === 'threshold' && (
            <div className="space-y-3">
              <div className="bg-sky-50 border border-sky-200 rounded-lg p-2.5 text-[11px] text-sky-900">
                Default optik operator: <b>-40 s/d +24 dBm</b>. Span loss DWDM: normal <b>≤ 24 dB</b>,
                critical <b>&gt; 25 dB</b> (Cisco NCS 1010/1014 Span Loss; target span 20-24 dB).
                Default lain mengikuti standar (ASHRAE TC 9.9, OEM PFE). Scope threshold tetap per sistem:
                <b> SEA-US/PFE/Optik → CLS Kauditan</b>, <b>BIFROST → CLS Manado-Minahasa</b>.
              </div>

              {/* IMPROVEMENT 2 (Req #9): konsep AUTO / CUSTOM / RESET TO AUTO */}
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span
                  className={`px-2 py-1 rounded-md font-black border ${
                    hasOverride(thParam)
                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {thParam}: {hasOverride(thParam) ? 'CUSTOM' : 'AUTO'}
                </span>
                <button
                  onClick={() => resetToAuto([thParam])}
                  disabled={!hasOverride(thParam)}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 rounded-md font-bold border border-slate-200 transition"
                  title="Hapus override parameter ini — status kembali dievaluasi otomatis dari default"
                >
                  RESET TO AUTO
                </button>
                <button
                  onClick={() => resetToAuto(['TEMPERATURE', 'RX_POWER', 'TX_POWER', 'PFE_CURRENT', 'BIFROST_CURRENT', 'SPAN_LOSS'])}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-bold border border-slate-200 transition"
                  title="Hapus seluruh override (semua parameter kembali AUTO)"
                >
                  Reset Semua
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                <select
                  value={thParam}
                  onChange={e => setThParam(e.target.value as typeof thParam)}
                  className="bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <option value="TEMPERATURE">Temperature (°C)</option>
                  <option value="RX_POWER">RX Optical (dBm) — CLS Kauditan</option>
                  <option value="TX_POWER">TX Optical (dBm) — CLS Kauditan</option>
                  <option value="PFE_CURRENT">PFE SEA-US Current (mA) — CLS Kauditan</option>
                  <option value="BIFROST_CURRENT">PFE BIFROST Current (mA) — CLS Manado-Minahasa</option>
                  <option value="SPAN_LOSS">Span Loss DWDM (dB) — semua link</option>
                </select>
                {/* V27 (Req #13): selector site hanya untuk TEMPERATURE. Scope PFE
                    dan optik sudah tetap per sistem — tidak perlu dipilih user.
                    Field "Ruangan (kosong = semua)" dihapus (tidak diperlukan). */}
                {thParam === 'TEMPERATURE' ? (
                  <select
                    value={thSite}
                    onChange={e => setThSite(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5 text-xs font-semibold text-slate-700"
                    title="Pilih site canonical"
                  >
                    {getSiteSelectOptions(true).map(opt => (
                      <option key={opt.value} value={opt.value === 'ALL' ? '' : opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div
                    className="bg-slate-100 border border-slate-200 rounded-md px-2 py-1.5 text-xs font-semibold text-slate-600 flex items-center"
                    title="Scope threshold sudah tetap per sistem"
                  >
                    {thParam === 'BIFROST_CURRENT'
                      ? 'Scope: CLS Manado-Minahasa'
                      : thParam === 'SPAN_LOSS'
                      ? 'Scope: DWDM 6500 (semua link)'
                      : 'Scope: CLS Kauditan'}
                  </div>
                )}
                <input
                  type="number"
                  value={thWarnMin}
                  onChange={e => setThWarnMin(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="Warning min"
                  className="bg-amber-50 border border-amber-200 rounded-md px-2 py-1.5 text-xs"
                />
                <input
                  type="number"
                  value={thWarnMax}
                  onChange={e => setThWarnMax(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="Warning max"
                  className="bg-amber-50 border border-amber-200 rounded-md px-2 py-1.5 text-xs"
                />
                <div className="flex items-center space-x-1">
                  <button
                    onClick={saveThreshold}
                    className="px-3 py-1.5 bg-[#0f4c81] text-white rounded-md text-xs font-bold hover:bg-[#0c3c66] transition"
                  >
                    Simpan (CUSTOM)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  type="number"
                  value={thCritMin}
                  onChange={e => setThCritMin(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="Critical min"
                  className="bg-rose-50 border border-rose-200 rounded-md px-2 py-1.5 text-xs"
                />
                <input
                  type="number"
                  value={thCritMax}
                  onChange={e => setThCritMax(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="Critical max"
                  className="bg-rose-50 border border-rose-200 rounded-md px-2 py-1.5 text-xs"
                />
              </div>

              {/* V27 (Req #11): daftar "Override Aktif" dihapus dari UI. */}
            </div>
          )}

          {/* ============ TAB: BACKGROUND ============ */}
          {/* (tab background tetap; logo sudah tidak ada di daftar tab) */}
          {tab === 'background' && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-wrap">
              <label className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 flex items-center space-x-1.5 cursor-pointer transition">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Background</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={e => handleBgUpload(e.target.files?.[0])}
                />
              </label>

              {customBackground && (
                <>
                  <div className="flex items-center space-x-2">
                    <span className="text-[11px] font-semibold text-slate-600">Opacity teks layer:</span>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      value={customBackground.opacity}
                      onChange={e =>
                        onCustomBackgroundChange({ ...customBackground, opacity: Number(e.target.value) })
                      }
                      className="accent-[#0f4c81] w-36"
                    />
                    <span className="text-[11px] font-mono text-slate-600">{customBackground.opacity}%</span>
                  </div>
                  <button
                    onClick={() => onCustomBackgroundChange(null)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-rose-50 text-rose-700 rounded-lg text-xs font-bold border border-slate-200 flex items-center space-x-1 transition"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Background</span>
                  </button>
                </>
              )}

              <span className="text-[11px] text-slate-500">
                Opacity rendah dijaga otomatis agar teks dashboard tetap terbaca.
              </span>
            </div>
          )}

          {/* Tab Logo DIHAPUS: logo = asset statis terkontrol (Requirement #1) */}
        </div>
      )}
    </div>
  );
};
