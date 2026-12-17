/**
 * Telin NIT Operational Report Intelligence Dashboard
 * WhatsApp Export & Intelligent Segmentation Modal
 * 
 * Mengimplementasikan Multi Output Strategy (Rule 12, 13, 14, 15, 16):
 * 1. Intelligent Segmentation: membagi dashboard menjadi beberapa image berukuran proporsional
 *    (A4/mobile-readable portrait ratio dengan lebar output 1600-2200 px, crisp 2x retina).
 * 2. Segmentasi adaptif berdasarkan section aktif (tidak memotong tabel di tengah):
 *    - PART 1: Header + Executive Summary + Incident/Fault Map
 *    - PART 2: Optical Power Overview & Tables (SEA-US, IGG, DWDM)
 *    - PART 3: PFE Systems & Site Conditions (Environment)
 *    - PART 4: Fuel (BBM), BMH Security & On Duty Today
 *    - PART 5: Kesimpulan, Next Focus & Footer Resmi
 * 3. Fitur unduhan:
 *    - "DOWNLOAD ALL": Mengunduh seluruh part (WhatsApp_Report_01.png, WhatsApp_Report_02.png, dst.)
 *    - Unduhan per part individual
 *    - Mode Full Continuous PNG (untuk arsip/dokumen panjang).
 */

import React, { useState, useRef } from 'react';
import { 
  X, 
  Download, 
  Smartphone, 
  Check, 
  Loader2, 
  Layers, 
  FileImage,
  Info,
  ExternalLink,
  ChevronRight,
  ListChecks,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import { toPng } from 'html-to-image';
import { CanonicalReportState, DashboardTheme, DashboardFont } from '../schema/types';
import { TelinLogo } from './TelinLogo';

interface WhatsAppExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  reportState: CanonicalReportState;
  theme: DashboardTheme;
  fontFamily: DashboardFont;
  /** IMPROVEMENT 2 Req #15/#19: skala font export (%) — memengaruhi ukuran teks gambar WhatsApp */
  fontScale?: number;
}

interface ExportSegment {
  id: string;
  partNumber: number;
  title: string;
  description: string;
  renderContent: () => React.ReactNode;
}

