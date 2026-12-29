/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Export Engine
 * 
 * Menyediakan fungsi ekspor:
 * 1. PNG / JPG high-resolution (html-to-image)
 * 2. Standalone HTML mandiri (exportFullStandaloneHtml)
 * 3. Print Dialog native dengan CSS khusus (A4 Multi-page vs Continuous Long PDF)
 */

import { toPng, toJpeg } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { exportFullStandaloneHtml } from './htmlExport';
import { CanonicalReportState, DashboardTheme, DashboardBackground, DashboardFont } from '../schema/types';

export { exportFullStandaloneHtml };

/**
 * Ekspor elemen dashboard ke file gambar PNG resolusi tinggi
 */
export async function exportDashboardToPng(elementId = 'telin-visual-dashboard', filename = 'Telin_NIT_Daily_Report.png'): Promise<void> {
  const node = document.getElementById(elementId);
  if (!node) {
    throw new Error(`Elemen dengan ID "${elementId}" tidak ditemukan.`);
  }

  try {
    const dataUrl = await toPng(node, {
      quality: 0.95,
      pixelRatio: 2,
      backgroundColor: '#ffffff'
    });

    const link = document.createElement('a');
    link.download = filename;
    link.href = dataUrl;
    link.click();
  } catch (err) {
    console.error('Gagal mengekspor dashboard ke PNG:', err);
    throw err;
  }
}

/**
 * Ekspor elemen dashboard ke file gambar JPG
 */
export async function exportDashboardToJpeg(elementId = 'telin-visual-dashboard', filename = 'Telin_NIT_Daily_Report.jpg'): Promise<void> {
  const node = document.getElementById(elementId);
  if (!node) {
    throw new Error(`Elemen dengan ID "${elementId}" tidak ditemukan.`);
  }

  try {
    const dataUrl = await toJpeg(node, {
      quality: 0.92,
      pixelRatio: 2,
      backgroundColor: '#ffffff'
    });

    const link = document.createElement('a');
    link.download = filename;
    link.href = dataUrl;
    link.click();
  } catch (err) {
    console.error('Gagal mengekspor dashboard ke JPG:', err);
    throw err;
  }
}

/**
 * IMPROVEMENT 2 (Req #12): A4 PDF — klik -> langsung generate -> langsung
 * download .pdf (TANPA print dialog). Dashboard dirender ke canvas 2x,
 * lalu di-slice otomatis ke halaman A4 portrait.
 */
export async function exportDashboardA4Pdf(
  elementId = 'telin-visual-dashboard',
  filename = 'Telin_NIT_Daily_Report_A4.pdf'
): Promise<void> {
  const node = document.getElementById(elementId);
  if (!node) throw new Error(`Elemen dengan ID "${elementId}" tidak ditemukan.`);

  // EXP-002: JPEG (bukan PNG lossless) + alias gambar yang sama dipakai ulang
  // di setiap halaman supaya PDF tidak menyimpan gambar penuh berulang kali.
  const dataUrl = await toJpeg(node, { quality: 0.92, pixelRatio: 2, backgroundColor: '#ffffff' });

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  const img = new Image();
  img.src = dataUrl;
  await img.decode();

  const imgWidth = pageWidth;
  const imgHeight = (img.height * imgWidth) / img.width;

  let heightLeft = imgHeight;
  let position = 0;
  const imgAlias = 'nitrepDashboardA4';
  pdf.addImage(dataUrl, 'JPEG', 0, position, imgWidth, imgHeight, imgAlias, 'FAST');
  heightLeft -= pageHeight;
  while (heightLeft > 0) {
    position -= pageHeight;
    pdf.addPage();
    pdf.addImage(dataUrl, 'JPEG', 0, position, imgWidth, imgHeight, imgAlias, 'FAST');
    heightLeft -= pageHeight;
  }
  pdf.save(filename);
}

/**
 * Memicu dialog cetak native browser (Print to PDF).
 * Mode 'A4': Multi-page dengan page-break teratur.
 * Mode 'LONG': Continuous satu halaman panjang.
 * IMPROVEMENT 2 (Req #12): dipakai tombol "Cetak" — buka print dialog,
 * TIDAK mengunduh otomatis.
 */
export function triggerPrintDashboard(mode: 'A4' | 'LONG' = 'A4'): void {
  const body = document.body;
  if (mode === 'A4') {
    body.classList.add('print-a4-mode');
    body.classList.remove('print-long-mode');
  } else {
    body.classList.add('print-long-mode');
    body.classList.remove('print-a4-mode');
  }

  window.print();

  setTimeout(() => {
    body.classList.remove('print-a4-mode', 'print-long-mode');
  }, 1000);
}

/**
 * Delegasi ke engine standalone HTML
 */
export function exportStandaloneHtml(
  state: CanonicalReportState, 
  theme: DashboardTheme = 'PROFESSIONAL', 
  fontFamily: DashboardFont = 'Inter',
  background: DashboardBackground = 'PLAIN',
  zoomLevel = 100,
  filename?: string
): void {
  exportFullStandaloneHtml(state, theme, fontFamily, background, zoomLevel, filename);
}
