import { jsPDF } from 'jspdf';
import { CanonicalReportObject } from '../types';

export function renderReportPdf(report: CanonicalReportObject): jsPDF {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (need: number) => {
    if (y + need > pageHeight - margin - 8) {
      pdf.addPage();
      y = margin + 6;
      drawHeader();
    }
  };

  const drawHeader = () => {
    pdf.setFontSize(9);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(15, 76, 129);
    pdf.text('NITREP — UNIFIED REPORT GENERATOR', margin, 8);
    pdf.setTextColor(0, 0, 0);
    pdf.setDrawColor(200, 200, 200);
    pdf.line(margin, 10, pageWidth - margin, 10);
  };

  const drawFooter = (pageNum: number, totalPages: number) => {
    pdf.setFontSize(8);
    pdf.setTextColor(120, 120, 120);
    pdf.text(`Halaman ${pageNum} dari ${totalPages}`, pageWidth / 2, pageHeight - 6, { align: 'center' });
    pdf.text('NITREP Operational Report — Confidential', margin, pageHeight - 6);
    pdf.setTextColor(0, 0, 0);
  };

  const title = (t: string) => {
    ensureSpace(12);
    pdf.setFontSize(15);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(15, 76, 129);
    pdf.text(t, margin, y);
    pdf.setTextColor(0, 0, 0);
    y += 9;
  };

  const section = (t: string) => {
    ensureSpace(8);
    pdf.setFontSize(11);
    pdf.setFont('helvetica', 'bold');
    pdf.text(t, margin, y);
    y += 6;
  };

  const line = (t: string, bold = false, size = 10) => {
    ensureSpace(6);
    pdf.setFontSize(size);
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    const wrapped = pdf.splitTextToSize(t, contentWidth);
    pdf.text(wrapped, margin, y);
    y += (Array.isArray(wrapped) ? wrapped.length : 1) * (size * 0.42 + 1.2) + 0.5;
  };

  const table = (headers: string[], rows: string[][]) => {
    const colW = contentWidth / headers.length;
    ensureSpace(8);
    pdf.setFontSize(9);
    pdf.setFont('helvetica', 'bold');
    pdf.setFillColor(15, 76, 129);
    pdf.setTextColor(255, 255, 255);
    headers.forEach((h, i) => {
      pdf.rect(margin + i * colW, y, colW, 6, 'F');
      pdf.text(h, margin + i * colW + 2, y + 4);
    });
    pdf.setTextColor(0, 0, 0);
    y += 6;
    pdf.setFont('helvetica', 'normal');
    rows.forEach(row => {
      ensureSpace(6);
      row.forEach((cell, i) => {
        pdf.text(String(cell).slice(0, 40), margin + i * colW + 2, y + 4);
      });
      pdf.setDrawColor(220, 220, 220);
      pdf.line(margin, y + 6, pageWidth - margin, y + 6);
      y += 6;
    });
    y += 2;
  };

  drawHeader();
  y = margin + 6;

  title(report.identity.reportTitle);
  line(`Report ID: ${report.identity.reportId}`, true);
  line(`Template: ${report.identity.templateId} v${report.identity.templateVersion}`);
  line(`Kategori: ${report.identity.reportCategory}`);
  line(`Status: ${report.identity.lifecycle}`);
  line(`Tanggal: ${report.metadata.date} ${report.metadata.time}`.trim());
  line(`Lokasi: ${report.metadata.site}`);
  line(`Personil: ${report.metadata.personnel.join(', ') || '—'}`);
  if (report.metadata.weather) line(`Cuaca: ${report.metadata.weather}`);
  line(`Status Operasional: ${report.operationalStatus}`, true);
  y += 2;

  if (report.narrative?.summary) {
    section('Ringkasan');
    line(report.narrative.summary);
  }

  if (report.activity.description) {
    section('Aktivitas');
    line(report.activity.description);
  }

  if (report.findings.length) {
    section('Temuan');
    table(['Item', 'Observasi', 'Status'], report.findings.map(f => [f.item, `${f.observation}${f.measurement ? ` (${f.measurement})` : ''}`, f.status]));
  }

  if (Object.keys(report.technicalMeasurements).length) {
    section('Pengukuran Teknis');
    table(['Parameter', 'Nilai'], Object.entries(report.technicalMeasurements).map(([k, v]) => [k, String(v ?? '—')]));
  }

  if (report.actions.length) {
    section('Tindakan');
    report.actions.forEach(a => line(`- ${a.description}`));
  }

  if (report.recommendations.length) {
    section('Rekomendasi');
    report.recommendations.forEach(r => line(`- ${r.description}`));
  }

  if (report.narrative?.sections) {
    report.narrative.sections.forEach(s => {
      section(s.heading);
      line(s.body);
    });
  }

  if (report.attachments.length) {
    section('Dokumentasi');
    report.attachments.forEach(a => line(`- ${a.name} (${a.type})`));
  }

  if (report.narrative?.closing) {
    section('Penutup');
    line(report.narrative.closing);
  }

  const totalPages = pdf.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    pdf.setPage(i);
    drawFooter(i, totalPages);
  }

  return pdf;
}

export function downloadReportPdf(report: CanonicalReportObject, filename?: string): void {
  const pdf = renderReportPdf(report);
  pdf.save(filename || `Report_${report.identity.reportId}.pdf`);
}