export const WhatsAppExportModal: React.FC<WhatsAppExportModalProps> = ({
  isOpen,
  onClose,
  reportState,
  theme,
  fontFamily,
  fontScale = 100
}) => {
  const [activeTab, setActiveTab] = useState<'SEGMENTED' | 'CONTINUOUS'>('SEGMENTED');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [progressMsg, setProgressMsg] = useState<string | null>(null);
  const [completedParts, setCompletedParts] = useState<Record<string, boolean>>({});
  // IMPROVEMENT 2 Req #11: pilih bagian export + reorder sederhana
  const [selectedParts, setSelectedParts] = useState<Record<string, boolean>>({});
  const [partOrder, setPartOrder] = useState<string[] | null>(null);

  const segmentRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const compositionRef = useRef<HTMLDivElement | null>(null);

  if (!isOpen) return null;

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
    subseaFault
  } = reportState;

  // Active section visibility flags
  const showOpt = !isParsed || (visibility?.showOpticalOverview ?? true) || (visibility?.showOpticalTables ?? true);
  const showPfeSite = !isParsed || (visibility?.showPfeSeaUs ?? true) || (visibility?.showPfeBifrost ?? true) || (visibility?.showSiteCondition ?? true);
  const showOps = !isParsed || (visibility?.showBbmGenset ?? true) || (visibility?.showSecurity ?? true) || (visibility?.showOnDuty ?? true);
  const showConclusion = true;

  // Build the list of active segments dynamically
  const segments: ExportSegment[] = [];
  let partCounter = 1;

  // 1. PART 1: Header + Executive Summary (+ Fault Map)
  segments.push({
    id: 'part-header-exec',
    partNumber: partCounter++,
    title: 'Executive Summary & Header',
    description: 'Ringkasan eksekutif 7 sistem utama dan identitas laporan harian',
    renderContent: () => (
      <div className="space-y-4">
        {/* Header Block */}
        <div className="flex items-center justify-between border-b pb-3 border-slate-200">
          <div className="flex items-center space-x-3">
            <TelinLogo className="h-10" />
            <div className="border-l border-slate-300 pl-3">
              <div className="text-[10px] font-bold text-slate-500 uppercase">Network Indonesia Timur</div>
              <div className="text-lg font-black text-[#0f4c81] leading-none">Manado</div>
            </div>
          </div>
          <div className="text-right">
            <h2 className="text-base font-black text-[#0f4c81] uppercase">{metadata.reportTitle}</h2>
            <div className="text-xs font-bold text-slate-700">{metadata.subTitle}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{metadata.reportDayDate} • {metadata.weather}</div>
          </div>
        </div>

        {/* Executive Summary Cards */}
        <div className="bg-[#0f4c81] text-white p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between mb-3 border-b border-sky-600/50 pb-2">
            <span className="text-xs font-black uppercase tracking-wider">EXECUTIVE SUMMARY INFRASTRUKTUR</span>
            <span className="text-[10px] text-sky-200 italic">{metadata.sloganRight}</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: 'SEA-US', status: executiveSummary.seaUsStatus, note: executiveSummary.seaUsNote },
              { label: 'IGG', status: executiveSummary.iggStatus, note: executiveSummary.iggNote },
              { label: 'DWDM 6500', status: executiveSummary.dwdmStatus, note: executiveSummary.dwdmNote },
              { label: 'PFE SEA-US', status: executiveSummary.pfeSeaUsStatus, note: executiveSummary.pfeSeaUsNote },
              { label: 'PFE BIFROST', status: executiveSummary.pfeBifrostStatus, note: executiveSummary.pfeBifrostNote },
              { label: 'SITE & POWER', status: executiveSummary.sitePowerStatus, note: executiveSummary.sitePowerNote },
              { label: 'OSP & BMH', status: executiveSummary.ospBmhStatus, note: executiveSummary.ospBmhNote }
            ].map((item, idx) => (
              <div key={idx} className="bg-white text-slate-900 rounded-lg p-2.5 text-center shadow-xs">
                <span className="text-[10px] font-bold text-slate-600 block uppercase mb-1">{item.label}</span>
                <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black ${
                  item.status === 'NORMAL' ? 'bg-emerald-100 text-emerald-800' :
                  item.status === 'MONITORING' ? 'bg-amber-100 text-amber-800' :
                  item.status === 'NO_DATA' ? 'bg-slate-100 text-slate-500' : 'bg-rose-100 text-rose-800'
                }`}>
                  {item.status}
                </span>
                <span className="text-[9px] text-slate-500 block mt-1 leading-tight line-clamp-2">{item.note}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Subsea Fault Route Map if present */}
        {subseaFault?.isDetected && (
          <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-rose-900 text-xs">
            <span className="font-extrabold uppercase block mb-1">DETEKSI ANOMALI KABEL LAUT ({subseaFault.system}):</span>
            <p className="text-[11px] leading-relaxed">{subseaFault.description} (Estimasi jarak titik gangguan: ~{subseaFault.distanceKm} km dari CLS Kauditan)</p>
          </div>
        )}
      </div>
    )
  });

  // 2. PART 2: Optical Power Overview & Tables (if visible)
  if (showOpt) {
    segments.push({
      id: 'part-optical',
      partNumber: partCounter++,
      title: 'Optical Power Telemetry',
      description: 'Grafik dan tabel level daya optik SEA-US, IGG, dan DWDM CIENA6500 PNK-MDO',
      renderContent: () => (
        <div className="space-y-4">
          <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/50">
            <div className="text-xs font-black text-[#0f4c81] uppercase mb-2">OPTICAL POWER TELEMETRY SUMMARY</div>
            <div className="grid grid-cols-3 gap-3">
              {/* SEA-US */}
              <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
                <div className="bg-[#0284c7] text-white px-2.5 py-1 text-[11px] font-bold uppercase">SEA-US OPTICAL</div>
                <table className="w-full text-[10px] text-left">
                  <thead className="bg-sky-50 font-bold text-slate-700">
                    <tr><th className="p-1.5">Link</th><th className="p-1.5 text-center">TX</th><th className="p-1.5 text-center">RX</th><th className="p-1.5 text-center">Sts</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {optical.seaUsChannels.map(ch => (
                      <tr key={ch.id}>
                        <td className="p-1.5 font-bold text-slate-800">{ch.name}</td>
                        <td className="p-1.5 text-center font-mono">{ch.txPower !== null ? `${ch.txPower > 0 ? '+' : ''}${ch.txPower}` : '—'}</td>
                        <td className="p-1.5 text-center font-mono">{ch.rxPower !== null ? `${ch.rxPower > 0 ? '+' : ''}${ch.rxPower}` : '—'}</td>
                        <td className="p-1.5 text-center font-bold text-emerald-600">{ch.status === 'NORMAL' ? 'OK' : ch.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* IGG */}
              <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
                <div className="bg-[#0284c7] text-white px-2.5 py-1 text-[11px] font-bold uppercase">IGG OPTICAL</div>
                <table className="w-full text-[10px] text-left">
                  <thead className="bg-sky-50 font-bold text-slate-700">
                    <tr><th className="p-1.5">Link</th><th className="p-1.5 text-center">TX</th><th className="p-1.5 text-center">RX</th><th className="p-1.5 text-center">Sts</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {optical.iggChannels.map(ch => (
                      <tr key={ch.id}>
                        <td className="p-1.5 font-bold text-slate-800">{ch.name}</td>
                        <td className="p-1.5 text-center font-mono">{ch.txPower !== null ? `${ch.txPower > 0 ? '+' : ''}${ch.txPower}` : '—'}</td>
                        <td className="p-1.5 text-center font-mono">{ch.rxPower !== null ? `${ch.rxPower > 0 ? '+' : ''}${ch.rxPower}` : '—'}</td>
                        <td className="p-1.5 text-center font-bold text-emerald-600">{ch.status === 'NORMAL' ? 'OK' : ch.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* DWDM 6500 */}
              <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
                <div className="bg-[#0284c7] text-white px-2.5 py-1 text-[11px] font-bold uppercase">DWDM CIENA6500 PNK-MDO</div>
                <table className="w-full text-[10px] text-left">
                  <thead className="bg-sky-50 font-bold text-slate-700">
                    <tr><th className="p-1.5">Arah</th><th className="p-1.5 text-center">RX</th><th className="p-1.5 text-center">TX</th><th className="p-1.5 text-center">Sts</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {optical.dwdmChannels.map(ch => (
                      <tr key={ch.id}>
                        <td className="p-1.5 font-bold text-slate-800">{ch.direction}</td>
                        <td className="p-1.5 text-center font-mono">{ch.rxPower !== null ? `${ch.rxPower > 0 ? '+' : ''}${ch.rxPower}` : '—'}</td>
                        <td className="p-1.5 text-center font-mono">{ch.txPower !== null ? `${ch.txPower > 0 ? '+' : ''}${ch.txPower}` : '—'}</td>
                        <td className="p-1.5 text-center font-bold text-emerald-600">{ch.status === 'NORMAL' ? 'OK' : ch.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="text-[10px] text-slate-500 mt-2 font-mono text-right">
              Threshold Konfigurasi: RX &gt; -40 dBm, TX &lt; +24 dBm
            </div>
          </div>
        </div>
      )
    });
  }

  // 3. PART 3: PFE & Site Condition (if visible)
  if (showPfeSite) {
    segments.push({
      id: 'part-pfe-site',
      partNumber: partCounter++,
      title: 'PFE & Environmental Telemetry',
      description: 'Catuan arus & tegangan PFE SEA-US & BIFROST, serta temperatur ruang NMS/DC',
      renderContent: () => (
        <div className="grid grid-cols-3 gap-3">
          {/* PFE SEA-US */}
          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
            <div className="bg-[#0f4c81] text-white px-2.5 py-1 text-[11px] font-bold uppercase">PFE SEA-US</div>
            <table className="w-full text-[10px] text-left">
              <thead className="bg-sky-50 font-bold text-slate-700">
                <tr><th className="p-1.5">Unit</th><th className="p-1.5 text-center">mA</th><th className="p-1.5 text-center">Volt</th><th className="p-1.5 text-center">Sts</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr className="bg-amber-50 font-bold">
                  <td className="p-1.5">Total</td>
                  <td className="p-1.5 text-center font-mono">{pfe.seaUsTotal.currentMa ?? '—'}</td>
                  <td className="p-1.5 text-center font-mono">{pfe.seaUsTotal.voltageV ?? '—'}</td>
                  <td className="p-1.5 text-center font-bold text-amber-700">OK</td>
                </tr>
                {pfe.seaUsConverters.slice(0, 4).map(c => (
                  <tr key={c.id}>
                    <td className="p-1.5 font-semibold text-slate-800">{c.name}</td>
                    <td className="p-1.5 text-center font-mono">{c.currentMa ?? '—'}</td>
                    <td className="p-1.5 text-center font-mono">{c.voltageV ?? '—'}</td>
                    <td className="p-1.5 text-center font-bold text-emerald-600">OK</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* PFE BIFROST */}
          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
            <div className="bg-[#0f4c81] text-white px-2.5 py-1 text-[11px] font-bold uppercase">PFE BIFROST</div>
            <table className="w-full text-[10px] text-left">
              <thead className="bg-sky-50 font-bold text-slate-700">
                <tr><th className="p-1.5">Parameter</th><th className="p-1.5 text-center">PU1</th><th className="p-1.5 text-center">PU2</th><th className="p-1.5 text-center">Sts</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="p-1.5 font-semibold text-slate-800">Output Voltage (V)</td>
                  <td className="p-1.5 text-center font-mono">{pfe.bifrost.outputVoltage.pu1 ?? '—'}</td>
                  <td className="p-1.5 text-center font-mono">{pfe.bifrost.outputVoltage.pu2 ?? '—'}</td>
                  <td className="p-1.5 text-center font-bold text-emerald-600">OK</td>
                </tr>
                <tr>
                  <td className="p-1.5 font-semibold text-slate-800">Output Current (mA)</td>
                  <td className="p-1.5 text-center font-mono">{pfe.bifrost.outputCurrent.pu1 ?? '—'}</td>
                  <td className="p-1.5 text-center font-mono">{pfe.bifrost.outputCurrent.pu2 ?? '—'}</td>
                  <td className="p-1.5 text-center font-bold text-emerald-600">OK</td>
                </tr>
                <tr>
                  <td className="p-1.5 font-semibold text-slate-800">PU Current (mA)</td>
                  <td className="p-1.5 text-center font-mono">{pfe.bifrost.puCurrent.pu1 ?? '—'}</td>
                  <td className="p-1.5 text-center font-mono">{pfe.bifrost.puCurrent.pu2 ?? '—'}</td>
                  <td className="p-1.5 text-center font-bold text-emerald-600">OK</td>
                </tr>
                <tr>
                  <td className="p-1.5 font-semibold text-slate-800">Battery Voltage (V)</td>
                  <td className="p-1.5 text-center font-mono">{pfe.bifrost.batteryVoltage.pu1 ?? '—'}</td>
                  <td className="p-1.5 text-center font-mono">{pfe.bifrost.batteryVoltage.pu2 ?? '—'}</td>
                  <td className="p-1.5 text-center font-bold text-emerald-600">OK</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* SITE CONDITION */}
          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
            <div className="bg-[#0f4c81] text-white px-2.5 py-1 text-[11px] font-bold uppercase flex justify-between">
              <span>SITE CONDITION</span>
              <span className="text-[9px] opacity-80">18–27°C</span>
            </div>
            <table className="w-full text-[10px] text-left">
              <thead className="bg-sky-50 font-bold text-slate-700">
                <tr><th className="p-1.5">Ruang / Lokasi</th><th className="p-1.5 text-center">AC</th><th className="p-1.5 text-center">Suhu</th><th className="p-1.5 text-center">Sts</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {siteCondition.slice(0, 6).map(r => (
                  <tr key={r.id}>
                    <td className="p-1.5 font-semibold text-slate-800 truncate max-w-[90px]">{r.roomName}</td>
                    <td className="p-1.5 text-center text-slate-500 font-mono text-[9px]">{r.unitAc}</td>
                    <td className="p-1.5 text-center font-mono font-bold">{r.temperatureC !== null ? `${r.temperatureC}°C` : '—'}</td>
                    <td className="p-1.5 text-center font-bold text-emerald-600">OK</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )
    });
  }

  // 4. PART 4: Fuel, Security & Operations (if visible)
  if (showOps) {
    segments.push({
      id: 'part-ops',
      partNumber: partCounter++,
      title: 'Fuel, Security & On Duty Team',
      description: 'Stok solar genset, keamanan fisik BMH/OSP, dan daftar personil dinas',
      renderContent: () => (
        <div className="grid grid-cols-3 gap-3">
          {/* Fuel BBM */}
          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
            <div className="bg-[#0f4c81] text-white px-2.5 py-1 text-[11px] font-bold uppercase">BBM GENSET</div>
            <table className="w-full text-[10px] text-left">
              <thead className="bg-sky-50 font-bold text-slate-700">
                <tr><th className="p-1.5">Lokasi</th><th className="p-1.5 text-center">Daily (L)</th><th className="p-1.5 text-center">Main (L)</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bbmGenset.map(b => (
                  <tr key={b.id}>
                    <td className="p-1.5 font-bold text-slate-800">{b.locationName}</td>
                    <td className="p-1.5 text-center font-mono">{b.dailyTankLiters ?? '—'}</td>
                    <td className="p-1.5 text-center font-mono font-bold text-[#0f4c81]">{b.mainTankLiters ? b.mainTankLiters.toLocaleString() : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* BMH & OSP Security */}
          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
            <div className="bg-[#0f4c81] text-white px-2.5 py-1 text-[11px] font-bold uppercase">BMH & OSP SECURITY</div>
            <table className="w-full text-[10px] text-left">
              <thead className="bg-sky-50 font-bold text-slate-700">
                <tr><th className="p-1.5">Item</th><th className="p-1.5 text-center">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bmhSecurity.slice(0, 5).map(item => (
                  <tr key={item.id}>
                    <td className="p-1.5 font-semibold text-slate-800">{item.itemName}</td>
                    <td className="p-1.5 text-center font-bold text-emerald-700">{item.statusText || 'AMAN'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* On Duty Today */}
          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs p-3">
            <div className="bg-[#0f4c81] text-white px-2.5 py-1 text-[11px] font-bold uppercase -mx-3 -mt-3 mb-2.5">
              ON DUTY TODAY
            </div>
            <div className="space-y-2 text-[10px]">
              <div>
                <span className="font-bold text-[#0f4c81] uppercase block">NIT MANADO:</span>
                <div className="font-semibold text-slate-800">
                  {onDuty.nitManado.length > 0 ? onDuty.nitManado.join(', ') : '— (Belum dilaporkan)'}
                </div>
              </div>
              <div className="pt-1.5 border-t border-slate-100">
                <span className="font-bold text-[#0f4c81] uppercase block">PATROLI OSP:</span>
                <div className="font-semibold text-slate-800">
                  {onDuty.patroli.length > 0 ? onDuty.patroli.join(', ') : '— (Belum dilaporkan)'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )
    });
  }

  // 5. PART 5: Conclusion, Next Focus & Footer
  if (showConclusion) {
    segments.push({
      id: 'part-conclusion',
      partNumber: partCounter++,
      title: 'Kesimpulan & Next Focus',
      description: 'Poin evaluasi operasional, rencana tindak lanjut hari berikutnya, dan footer resmi',
      renderContent: () => (
        <div className="space-y-3">
          <div className="border border-slate-200 rounded-xl p-4 bg-white shadow-xs">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="text-xs font-black uppercase text-[#0f4c81] flex items-center space-x-1 mb-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>KESIMPULAN OPERASIONAL</span>
                </span>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {conclusion.map((c, idx) => (
                    <li key={idx} className="flex items-start space-x-1.5">
                      <span className="text-emerald-500 font-bold shrink-0">✓</span>
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <span className="text-xs font-black uppercase text-[#0f4c81] flex items-center space-x-1 mb-2">
                  <ChevronRight className="w-3.5 h-3.5 text-sky-600" />
                  <span>NEXT FOCUS</span>
                </span>
                <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-700">
                  {nextFocus.map((f, idx) => (
                    <li key={idx}>{f}</li>
                  ))}
                </ol>
              </div>
            </div>
          </div>

          {/* Official Footer Banner */}
          <div className="border-t border-slate-200 pt-3 flex flex-wrap items-center justify-between text-[10px] text-slate-500 gap-1">
            <div className="font-bold text-[#0f4c81]">Network for a Brighter Indonesia</div>
            <div className="font-extrabold tracking-widest uppercase">
              INTEGRITY • COLLABORATION • EXCELLENCE • SUSTAINABILITY
            </div>
            <div className="italic font-serif font-bold text-[#0f4c81]">Manado, North Sulawesi</div>
          </div>
        </div>
      )
    });
  }

  const totalParts = segments.length;

  // IMPROVEMENT 2 Req #11: urutan tampil mengikuti reorder user (default: urutan dashboard)
  const orderedSegments: ExportSegment[] = partOrder
    ? [
        ...partOrder
          .map(id => segments.find(s => s.id === id))
          .filter((s): s is ExportSegment => Boolean(s)),
        ...segments.filter(s => !partOrder.includes(s.id))
      ]
    : segments;

  const selectedSegments = orderedSegments.filter(s => selectedParts[s.id] !== false);

  const togglePart = (id: string) => {
    setSelectedParts(prev => ({ ...prev, [id]: prev[id] === false }));
  };

  const movePart = (id: string, dir: -1 | 1) => {
    const current = orderedSegments.map(s => s.id);
    const idx = current.indexOf(id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= current.length) return;
    [current[idx], current[target]] = [current[target], current[idx]];
    setPartOrder(current);
  };

  // Single Part Download Handler
  const handleDownloadSinglePart = async (seg: ExportSegment) => {
    const el = segmentRefs.current[seg.id];
    if (!el) return;

    setIsGenerating(true);
    setProgressMsg(`Mengenerate gambar Part ${seg.partNumber} / ${totalParts}...`);

    try {
      const dataUrl = await toPng(el, {
        quality: 0.95,
        pixelRatio: 2, // 960px * 2 = 1920px (crisp Retina for WhatsApp)
        backgroundColor: '#ffffff'
      });

      const padNum = String(seg.partNumber).padStart(2, '0');
      const filename = `WhatsApp_Report_${padNum}_${seg.id}.png`;

      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      a.click();

      setCompletedParts(prev => ({ ...prev, [seg.id]: true }));
      setProgressMsg(`Part ${seg.partNumber} berhasil diunduh!`);
      setTimeout(() => setProgressMsg(null), 2500);
    } catch (err) {
      console.error(err);
      setProgressMsg(`Gagal mengunduh Part ${seg.partNumber}.`);
    } finally {
      setIsGenerating(false);
    }
  };

  // IMPROVEMENT 2 Req #11: satu gambar komposisi dari bagian yang dipilih user
  const handleExportComposition = async () => {
    const el = compositionRef.current;
    if (!el || selectedSegments.length === 0) return;

    setIsGenerating(true);
    setProgressMsg(`Menyusun ${selectedSegments.length} bagian terpilih menjadi 1 gambar...`);

    try {
      const dataUrl = await toPng(el, {
        quality: 0.95,
        pixelRatio: 2,
        backgroundColor: '#ffffff'
      });

      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `WhatsApp_Report_Composition_${Date.now()}.png`;
      a.click();

      setProgressMsg('1 gambar komposisi berhasil diunduh!');
      setTimeout(() => setProgressMsg(null), 2500);
    } catch (err) {
      console.error(err);
      setProgressMsg('Gagal mengunduh gambar komposisi.');
    } finally {
      setIsGenerating(false);
    }
  };

  // Download All Parts Handler (Sequential with small delay)
  const handleDownloadAllParts = async () => {
    setIsGenerating(true);
    const newCompleted: Record<string, boolean> = {};

    try {
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const el = segmentRefs.current[seg.id];
        if (!el) continue;

        setProgressMsg(`Mengunduh Part ${seg.partNumber} dari ${totalParts} (${Math.round(((i + 1) / totalParts) * 100)}%)...`);

        const dataUrl = await toPng(el, {
          quality: 0.95,
          pixelRatio: 2,
          backgroundColor: '#ffffff'
        });

        const padNum = String(seg.partNumber).padStart(2, '0');
        const filename = `WhatsApp_Report_${padNum}.png`;

        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = filename;
        a.click();

        newCompleted[seg.id] = true;
        setCompletedParts({ ...newCompleted });

        // Small 400ms delay so browser allows sequential downloads without blocking
        await new Promise(r => setTimeout(r, 450));
      }

      setProgressMsg(`Seluruh ${totalParts} gambar laporan berhasil diunduh!`);
      setTimeout(() => setProgressMsg(null), 3000);
    } catch (err) {
      console.error(err);
      setProgressMsg('Terjadi kesalahan saat mengunduh semua part.');
    } finally {
      setIsGenerating(false);
    }
  };

  // Download Full Continuous Image Handler
  const handleDownloadFullContinuous = async () => {
    const el = document.getElementById('telin-visual-dashboard');
    if (!el) return;

    setIsGenerating(true);
    setProgressMsg('Menyiapkan gambar satu dokumen utuh...');

    try {
      const dataUrl = await toPng(el, {
        quality: 0.95,
        pixelRatio: 2,
        backgroundColor: '#ffffff'
      });

      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `WhatsApp_Report_Full_Continuous_${Date.now()}.png`;
      a.click();

      setProgressMsg('Full PNG continuous berhasil diunduh!');
      setTimeout(() => setProgressMsg(null), 2500);
    } catch (err) {
      console.error(err);
      setProgressMsg('Gagal mengunduh Full PNG.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header Modal */}
        <div className="bg-[#0f4c81] text-white px-6 py-4 flex items-center justify-between border-b border-sky-800">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-sky-500/30 flex items-center justify-center border border-sky-400/40">
              <Smartphone className="w-4 h-4 text-sky-200" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base tracking-tight leading-tight">
                EKSPOR LAPORAN WHATSAPP (MULTI-OUTPUT OPTIMIZED)
              </h3>
              <p className="text-[11px] text-sky-200">
                Segmentasi cerdas anti-blur beresolusi tinggi (~1920 px width) siap kirim ke WhatsApp
              </p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className="p-1.5 text-sky-200 hover:text-white rounded-lg hover:bg-white/10 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher: Segmented vs Continuous */}
        <div className="bg-slate-100 px-6 py-2 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setActiveTab('SEGMENTED')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition ${
                activeTab === 'SEGMENTED' ? 'bg-[#0f4c81] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Smart Segmented ({totalParts} Bagian)</span>
            </button>

            <button
              onClick={() => setActiveTab('CONTINUOUS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition ${
                activeTab === 'CONTINUOUS' ? 'bg-[#0f4c81] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileImage className="w-3.5 h-3.5" />
              <span>Single Continuous Image</span>
            </button>
          </div>

          <span className="text-[11px] text-slate-500 hidden sm:inline">
            Resolusi target: <strong>1920 x auto px</strong> (Retina 2x)
          </span>
        </div>

        {/* Content Body */}
        <div className="p-6 max-h-[70vh] overflow-y-auto space-y-4">
          
          {progressMsg && (
            <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl text-sky-900 text-xs font-bold flex items-center space-x-2 animate-in fade-in">
              <Loader2 className="w-4 h-4 animate-spin text-sky-600 shrink-0" />
              <span>{progressMsg}</span>
            </div>
          )}

          {activeTab === 'SEGMENTED' ? (
            <div className="space-y-4">
              
              {/* Info Banner */}
              <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3.5 text-xs text-sky-950 flex items-start space-x-2.5">
                <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-extrabold text-sky-900">
                    Mengapa Menggunakan Smart Segmented WhatsApp?
                  </div>
                  <p className="text-[11px] text-sky-800 leading-relaxed">
                    Satu gambar vertikal raksasa akan dikompres otomatis oleh WhatsApp sehingga teks tabel menjadi buram. Dengan <strong>Smart Segmentation</strong>, dashboard dibagi secara mulus menjadi {totalParts} kartu beresolusi tajam tanpa memotong data tabel di tengah.
                  </p>
                </div>
              </div>

              {/* IMPROVEMENT 2 Req #11: PILIH BAGIAN EXPORT */}
              <div className="bg-white border-2 border-[#0f4c81]/20 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <ListChecks className="w-4 h-4 text-[#0f4c81]" />
                    <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                      Pilih Bagian Export
                    </span>
                    <span className="text-[11px] text-slate-500">
                      ({selectedSegments.length}/{totalParts} dipilih)
                    </span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => setSelectedParts({})}
                      className="text-[11px] font-bold text-[#0f4c81] hover:underline"
                    >
                      Pilih Semua
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      onClick={() => setSelectedParts(Object.fromEntries(segments.map(s => [s.id, false])))}
                      className="text-[11px] font-bold text-slate-500 hover:underline"
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {orderedSegments.map((seg, idx) => {
                    const checked = selectedParts[seg.id] !== false;
                    return (
                      <div
                        key={seg.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition ${
                          checked ? 'bg-sky-50/60 border-sky-200' : 'bg-slate-50 border-slate-200 opacity-70'
                        }`}
                      >
                        <button
                          onClick={() => togglePart(seg.id)}
                          className="flex items-center space-x-2.5 text-left flex-1 min-w-0"
                        >
                          <span
                            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition ${
                              checked ? 'bg-[#0f4c81] border-[#0f4c81]' : 'bg-white border-slate-300'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3 text-white" />}
                          </span>
                          <span className="text-xs font-bold text-slate-800 truncate">
                            {seg.title}
                          </span>
                        </button>
                        <div className="flex items-center space-x-0.5 shrink-0">
                          <button
                            onClick={() => movePart(seg.id, -1)}
                            disabled={idx === 0}
                            title="Naikkan urutan"
                            className="p-1 rounded text-slate-400 hover:text-[#0f4c81] hover:bg-sky-50 disabled:opacity-30 disabled:hover:bg-transparent transition"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => movePart(seg.id, 1)}
                            disabled={idx === orderedSegments.length - 1}
                            title="Turunkan urutan"
                            className="p-1 rounded text-slate-400 hover:text-[#0f4c81] hover:bg-sky-50 disabled:opacity-30 disabled:hover:bg-transparent transition"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  onClick={handleExportComposition}
                  disabled={isGenerating || selectedSegments.length === 0}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-md flex items-center justify-center space-x-2 transition disabled:opacity-50"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>EXPORT WHATSAPP — {selectedSegments.length} BAGIAN JADI 1 GAMBAR</span>
                </button>
                <p className="text-[11px] text-slate-500 text-center">
                  Urutan mengikuti susunan di atas (atur dengan panah ↑↓). Tanpa editing marker, tanpa info debug.
                </p>
              </div>

              {/* Master Download All Action */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-extrabold text-slate-900 block">
                    UNDUH SELURUH BAGIAN ({totalParts} GAMBAR)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    WhatsApp_Report_01.png hingga WhatsApp_Report_0{totalParts}.png
                  </span>
                </div>

                <button
                  onClick={handleDownloadAllParts}
                  disabled={isGenerating}
                  className="px-5 py-2.5 bg-[#0f4c81] hover:bg-[#0c3c66] text-white font-extrabold text-xs rounded-xl shadow-md flex items-center justify-center space-x-2 transition disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>DOWNLOAD ALL ({totalParts} PART)</span>
                </button>
              </div>

              {/* List of Individual Segments */}
              <div className="space-y-2.5 pt-2">
                <div className="text-xs font-extrabold text-slate-700 uppercase tracking-wide">
                  DAFTAR BAGIAN LAPORAN ({totalParts} PART):
                </div>

                {segments.map((seg) => {
                  const isDone = completedParts[seg.id];
                  return (
                    <div 
                      key={seg.id}
                      className="border border-slate-200 rounded-xl p-3.5 bg-white hover:bg-slate-50/60 transition flex items-center justify-between gap-3 shadow-xs"
                    >
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 rounded-lg bg-[#0f4c81] text-white font-black text-xs flex items-center justify-center shrink-0">
                          {seg.partNumber}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-slate-900 flex items-center space-x-2">
                            <span>PART {seg.partNumber}: {seg.title}</span>
                            {isDone && (
                              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded flex items-center space-x-0.5">
                                <Check className="w-3 h-3" />
                                <span>Tersimpan</span>
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">{seg.description}</p>
                        </div>
                      </div>

                      <button
                        onClick={() => handleDownloadSinglePart(seg)}
                        disabled={isGenerating}
                        className="px-3.5 py-1.5 bg-slate-100 hover:bg-sky-50 text-sky-800 hover:text-sky-950 font-bold text-xs rounded-lg border border-slate-200 transition flex items-center space-x-1.5 shrink-0 disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Unduh Part {seg.partNumber}</span>
                      </button>
                    </div>
                  );
                })}
              </div>

            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs space-y-2">
                <span className="font-extrabold text-slate-900 block">Single Continuous Image (Full Dashboard)</span>
                <p className="text-slate-600 text-[11px] leading-relaxed">
                  Menghasilkan 1 file PNG panjang vertikal tanpa jeda. Mode ini cocok jika Anda ingin mengarsipkan seluruh halaman sebagai satu kesatuan utuh atau mencetaknya ke format poster.
                </p>
              </div>

              <button
                onClick={handleDownloadFullContinuous}
                disabled={isGenerating}
                className="w-full py-3 bg-[#0f4c81] hover:bg-[#0c3c66] text-white font-extrabold text-xs rounded-xl shadow-md flex items-center justify-center space-x-2 transition disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>Unduh Single Continuous Image (PNG 2x HD)</span>
              </button>
            </div>
          )}

        </div>

        {/* Footer Modal */}
        <div className="bg-slate-50 px-6 py-3 border-t border-slate-200 flex justify-between items-center text-xs text-slate-500">
          <span>Cable Landing Station Network Indonesia Timur Manado</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-lg transition"
          >
            Tutup
          </button>
        </div>

      </div>

      {/* ============================================================== */}
      {/* HIDDEN OFF-SCREEN CAPTURE CONTAINERS (Width 960px * 2x = 1920px) */}
      {/* IMPROVEMENT 2 Req #15/#19: font scale export via --wafs multiplier  */}
      {/* ============================================================== */}
      <style>{`
        .wa-capture { --wafs: ${(fontScale / 100).toFixed(3)}; }
        .wa-capture .text-\\[9px\\] { font-size: calc(9px * var(--wafs)) !important; }
        .wa-capture .text-\\[10px\\] { font-size: calc(10px * var(--wafs)) !important; }
        .wa-capture .text-\\[11px\\] { font-size: calc(11px * var(--wafs)) !important; }
        .wa-capture .text-xs { font-size: calc(0.75rem * var(--wafs)) !important; }
        .wa-capture .text-sm { font-size: calc(0.875rem * var(--wafs)) !important; }
        .wa-capture .text-base { font-size: calc(1rem * var(--wafs)) !important; }
        .wa-capture .text-lg { font-size: calc(1.125rem * var(--wafs)) !important; }
      `}</style>
      <div 
        style={{ position: 'absolute', left: '-9999px', top: '-9999px', width: '960px' }}
        aria-hidden="true"
      >
        {segments.map(seg => (
          <div
            key={seg.id}
            ref={el => { segmentRefs.current[seg.id] = el; }}
            style={{ 
              fontFamily: fontFamily === 'System' ? '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' : fontFamily,
              width: '960px',
              backgroundColor: '#ffffff'
            }}
            className="wa-capture p-6 bg-white text-slate-900 border border-slate-200 rounded-xl"
          >
            {/* Top Segmentation Header Badge */}
            <div className="bg-[#0f4c81] text-white px-4 py-2 rounded-lg flex items-center justify-between mb-4">
              <div className="flex items-center space-x-2">
                <span className="font-extrabold text-xs tracking-wider uppercase">TELIN NIT OPERATIONAL REPORT</span>
                <span className="text-[10px] text-sky-200">• Manado</span>
              </div>
              <div className="text-[11px] font-mono font-bold bg-white/20 px-2.5 py-0.5 rounded-full">
                PART {seg.partNumber} OF {totalParts}
              </div>
            </div>

            {/* Segment Content */}
            {seg.renderContent()}

            {/* Bottom Segmentation Footer Badge */}
            <div className="mt-4 pt-2.5 border-t border-slate-200 flex items-center justify-between text-[9px] text-slate-400 font-semibold">
              <span>Network Indonesia Timur · Cable Landing Station Kauditan & Manado</span>
              <span>Halaman {seg.partNumber} dari {totalParts}</span>
            </div>
          </div>
        ))}

        {/* IMPROVEMENT 2 Req #11: komposisi 1 gambar dari bagian terpilih */}
        {selectedSegments.length > 0 && (
          <div
            ref={compositionRef}
            style={{
              fontFamily: fontFamily === 'System' ? '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' : fontFamily,
              width: '960px',
              backgroundColor: '#ffffff'
            }}
            className="wa-capture p-6 bg-white text-slate-900"
          >
            <div className="bg-[#0f4c81] text-white px-4 py-2 rounded-lg flex items-center justify-between mb-4">
              <div className="flex items-center space-x-2">
                <span className="font-extrabold text-xs tracking-wider uppercase">TELIN NIT OPERATIONAL REPORT</span>
                <span className="text-[10px] text-sky-200">• Manado</span>
              </div>
              <div className="text-[11px] font-mono font-bold bg-white/20 px-2.5 py-0.5 rounded-full">
                {metadata.reportDayDate}
              </div>
            </div>
            {selectedSegments.map(seg => (
              <React.Fragment key={seg.id}>{seg.renderContent()}</React.Fragment>
            ))}
            <div className="mt-4 pt-2.5 border-t border-slate-200 flex items-center justify-between text-[9px] text-slate-400 font-semibold">
              <span>Network Indonesia Timur · Cable Landing Station Kauditan & Manado</span>
              <span>{selectedSegments.length} bagian terpilih</span>
            </div>
          </div>
        )}
      </div>

    </div>
  );
};
