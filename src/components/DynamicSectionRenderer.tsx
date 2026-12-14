import React from 'react';

interface Props {
  sections?: any[];
  className?: string;
}

const renderItem = (it: any, i: number) => {
  const label = it?.label || it?.originalLabel || it?.normalizedLabel || `Item ${i + 1}`;
  const value = it?.value ?? it?.extractedValue ?? it?.normalizedValue;
  const unit = it?.unit;
  return (
    <div key={it?.id || it?.itemId || i} className="border border-slate-200 rounded-lg px-2.5 py-2 bg-white shadow-xs">
      <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">{label}</div>
      <div className="mt-1 text-sm font-mono font-bold text-[#0f4c81] tabular-nums">
        {value === null || value === undefined || value === '' ? '—' : `${value}${unit ? ` ${unit}` : ''}`}
      </div>
      {it?.sourceText && <div className="mt-1 text-[9px] text-slate-400 italic truncate">“{it.sourceText}”</div>}
    </div>
  );
};

const renderSection = (sec: any, depth: number): React.ReactNode => {
  const title = sec?.title || sec?.originalTitle || sec?.normalizedTitle || 'Section';
  const items = Array.isArray(sec?.items) ? sec.items : [];
  const children = Array.isArray(sec?.subsections) ? sec.subsections : [];
  return (
    <div key={sec?.id || sec?.sectionId || title} className={`border border-slate-200 rounded-lg overflow-hidden shadow-xs bg-white ${depth > 0 ? 'ml-3 border-l-4 border-l-sky-200' : ''}`}>
      <div className="bg-[#0284c7] text-white px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide flex items-center justify-between">
        <span>{title}</span>
        {sec?.location && <span className="text-[10px] font-normal normal-case opacity-80">{sec.location}</span>}
      </div>
      <div className="p-3 space-y-2">
        {sec?.description && <p className="text-[11px] text-slate-600">{sec.description}</p>}
        {items.length > 0 && <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">{items.map(renderItem)}</div>}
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
        {children.length > 0 && <div className="space-y-2 mt-2">{children.map((c: any) => renderSection(c, depth + 1))}</div>}
      </div>
    </div>
  );
};

export const DynamicSectionRenderer: React.FC<Props> = ({ sections, className }) => {
  if (!Array.isArray(sections) || sections.length === 0) return null;
  return <div className={className || 'space-y-3'}>{sections.map((s) => renderSection(s, 0))}</div>;
};

export const DynamicSectionsRenderer = DynamicSectionRenderer;
export default DynamicSectionRenderer;
