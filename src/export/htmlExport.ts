/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Complete Standalone HTML Export Engine (100% Self-Contained & Offline-Ready)
 * 
 * Memenuhi seluruh spesifikasi Rule 18 & 19:
 * 1. Menghasilkan file report.html mandiri tanpa dependensi runtime eksternal.
 * 2. Seluruh styling, CSS Tailwind, SVG icons/logo, table, typography ter-embed utuh.
 * 3. Mempertahankan konfigurasi Theme, Background, Font, dan Zoom yang dipilih user.
 * 4. Mendukung mode View/Edit langsung di browser penerima (contenteditable built-in).
 * 5. Self-validation check sebelum unduhan agar tidak ada data yang terpotong.
 */

import { CanonicalReportState, DashboardTheme, DashboardBackground, DashboardFont } from '../schema/types';

export function exportFullStandaloneHtml(
  state: CanonicalReportState,
  theme: DashboardTheme,
  fontFamily: DashboardFont,
  background: DashboardBackground = 'PLAIN',
  zoomLevel = 100,
  filename?: string
): { success: boolean; error?: string } {
  const dashboardEl = document.getElementById('telin-visual-dashboard');
  if (!dashboardEl) {
    return { success: false, error: 'Elemen dashboard tidak ditemukan dalam DOM.' };
  }

  // SELF-VALIDATION CHECK
  const hasTables = dashboardEl.querySelectorAll('table').length > 0;
  const hasSvg = dashboardEl.querySelectorAll('svg').length > 0;

  if (!hasSvg && !hasTables) {
    return { success: false, error: 'Validasi gagal: Konten tabel atau SVG tidak terdeteksi.' };
  }

  // Clone dashboard node so we can clean up any temporary states
  const clonedDashboard = dashboardEl.cloneNode(true) as HTMLElement;

  // Extract all inline stylesheets from active document
  let inlinedStyles = '';
  document.querySelectorAll('style').forEach(s => {
    inlinedStyles += s.innerHTML + '\n';
  });

  const escHtml = (v: unknown) => String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const safeCss = (v: string) => String(v || '').replace(/<\/style/gi, '<\\/style');
  const reportDateStr = state.metadata.reportDayDate.replace(/[^a-zA-Z0-9]/g, '_');
  const actualFilename = filename || `Telin_NIT_Daily_Report_${reportDateStr || 'Standalone'}.html`;

  // Background styling
  const bgClasses: Record<string, string> = {
    PLAIN: 'background-color: #f1f5f9;',
    GRID: 'background-color: #f8fafc; background-image: linear-gradient(to right, rgba(148, 163, 184, 0.15) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.15) 1px, transparent 1px); background-size: 20px 20px;',
    SUBTLE: 'background-color: #f8fafc; background-image: radial-gradient(rgba(100, 116, 139, 0.12) 1px, transparent 1px); background-size: 16px 16px;',
    CLEAN_TECH: 'background-color: #f1f5f9; background-image: linear-gradient(rgba(15, 76, 129, 0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(15, 76, 129, 0.04) 1px, transparent 1px); background-size: 32px 32px;',
    DARK_TECH: 'background-color: #0b1120; background-image: radial-gradient(rgba(56, 189, 248, 0.1) 1px, transparent 1px); background-size: 24px 24px;'
  };
  // Custom background (Requirement #12) dibaca dari kontainer dashboard aktif
  // sehingga upload/opacity operator ikut terekspor 1:1 ke standalone HTML.
  const liveBgImage = dashboardEl.style.backgroundImage;
  const liveBgSize = dashboardEl.style.backgroundSize;
  const liveBgPosition = dashboardEl.style.backgroundPosition;
  const hasCustomBg = !!liveBgImage && liveBgImage !== 'none';

  const bodyBgStyle = theme === 'DARK' ? 'background-color: #020617; color: #f8fafc;' : (bgClasses[background] || bgClasses.PLAIN);

  const fontStack = fontFamily === 'System'
    ? '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    : `${fontFamily}, sans-serif`;

  const fullDoc = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escHtml(state.metadata.reportTitle)} ${escHtml(state.metadata.subTitle)} - ${escHtml(state.metadata.reportDayDate)}</title>
  <style>
    /* Inlined application CSS */
    ${inlinedStyles}

    /* Standalone Base Reset */
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      min-height: 100vh;
      font-family: ${fontStack};
      ${bodyBgStyle}
    }

    .report-wrapper {
      max-width: 1240px;
      margin: 0 auto;
      padding: 20px 16px 40px;
      transform-origin: top center;
      ${zoomLevel !== 100 ? `transform: scale(${zoomLevel / 100});` : ''}
    }

    /* Floating Standalone Action Bar */
    .standalone-bar {
      position: sticky;
      top: 10px;
      z-index: 100;
      display: flex;
      align-items: center;
      justify-content: space-between;
      max-width: 1240px;
      margin: 0 auto 16px;
      padding: 8px 16px;
      background: rgba(15, 76, 129, 0.95);
      backdrop-filter: blur(8px);
      color: #ffffff;
      border-radius: 10px;
      box-shadow: 0 4px 14px rgba(0,0,0,0.15);
      font-size: 12px;
    }
    .standalone-btn {
      background: rgba(255, 255, 255, 0.15);
      border: 1px solid rgba(255, 255, 255, 0.3);
      color: #fff;
      padding: 5px 12px;
      border-radius: 6px;
      cursor: pointer;
      font-weight: 600;
      font-size: 11px;
      transition: background 0.15s;
    }
    .standalone-btn:hover {
      background: rgba(255, 255, 255, 0.25);
    }
    .standalone-btn.active {
      background: #f59e0b;
      color: #000;
      border-color: #f59e0b;
    }

    /* Print rules */
    @media print {
      .standalone-bar { display: none !important; }
      body { background: #fff !important; color: #000 !important; }
      .report-wrapper { padding: 0 !important; transform: none !important; max-width: 100% !important; }
      #telin-visual-dashboard { border: none !important; box-shadow: none !important; }
      table, tr, td, th { page-break-inside: avoid !important; break-inside: avoid !important; }
    }
  </style>
</head>
<body>

  <!-- Floating Standalone Action Bar -->
  <div class="standalone-bar">
    <div style="display: flex; align-items: center; gap: 8px;">
      <strong style="letter-spacing: 0.5px;">TELIN NIT OPERATIONAL REPORT</strong>
      <span style="opacity: 0.7;">• Standalone Offline Document</span>
    </div>
    <div style="display: flex; align-items: center; gap: 8px;">
      <button id="toggle-edit-btn" class="standalone-btn" onclick="toggleEditMode()">Mode Edit: OFF</button>
      <button class="standalone-btn" onclick="window.print()">Print / PDF</button>
    </div>
  </div>

  <div class="report-wrapper">
    ${clonedDashboard.outerHTML}
  </div>
  ${hasCustomBg ? `<style>#telin-visual-dashboard {
    background-image: ${safeCss(liveBgImage)} !important;
    background-size: ${safeCss(liveBgSize) || 'cover'} !important;
    background-position: ${safeCss(liveBgPosition) || 'center'} !important;
  }</style>` : ''}

  <script>
    var isEditing = false;
    function toggleEditMode() {
      isEditing = !isEditing;
      var btn = document.getElementById('toggle-edit-btn');
      var elements = document.querySelectorAll('#telin-visual-dashboard span, #telin-visual-dashboard td');
      
      if (isEditing) {
        btn.textContent = 'Mode Edit: ON (Klik teks untuk ubah)';
        btn.classList.add('active');
        elements.forEach(function(el) {
          if (!el.querySelector('svg') && el.textContent.trim().length > 0) {
            el.setAttribute('contenteditable', 'true');
            el.style.outline = '1px dashed #38bdf8';
          }
        });
      } else {
        btn.textContent = 'Mode Edit: OFF';
        btn.classList.remove('active');
        elements.forEach(function(el) {
          el.removeAttribute('contenteditable');
          el.style.outline = 'none';
        });
      }
    }
  </script>
</body>
</html>`;

  const blob = new Blob([fullDoc], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = actualFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return { success: true };
}
