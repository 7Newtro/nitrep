import React, { useState, useEffect } from 'react';
import { X, Copy, Download, Save, History, Play, AlertCircle, Plus } from 'lucide-react';
import { CanonicalReportState } from '../schema/types';
import { ReportCategory, REPORT_CATEGORY_LABELS, CanonicalReportObject, ReportStatus } from '../report/types';
import { REPORT_REGISTRY, getTemplate } from '../report/registry';
import { normalizeManual, normalizeAutomatic } from '../report/normalization';
import { validateReport } from '../report/validation';
import { renderWhatsAppText } from '../report/renderers/whatsapp';
import { downloadReportPdf } from '../report/renderers/pdf';
import { getFormSchema, FormField } from '../report/formSchemas';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  reportState?: CanonicalReportState;
}

const DRAFT_KEY = 'nitrep_report_drafts';

export const UnifiedReportGenerator: React.FC<Props> = ({ isOpen, onClose, reportState }) => {
  const [category, setCategory] = useState<ReportCategory>('DAILY_SITE_PATROL');
  const [inputMethod, setInputMethod] = useState<'MANUAL' | 'AUTOMATIC'>('MANUAL');
  const [formValues, setFormValues] = useState<Record<string, any>>({});
  const [findingItem, setFindingItem] = useState('');
  const [findingObs, setFindingObs] = useState('');
  const [findingStatus, setFindingStatus] = useState<ReportStatus>('NORMAL');
  const [findings, setFindings] = useState<Array<{ item: string; observation: string; status: ReportStatus }>>([]);
  const [attachments, setAttachments] = useState<Array<{ id: string; name: string; type: string; url: string }>>([]);
  const [uploading, setUploading] = useState(false);
  const [canonical, setCanonical] = useState<CanonicalReportObject | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [waText, setWaText] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<CanonicalReportObject[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/reports');
        const data = await res.json();
        if (Array.isArray(data?.reports) && data.reports.length) {
          setHistory(data.reports);
          return;
        }
      } catch { /* fallback local */ }
      try {
        const raw = localStorage.getItem(DRAFT_KEY);
        if (raw) setHistory(JSON.parse(raw));
      } catch { /* noop */ }
    })();
  }, []);

  // reset form when category changes
  useEffect(() => {
    setFormValues({});
    setFindings([]);
    setCanonical(null);
    setWaText('');
    setMissing([]);
    setErrors([]);
  }, [category, inputMethod]);

  if (!isOpen) return null;

  const template = getTemplate(category)!;
  const schema = getFormSchema(category);

  const setField = (key: string, value: any) => setFormValues(prev => ({ ...prev, [key]: value }));

  const addFinding = () => {
    if (!findingItem.trim() || !findingObs.trim()) return;
    setFindings(prev => [...prev, { item: findingItem.trim(), observation: findingObs.trim(), status: findingStatus }]);
    setFindingItem('');
    setFindingObs('');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const reader = new FileReader();
      const base64 = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/attachments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: file.name, mimeType: file.type, data: base64 })
      });
      const data = await res.json();
      if (data?.ok) {
        setAttachments(prev => [...prev, { id: data.id, name: file.name, type: file.type, url: data.url }]);
      } else {
        alert(data?.error || 'Upload gagal');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const buildCanonical = (): CanonicalReportObject => {
    if (inputMethod === 'AUTOMATIC' && reportState) {
      const c = normalizeAutomatic(category, reportState);
      // merge form overrides if any
      return c;
    }
    const personnel = String(formValues.personnel || '').split(',').map(s => s.trim()).filter(Boolean);
    const actions = String(formValues.actions || '').split('\n').map(s => s.trim()).filter(Boolean);
    const recommendations = String(formValues.recommendations || '').split('\n').map(s => s.trim()).filter(Boolean);
    // collect extra technical measurements
    const measurements: Record<string, string | number | null> = {};
    Object.entries(formValues).forEach(([k, v]) => {
      if (!['site','date','time','personnel','activity','operationalStatus','actions','recommendations'].includes(k)) {
        measurements[k] = (v === '' ? null : v);
      }
    });
    return normalizeManual({
      category,
      site: String(formValues.site || ''),
      date: String(formValues.date || new Date().toISOString().slice(0, 10)),
      time: String(formValues.time || ''),
      weather: formValues.weather,
      personnel,
      shift: formValues.shift,
      activity: String(formValues.activity || ''),
      findings: findings.map(f => ({ item: f.item, observation: f.observation, status: f.status })),
      operationalStatus: (formValues.operationalStatus as ReportStatus) || 'NORMAL',
      actions,
      recommendations,
      attachments,
      technicalMeasurements: measurements
    });
  };

  const handleValidate = () => {
    const c = buildCanonical();
    const v = validateReport(c, template);
    setCanonical(c);
    setMissing(v.missingFields);
    setErrors(v.errors);
    if (v.valid) setWaText(renderWhatsAppText(c));
  };

  const handleGenerate = async () => {
    const c = canonical || buildCanonical();
    const v = validateReport(c, template);
    setCanonical(c);
    setMissing(v.missingFields);
    setErrors(v.errors);
    if (!v.valid) return;
    setLoading(true);
    try {
      const res = await fetch('/api/report/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ canonical: c })
      });
      const data = await res.json();
      if (data?.narrative) {
        c.narrative = data.narrative;
        c.aiGenerated = !!data.isAiGenerated;
        c.identity.lifecycle = 'GENERATED';
        setCanonical({ ...c });
        setWaText(renderWhatsAppText(c));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyWa = async () => {
    try { await navigator.clipboard.writeText(waText); } catch { /* noop */ }
  };

  const handleSaveDraft = async () => {
    if (!canonical) return;
    try {
      await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(canonical)
      });
    } catch { /* fallback local */ }
    const next = [canonical, ...history].slice(0, 50);
    setHistory(next);
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(next)); } catch { /* noop */ }
  };

  const handleLoadHistory = (r: CanonicalReportObject) => {
    setCanonical(r);
    setWaText(renderWhatsAppText(r));
  };

  const renderField = (f: FormField) => {
    const val = formValues[f.key] ?? '';
    const base = "w-full border border-slate-300 rounded-lg px-3 py-2 text-xs";
    if (f.type === 'textarea') {
      return <textarea className={base} placeholder={f.placeholder} value={val} onChange={e => setField(f.key, e.target.value)} rows={2} />;
    }
    if (f.type === 'select') {
      return (
        <select className={base} value={val} onChange={e => setField(f.key, e.target.value)}>
          <option value="">-- pilih --</option>
          {(f.options || []).map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      );
    }
    if (f.type === 'number') {
      return <input type="number" className={base} placeholder={f.placeholder} value={val} onChange={e => setField(f.key, e.target.value === '' ? '' : Number(e.target.value))} />;
    }
    if (f.type === 'date') {
      return <input type="date" className={base} value={val || new Date().toISOString().slice(0,10)} onChange={e => setField(f.key, e.target.value)} />;
    }
    if (f.type === 'time') {
      return <input type="time" className={base} value={val} onChange={e => setField(f.key, e.target.value)} />;
    }
    if (f.type === 'list') {
      return <input className={base} placeholder={f.placeholder || 'pisah koma'} value={val} onChange={e => setField(f.key, e.target.value)} />;
    }
    return <input className={base} placeholder={f.placeholder} value={val} onChange={e => setField(f.key, e.target.value)} />;
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <div className="bg-[#0f4c81] text-white px-5 py-3 flex items-center justify-between sticky top-0">
          <h3 className="font-extrabold text-sm">UNIFIED REPORT GENERATOR</h3>
          <button onClick={onClose} className="p-1 hover:bg-white/10 rounded"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Kategori Laporan</label>
              <select value={category} onChange={e => setCategory(e.target.value as ReportCategory)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs">
                {REPORT_REGISTRY.map(t => (
                  <option key={t.reportCategory} value={t.reportCategory}>{REPORT_CATEGORY_LABELS[t.reportCategory]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Metode Input</label>
              <div className="flex gap-2">
                <button onClick={() => setInputMethod('MANUAL')} className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold border ${inputMethod === 'MANUAL' ? 'bg-[#0f4c81] text-white border-[#0f4c81]' : 'bg-slate-50 text-slate-700 border-slate-200'}`}>Manual</button>
                <button onClick={() => setInputMethod('AUTOMATIC')} className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold border ${inputMethod === 'AUTOMATIC' ? 'bg-[#0f4c81] text-white border-[#0f4c81]' : 'bg-slate-50 text-slate-700 border-slate-200'}`}>Automatic (Dashboard)</button>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-500 bg-slate-50 rounded-lg px-3 py-2">
            Template: {template.templateId} v{template.templateVersion} — Required: {template.requiredFields.join(', ')} — {schema.title}
          </div>

          {inputMethod === 'MANUAL' && (
            <div className="space-y-3 border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-black text-[#0f4c81] uppercase">{schema.title}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {schema.fields.map(f => (
                  <div key={f.key} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
                    <label className="text-xs font-bold text-slate-700 block mb-1">{f.label}{f.required ? ' *' : ''}{f.unit ? ` (${f.unit})` : ''}</label>
                    {renderField(f)}
                  </div>
                ))}
              </div>

              {/* Findings */}
              <div className="pt-2 border-t border-slate-100">
                <div className="text-xs font-black text-[#0f4c81] uppercase mb-2">Temuan (Findings)</div>
                <div className="grid grid-cols-3 gap-2">
                  <input className="border border-slate-300 rounded-lg px-3 py-2 text-xs" placeholder="Item" value={findingItem} onChange={e => setFindingItem(e.target.value)} />
                  <input className="border border-slate-300 rounded-lg px-3 py-2 text-xs" placeholder="Observasi" value={findingObs} onChange={e => setFindingObs(e.target.value)} />
                  <select className="border border-slate-300 rounded-lg px-3 py-2 text-xs" value={findingStatus} onChange={e => setFindingStatus(e.target.value as ReportStatus)}>
                    {['NORMAL','MONITORING','WARNING','ABNORMAL','CRITICAL'].map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <button onClick={addFinding} className="mt-2 px-3 py-1.5 bg-slate-100 hover:bg-sky-50 text-sky-800 text-xs font-bold rounded-lg border border-slate-200 flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Tambah Temuan</button>
                {findings.length > 0 && (
                  <ul className="text-xs space-y-1 mt-2">
                    {findings.map((f, i) => <li key={i} className="bg-slate-50 px-2 py-1 rounded">- {f.item}: {f.observation} [{f.status}]</li>)}
                  </ul>
                )}

                {/* Attachments */}
                <div className="pt-2 border-t border-slate-100">
                  <div className="text-xs font-black text-[#0f4c81] uppercase mb-2">Dokumentasi (Attachment)</div>
                  <input type="file" accept="image/jpeg,image/png,application/pdf" onChange={handleFileUpload} disabled={uploading} className="text-xs" />
                  {uploading && <span className="text-xs text-slate-500 ml-2">Mengunggah...</span>}
                  {attachments.length > 0 && (
                    <ul className="text-xs space-y-1 mt-2">
                      {attachments.map(a => (
                        <li key={a.id} className="bg-slate-50 px-2 py-1 rounded flex items-center gap-2">
                          {a.type.startsWith('image/') && <img src={a.url} alt={a.name} className="w-10 h-10 object-cover rounded" />}
                          <span>{a.name}</span>
                          <a href={a.url} target="_blank" rel="noreferrer" className="text-sky-700 underline">Lihat</a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {inputMethod === 'AUTOMATIC' && (
            <div className="border border-slate-200 rounded-xl p-4 text-xs text-slate-600">
              Data akan diimport dari dashboard aktif (CanonicalReportState) dengan mapping field lengkap. Klik Validasi untuk membangun laporan.
            </div>
          )}

          {(missing.length > 0 || errors.length > 0) && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-800">
              {missing.length > 0 && <div>Missing: {missing.join(', ')}</div>}
              {errors.length > 0 && <div>Errors: {errors.join(', ')}</div>}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button onClick={handleValidate} className="px-4 py-2 bg-slate-100 hover:bg-sky-50 text-sky-800 text-xs font-bold rounded-lg border border-slate-200 flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5" /> Validasi</button>
            <button onClick={handleGenerate} disabled={loading} className="px-4 py-2 bg-[#0f4c81] hover:bg-[#0c3c66] text-white text-xs font-bold rounded-lg flex items-center gap-1 disabled:opacity-60">
              {loading ? <span className="animate-spin">⏳</span> : <Play className="w-3.5 h-3.5" />} Generate (Beam 1.0)
            </button>
            <button onClick={handleSaveDraft} disabled={!canonical} className="px-4 py-2 bg-slate-100 hover:bg-sky-50 text-sky-800 text-xs font-bold rounded-lg border border-slate-200 flex items-center gap-1 disabled:opacity-50"><Save className="w-3.5 h-3.5" /> Simpan Draft</button>
          </div>

          {canonical && (
            <div className="border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="text-xs font-black text-[#0f4c81] uppercase">Preview</div>
              {canonical.narrative && (
                <div className="space-y-2">
                  <div className="font-bold text-sm">{canonical.narrative.title}</div>
                  <div className="text-xs text-slate-700">{canonical.narrative.summary}</div>
                  {canonical.narrative.sections.map((s, i) => (
                    <div key={i}>
                      <div className="text-xs font-bold text-slate-800">{s.heading}</div>
                      <div className="text-xs text-slate-600 whitespace-pre-wrap">{s.body}</div>
                    </div>
                  ))}
                  <div className="text-xs italic text-slate-500">{canonical.narrative.closing}</div>
                </div>
              )}
              <div className="flex gap-2 pt-2">
                <button onClick={handleCopyWa} className="px-3 py-1.5 bg-[#0f4c81] text-white text-xs font-bold rounded-lg flex items-center gap-1"><Copy className="w-3.5 h-3.5" /> Copy WhatsApp</button>
                <button onClick={() => downloadReportPdf(canonical)} className="px-3 py-1.5 bg-slate-800 text-white text-xs font-bold rounded-lg flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Download PDF</button>
              </div>
              {waText && (
                <pre className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-[11px] whitespace-pre-wrap max-h-48 overflow-y-auto">{waText}</pre>
              )}
            </div>
          )}

          {history.length > 0 && (
            <div className="border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-black text-[#0f4c81] uppercase flex items-center gap-1 mb-2"><History className="w-3.5 h-3.5" /> Riwayat ({history.length})</div>
              <ul className="space-y-1 max-h-32 overflow-y-auto">
                {history.map((h, i) => (
                  <li key={i} className="text-xs flex items-center justify-between bg-slate-50 px-2 py-1 rounded">
                    <span>{h.identity.reportId} — {h.identity.reportCategory}</span>
                    <button onClick={() => handleLoadHistory(h)} className="text-sky-700 font-bold hover:underline">Muat</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default UnifiedReportGenerator;
