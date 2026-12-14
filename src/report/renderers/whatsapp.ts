import { CanonicalReportObject } from '../types';

export function renderWhatsAppText(report: CanonicalReportObject): string {
  const lines: string[] = [];
  lines.push(`*${report.identity.reportTitle}*`);
  lines.push(`ID: ${report.identity.reportId}`);
  lines.push(`Kategori: ${report.identity.reportCategory}`);
  lines.push(`Tanggal: ${report.metadata.date} ${report.metadata.time}`.trim());
  lines.push(`Lokasi: ${report.metadata.site}`);
  if (report.metadata.personnel.length) lines.push(`Personil: ${report.metadata.personnel.join(', ')}`);
  lines.push('');
  lines.push(`Status Operasional: *${report.operationalStatus}*`);
  lines.push('');
  if (report.activity.description) {
    lines.push('Aktivitas:');
    lines.push(report.activity.description);
    lines.push('');
  }
  if (report.findings.length) {
    lines.push('Temuan:');
    report.findings.forEach(f => {
      const m = f.measurement ? ` (${f.measurement})` : '';
      lines.push(`- ${f.item}: ${f.observation}${m} [${f.status}]`);
    });
    lines.push('');
  }
  if (Object.keys(report.technicalMeasurements).length) {
    lines.push('Pengukuran Teknis:');
    Object.entries(report.technicalMeasurements).forEach(([k, v]) => {
      lines.push(`- ${k}: ${v ?? '—'}`);
    });
    lines.push('');
  }
  if (report.actions.length) {
    lines.push('Tindakan:');
    report.actions.forEach(a => lines.push(`- ${a.description}`));
    lines.push('');
  }
  if (report.recommendations.length) {
    lines.push('Rekomendasi:');
    report.recommendations.forEach(r => lines.push(`- ${r.description}`));
    lines.push('');
  }
  if (report.narrative?.closing) {
    lines.push(report.narrative.closing);
  } else {
    lines.push('Laporan selesai. Terima kasih.');
  }
  return lines.join('\n');
}
