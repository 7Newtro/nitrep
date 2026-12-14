import React, { useEffect, useMemo, useState } from 'react';
import { X, Check, AlertTriangle, Edit3 } from 'lucide-react';

interface MappingField {
  id: string;
  label: string;
  value: unknown;
  sourceText: string;
  extractionStatus: string;
  validationStatus: string;
  destinationPath: string;
  confidence: number;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  result: any;
  onApply: (fields: MappingField[], dynamicSections?: any[]) => void;
  onReject: () => void;
}

function statusColor(s: string): string {
  switch (s) {
    case 'EXPLICIT': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
    case 'INFERRED': return 'bg-amber-100 text-amber-700 border-amber-200';
    case 'NOT_REPORTED': return 'bg-slate-100 text-slate-600 border-slate-200';
    case 'NOT_VERIFIED': return 'bg-orange-100 text-orange-700 border-orange-200';
    case 'CONFLICT': return 'bg-rose-100 text-rose-700 border-rose-200';
    default: return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

function validationColor(s: string): string {
  switch (s) {
    case 'VALID': return 'text-emerald-600';
    case 'INVALID': return 'text-rose-600';
    case 'NOT_CONFIGURED': return 'text-slate-500';
    case 'NEEDS_CONFIRMATION': return 'text-amber-600';
    default: return 'text-slate-500';
  }
}

function valueToString(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  try { return JSON.stringify(v); } catch { return String(v); }
}

function parseEdited(raw: string, original: unknown): unknown {
  const t = raw.trim();
  if (t === '') return null;
  if (typeof original === 'number') {
    const n = Number(t.replace(',', '.'));
    return Number.isFinite(n) ? n : raw;
  }
  if (typeof original === 'boolean') {
    if (t.toLowerCase() === 'true') return true;
    if (t.toLowerCase() === 'false') return false;
  }
  if (Array.isArray(original)) {
    try { return JSON.parse(t); } catch { return t.split(',').map(x => x.trim()).filter(Boolean); }
  }
  if (typeof original === 'object' && original !== null) {
    try { return JSON.parse(t); } catch { return raw; }
  }
  return raw;
}

export const DashboardMappingReviewModal: React.FC<Props> = ({ isOpen, onClose, result, onApply, onReject }) => {
  const fields: MappingField[] = useMemo(() => (Array.isArray(result?.fields) ? result.fields : []), [result]);
  const [approved, setApproved] = useState<Set<string>>(new Set());
  const [approvedSections, setApprovedSections] = useState<Set<string>>(new Set());
  const [edits, setEdits] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
    const next = new Set<string>();
    for (const f of fields) {
      if (f.validationStatus === 'VALID' && f.destinationPath && f.extractionStatus !== 'CONFLICT') {
        next.add(f.id);
      }
    }
    setApproved(next);
    const secs = Array.isArray(result?.documentIR?.dynamicSections) ? result.documentIR.dynamicSections : [];
    setApprovedSections(new Set(secs.map((s: any) => String(s?.sectionId || s?.id))));
    const e: Record<string, string> = {};
    for (const f of fields) e[f.id] = valueToString(f.value);
    setEdits(e);
  }, [isOpen, fields]);

  if (!isOpen || !result) return null;

  const toggle = (id: string) => {
    setApproved(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const apply = () => {
    const approvedFields = fields
      .filter(f => approved.has(f.id))
      .map(f => ({
        ...f,
        value: parseEdited(edits[f.id] ?? valueToString(f.value), f.value)
      }));
    const secs = Array.isArray(result?.documentIR?.dynamicSections) ? result.documentIR.dynamicSections : [];
    const approvedDynamicSections = secs.filter((s: any) => approvedSections.has(String(s?.sectionId || s?.id)));
    onApply(approvedFields, approvedDynamicSections);
  };

  const reject = () => {
    onReject();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <div>
            <h3 className="font-bold text-sm text-[#0f4c81]">Review Mapping Dashboard (AI)</h3>
            <p className="text-[11px] text-slate-500">Tinjau, edit, lalu terapkan hanya field yang disetujui.</p>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-100 rounded-md"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3">
          {result.summary && (
            <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5">
              <span className="font-bold">Ringkasan: </span>{result.summary}
            </div>
          )}

          {result.documentIR && (
            <div className="text-xs bg-indigo-50 border border-indigo-200 rounded-lg p-2.5 space-y-1">
              <div><span className="font-bold">Tipe dokumen: </span>{result.documentIR.documentType} ({result.documentIR.documentLanguage})</div>
              <div><span className="font-bold">Judul asli: </span>{result.documentIR.documentTitleOriginal || '—'}</div>
              <div><span className="font-bold">Section dinamis: </span>{result.documentIR.dynamicSections?.length || 0}</div>
              {result.documentIR.unresolvedItems?.length > 0 && (
                <div>
                  <span className="font-bold">Belum terselesaikan: </span>
                  <ul className="list-disc pl-4">{result.documentIR.unresolvedItems.map((u: string, i: number) => <li key={i}>{u}</li>)}</ul>
                </div>
              )}
              {result.documentIR.conflicts?.length > 0 && (
                <div>
                  <span className="font-bold">Konflik: </span>
                  <ul className="list-disc pl-4">{result.documentIR.conflicts.map((c: string, i: number) => <li key={i}>{c}</li>)}</ul>
                </div>
              )}
            </div>
          )}

          {Array.isArray(result?.documentIR?.dynamicSections) && result.documentIR.dynamicSections.length > 0 && (
            <div className="text-xs border border-slate-200 rounded-lg p-2.5 space-y-2">
              <div className="font-bold text-[#0f4c81]">Dynamic Sections (pilih untuk diterapkan)</div>
              {result.documentIR.dynamicSections.map((s: any) => {
                const sid = String(s?.sectionId || s?.id);
                const title = s?.title || s?.originalTitle || s?.normalizedTitle || sid;
                const items = Array.isArray(s?.items) ? s.items : [];
                return (
                  <div key={sid} className="border border-slate-200 rounded p-2 bg-slate-50">
                    <label className="flex items-center gap-2 font-semibold text-slate-700">
                      <input type="checkbox" checked={approvedSections.has(sid)} onChange={() => {
                        setApprovedSections(prev => {
                          const next = new Set(prev);
                          if (next.has(sid)) next.delete(sid); else next.add(sid);
                          return next;
                        });
                      }} className="accent-[#0f4c81]" />
                      <span>{title}</span>
                      <span className="text-[10px] text-slate-400">({items.length} item)</span>
                    </label>
                    {items.length > 0 && (
                      <ul className="mt-1 ml-6 list-disc text-[10px] text-slate-600">
                        {items.slice(0, 8).map((it: any, i: number) => (
                          <li key={i}>{it?.label || it?.originalLabel || it?.normalizedLabel}: {String(it?.value ?? it?.extractedValue ?? '—')}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="text-[11px] text-slate-500">
            Input asli ditampilkan sebagai referensi; nilai AI tidak otomatis diterapkan.
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="text-[11px] uppercase text-slate-500 border-b border-slate-200">
                  <th className="py-2 pr-2 text-left">Setuju</th>
                  <th className="py-2 pr-2 text-left">Field</th>
                  <th className="py-2 pr-2 text-left">Nilai yang diekstrak</th>
                  <th className="py-2 pr-2 text-left">Status Ekstraksi</th>
                  <th className="py-2 pr-2 text-left">Validasi</th>
                  <th className="py-2 pr-2 text-left">Tujuan Dashboard</th>
                  <th className="py-2 text-left">Bukti (sumber)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fields.map(f => (
                  <tr key={f.id} className={f.extractionStatus === 'CONFLICT' ? 'bg-rose-50/40' : ''}>
                    <td className="py-2 pr-2 align-top">
                      <input
                        type="checkbox"
                        checked={approved.has(f.id)}
                        onChange={() => toggle(f.id)}
                        disabled={!f.destinationPath || f.validationStatus === 'INVALID'}
                        className="accent-[#0f4c81]"
                      />
                    </td>
                    <td className="py-2 pr-2 align-top font-semibold text-slate-700">
                      {f.label || f.id}
                      <div className="text-[10px] text-slate-400 font-mono">conf {Math.round((f.confidence || 0) * 100)}%</div>
                    </td>
                    <td className="py-2 pr-2 align-top">
                      <input
                        type="text"
                        value={edits[f.id] ?? ''}
                        onChange={e => setEdits(prev => ({ ...prev, [f.id]: e.target.value }))}
                        className="w-full min-w-[120px] px-2 py-1 border border-slate-300 rounded text-xs"
                      />
                    </td>
                    <td className="py-2 pr-2 align-top">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${statusColor(f.extractionStatus)}`}>
                        {f.extractionStatus}
                      </span>
                    </td>
                    <td className={`py-2 pr-2 align-top text-[11px] font-semibold ${validationColor(f.validationStatus)}`}>
                      {f.validationStatus}
                    </td>
                    <td className="py-2 pr-2 align-top font-mono text-[10px] text-slate-600">
                      {f.destinationPath || '—'}
                    </td>
                    <td className="py-2 align-top text-[10px] text-slate-500 max-w-[220px]">
                      {f.sourceText ? `“${f.sourceText}”` : '—'}
                    </td>
                  </tr>
                ))}
                {fields.length === 0 && (
                  <tr><td colSpan={7} className="py-4 text-center text-slate-500">Tidak ada field yang dapat dipetakan.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {(result.missingInformation?.length || result.conflicts?.length) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {result.missingInformation?.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-xs">
                  <div className="font-bold text-amber-700 mb-1">Informasi yang hilang</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-amber-800">
                    {result.missingInformation.map((m: string, i: number) => <li key={i}>{m}</li>)}
                  </ul>
                </div>
              )}
              {result.conflicts?.length > 0 && (
                <div className="bg-rose-50 border border-rose-200 rounded-lg p-2.5 text-xs">
                  <div className="font-bold text-rose-700 mb-1">Konflik terdeteksi</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-rose-800">
                    {result.conflicts.map((m: string, i: number) => <li key={i}>{m}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-slate-200 bg-slate-50">
          <div className="flex items-center space-x-2">
            <button
              onClick={reject}
              className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-slate-200 rounded-lg text-xs font-bold"
            >
              REJECT
            </button>
            <button
              onClick={onClose}
              className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold"
            >
              CANCEL
            </button>
          </div>
          <button
            onClick={apply}
            disabled={approved.size === 0}
            className="px-4 py-1.5 bg-[#0f4c81] hover:bg-[#0c3c66] disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5"
          >
            <Check className="w-3.5 h-3.5" />
            <span>APPLY APPROVED DATA ({approved.size})</span>
          </button>
        </div>
      </div>
    </div>
    );
};
