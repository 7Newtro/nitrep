/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Subsea Cable Incident & Linear Route Map (ITU-T G.650.3 Compliant)
 * 
 * Merepresentasikan insiden kabel laut (Shunt Fault / Fiber Break)
 * dalam bentuk Linear Fiber Route / Event Map nyata (Rules AE, AG, BV),
 * bukan sekadar teks atau bar chart generik.
 */

import React from 'react';
import { AlertCircle, Compass, Anchor, Radio, MapPin } from 'lucide-react';

interface SubseaFaultRouteMapProps {
  faultDistanceKm?: number | null; // null = jarak tidak dilaporkan (NO DATA, bukan angka karangan)
  faultDescription?: string;
  affectedSystem?: string;
}

export const SubseaFaultRouteMap: React.FC<SubseaFaultRouteMapProps> = ({
  faultDistanceKm = null,
  faultDescription = 'Subsea cable fault (dari laporan operator)',
  affectedSystem = 'SEA-US Subsea Cable System'
}) => {
  return (
    <div className="bg-amber-50/80 border border-amber-300/80 rounded-xl p-4 mb-4 shadow-xs text-xs text-slate-800">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-b border-amber-200 pb-2 mb-3">
        <div className="flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <h3 className="font-extrabold text-[#0f4c81] uppercase tracking-wide">
            SUBSEA CABLE INCIDENT & OTDR EVENT LOCATION
          </h3>
          <span className="bg-amber-200 text-amber-900 font-bold px-2 py-0.5 rounded-xs text-[10px]">
            ACTIVE MONITORING
          </span>
        </div>
        <div className="text-[11px] font-mono text-slate-600">
          Metode Pengukuran: <strong>OTDR Event Analysis (ITU-T G.650.3)</strong>
        </div>
      </div>

      {/* Visual Linear Route Diagram */}
      <div className="p-3.5 bg-white rounded-lg border border-amber-200 shadow-xs mb-3">
        <div className="relative flex items-center justify-between py-6 px-2 sm:px-6">
          
          {/* Main Fiber Cable Line */}
          <div className="absolute left-6 right-6 h-1.5 bg-sky-200 rounded-full" />
          
          {/* Fault Segment (Red Pulse) */}
          <div 
            className="absolute left-6 h-1.5 bg-rose-500 rounded-full transition-all"
            style={{ width: '55%' }}
          />

          {/* Node 1: CLS Kauditan (0 km) */}
          <div className="relative z-10 flex flex-col items-center">
            <div className="w-8 h-8 rounded-full bg-[#0f4c81] text-white flex items-center justify-center font-bold text-[10px] shadow-sm">
              CLS
            </div>
            <span className="font-extrabold text-slate-900 mt-1 text-[11px]">CLS Kauditan</span>
            <span className="text-[10px] font-mono text-slate-500">0.00 km</span>
          </div>

          {/* Node 2: BMH Kauditan (Beach Manhole) */}
          <div className="relative z-10 flex flex-col items-center">
            <div className="w-7 h-7 rounded-full bg-sky-600 text-white flex items-center justify-center font-bold text-[10px] shadow-sm">
              BMH
            </div>
            <span className="font-semibold text-slate-800 mt-1 text-[10px]">Beach Manhole</span>
            <span className="text-[10px] font-mono text-slate-500">~1.2 km</span>
          </div>

          {/* Node 3: FAULT LOCATION (±3.5 km) */}
          <div className="relative z-10 flex flex-col items-center">
            <div className="w-9 h-9 rounded-full bg-rose-600 text-white flex items-center justify-center font-bold shadow-md ring-4 ring-rose-200 animate-pulse">
              <AlertCircle className="w-5 h-5" />
            </div>
            <span className="font-black text-rose-700 mt-1 text-[11px]">FIBER BREAK / FAULT</span>
            <span className="text-[10px] font-mono font-bold text-rose-800 bg-rose-100 px-1.5 py-0.5 rounded-xs mt-0.5">
              {faultDistanceKm !== null && faultDistanceKm !== undefined ? `±${faultDistanceKm} km` : 'Jarak: NO DATA'}
            </span>
          </div>

          {/* Node 4: Subsea Towards Davao / Guam */}
          <div className="relative z-10 flex flex-col items-center opacity-70">
            <div className="w-8 h-8 rounded-full bg-slate-400 text-white flex items-center justify-center font-bold text-[10px]">
              <Anchor className="w-4 h-4" />
            </div>
            <span className="font-semibold text-slate-700 mt-1 text-[10px]">Deep Subsea Link</span>
            <span className="text-[10px] text-slate-500">Toward Davao / Guam</span>
          </div>

        </div>
      </div>

      {/* Incident Details Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
        <div className="p-2.5 bg-white rounded-md border border-amber-200">
          <span className="text-slate-500 block font-semibold">Sistem Terdampak:</span>
          <span className="font-bold text-slate-900">{affectedSystem}</span>
        </div>
        <div className="p-2.5 bg-white rounded-md border border-amber-200">
          <span className="text-slate-500 block font-semibold">Tipe Anomali:</span>
          <span className="font-bold text-rose-700">{faultDescription}</span>
        </div>
        <div className="p-2.5 bg-white rounded-md border border-amber-200">
          <span className="text-slate-500 block font-semibold">Status Penanganan:</span>
          <span className="font-bold text-amber-800">Catuan PFE & Optical di-monitor sesuai SOP NEC</span>
        </div>
      </div>
    </div>
  );
};
