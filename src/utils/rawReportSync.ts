/**
 * Sinkronisasi teks RAW REPORT INPUT saat pengguna mengedit langsung di dashboard.
 *
 * Strategi:
 * 1. Best-effort generik: nilai lama dicari di teks (varian koma/titik, tanda +)
 *    sebagai token utuh (bukan bagian dari angka lain) dan diganti pada kemunculan
 *    pertama.
 * 2. Jika path field diberikan (argumen ke-2), gunakan strategi spesifik per
 *    bagian agar edit mengenai baris/segmen yang benar (tanggal, cuaca, TX/RX
 *    per kanal, PFE, site, BBM) dan tidak merusak teks lain.
 *
 * Signature yang didukung:
 *   syncRawReportText(rawText, oldValue, newValue)
 *   syncRawReportText(rawText, path, oldValue, newValue)
 */

export type RawSyncValue = string | number | boolean | null | undefined;

function toNumber(v: RawSyncValue): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const n = Number(v.replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function candidateOldStrings(oldValue: RawSyncValue): string[] {
  const out: string[] = [];
  if (oldValue === null || oldValue === undefined) return out;
  if (typeof oldValue === 'object') return out;
  const base = String(oldValue);
  out.push(base);
  if (base.includes('.')) out.push(base.replace('.', ','));
  if (base.includes(',')) out.push(base.replace(',', '.'));
  const n = toNumber(oldValue);
  if (n !== null && n >= 0 && !base.startsWith('+') && !base.startsWith('-')) {
    out.push('+' + base);
    if (base.includes('.')) out.push('+' + base.replace('.', ','));
    if (base.includes(',')) out.push('+' + base.replace(',', '.'));
  }
  return Array.from(new Set(out.filter(s => s !== '')));
}

function formatLike(newValue: RawSyncValue, template: string): string {
  if (newValue === null || newValue === undefined) return '';
  let s = String(newValue);
  if (template.includes(',') && s.includes('.')) s = s.replace('.', ',');
  if (template.includes('.') && s.includes(',')) s = s.replace(',', '.');
  const n = toNumber(newValue);
  const templatePositive = template.trim().startsWith('+');
  if (templatePositive && n !== null && n >= 0 && !s.startsWith('+')) s = '+' + s;
  if (!templatePositive && s.startsWith('+')) s = s.slice(1);
  return s;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Cari indeks kemunculan token utuh (tidak bagian dari angka/teks lain).
function findTokenIndex(text: string, cand: string): number {
  const escaped = escapeRegex(cand);
  // batas: tidak didahului/diikuti oleh huruf, angka, koma, titik, +, -
  const re = new RegExp('(?<![A-Za-z0-9.,+-])' + escaped + '(?![A-Za-z0-9.,+-])', 'i');
  const m = text.match(re);
  if (!m || m.index === undefined) return -1;
  return m.index;
}

function genericSync(rawText: string, oldValue: RawSyncValue, newValue: RawSyncValue): string {
  if (rawText == null) return rawText ?? '';
  if (oldValue === newValue) return rawText;
  if (typeof oldValue === 'object' || typeof newValue === 'object') {
    if (!(typeof oldValue !== 'object' || oldValue === null)) return rawText;
  }
  const cands = candidateOldStrings(oldValue);
  // pilih kandidat yang muncul sebagai token utuh, dengan prioritas kandidat
  // yang lebih panjang (lebih spesifik).
  let bestIdx = -1;
  let bestCand: string | null = null;
  const sorted = [...cands].sort((a, b) => b.length - a.length);
  for (const c of sorted) {
    const idx = findTokenIndex(rawText, c);
    if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
      bestIdx = idx;
      bestCand = c;
      break;
    }
  }
  // fallback: indexOf biasa jika tidak ada token boundary yang cocok
  if (!bestCand) {
    for (const c of sorted) {
      const idx = rawText.indexOf(c);
      if (idx !== -1) { bestCand = c; bestIdx = idx; break; }
    }
  }
  if (!bestCand || bestIdx === -1) return rawText;
  const replacement = formatLike(newValue, bestCand);
  return rawText.slice(0, bestIdx) + replacement + rawText.slice(bestIdx + bestCand.length);
}

// ---------- Strategi spesifik per path ----------

function sectionBounds(lines: string[], startRe: RegExp, endRes: RegExp[]): { start: number; end: number } {
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    if (startRe.test(lines[i])) { start = i; break; }
  }
  if (start === -1) return { start: 0, end: lines.length };
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (endRes.some(r => r.test(lines[i]))) { end = i; break; }
  }
  return { start, end };
}

function replaceNumberTokenInLine(line: string, newValue: RawSyncValue): string {
  const m = line.match(/([+-]?\s*\d+(?:[.,]\d+)?)/);
  if (!m || m.index === undefined) return line;
  const token = m[0];
  const leadingWs = token.match(/^\s*/)?.[0] || '';
  const replacement = leadingWs + formatLike(newValue, token.trim());
  return line.slice(0, m.index) + replacement + line.slice(m.index + token.length);
}

function replaceNumberAfterKeyword(line: string, kw: RegExp, newValue: RawSyncValue): string {
  const m = line.match(kw);
  if (!m || m.index === undefined) return replaceNumberTokenInLine(line, newValue);
  const rest = line.slice(m.index + m[0].length);
  const numMatch = rest.match(/([+-]?\s*\d+(?:[.,]\d+)?)/);
  if (!numMatch || numMatch.index === undefined) return line;
  const token = numMatch[0];
  const leadingWs = token.match(/^\s*/)?.[0] || '';
  const replacement = leadingWs + formatLike(newValue, token.trim());
  const absIdx = m.index + m[0].length + numMatch.index;
  return line.slice(0, absIdx) + replacement + line.slice(absIdx + token.length);
}

function syncByPath(rawText: string, path: string, oldValue: RawSyncValue, newValue: RawSyncValue): string {
  const lines = rawText.split('\n');

  // metadata.reportDayDate
  if (path === 'metadata.reportDayDate') {
    // coba generik dulu
    const g = genericSync(rawText, oldValue, newValue);
    if (g !== rawText) return g;
    // ganti token tanggal pertama yang cocok pola tanggal
    const dateRe = /(?:Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)[,\s]+\d{1,2}[,\s]+(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember|January|February|March|April|May|June|July|August|September|October|November|December)[,\s]+\d{4}/i;
    const m = rawText.match(dateRe);
    if (m && m.index !== undefined) {
      return rawText.slice(0, m.index) + String(newValue) + rawText.slice(m.index + m[0].length);
    }
    const dateRe2 = /\d{1,2}\s+(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember|January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}/i;
    const m2 = rawText.match(dateRe2);
    if (m2 && m2.index !== undefined) {
      return rawText.slice(0, m2.index) + String(newValue) + rawText.slice(m2.index + m2[0].length);
    }
    return rawText;
  }

  // metadata.weather
  if (path === 'metadata.weather') {
    const g = genericSync(rawText, oldValue, newValue);
    if (g !== rawText) return g;
    const oldWord = String(oldValue ?? '').trim().split(/\s+/).pop() || '';
    const newWord = String(newValue ?? '').trim().split(/\s+/).pop() || '';
    if (oldWord && newWord) {
      const idx = rawText.toLowerCase().indexOf(oldWord.toLowerCase());
      if (idx !== -1) {
        // tentukan case
        const matched = rawText.slice(idx, idx + oldWord.length);
        let rep = newWord;
        if (matched === matched.toLowerCase()) rep = newWord.toLowerCase();
        else if (matched === matched.toUpperCase()) rep = newWord.toUpperCase();
        return rawText.slice(0, idx) + rep + rawText.slice(idx + oldWord.length);
      }
    }
    return rawText;
  }

  // optical channels
  const optMatch = path.match(/^optical\.(seaUs|igg|dwdm|nokia)Channels\.(\d+)\.(txPower|rxPower)$/);
  if (optMatch) {
    const sec = optMatch[1];
    const idx = parseInt(optMatch[2], 10);
    const field = optMatch[3];
    const secName = sec === 'seaUs' ? 'SEA' : sec === 'igg' ? 'IGG' : sec === 'nokia' ? 'NOKIA' : 'DWDM';
    const startRe = sec === 'seaUs' ? /SEA.?US/i : sec === 'igg' ? /IGG/i : sec === 'nokia' ? /NOKIA|MAMI/i : /DWDM/i;
    const endRes = [/PFE/i, /A\.\s*Lokasi/i, /BBM/i, /^={3,}$/];
    const { start, end } = sectionBounds(lines, startRe, endRes);
    const tokenRe = field === 'txPower' ? /\*\s*TX\s*:/i : /\*\s*RX\s*:/i;
    const targetLines: number[] = [];
    for (let i = start; i < end; i++) {
      if (tokenRe.test(lines[i])) targetLines.push(i);
    }
    const li = targetLines[idx];
    if (li !== undefined) {
      lines[li] = replaceNumberTokenInLine(lines[li], newValue);
      return lines.join('\n');
    }
    // fallback generik
    return genericSync(rawText, oldValue, newValue);
  }

  // pfe seaUs total / converters
  if (path === 'pfe.seaUsTotal.currentMa') {
    const { start, end } = sectionBounds(lines, /PFE\s*SEA/i, [/PFE\s*BIFROST/i, /A\.\s*Lokasi/i, /^={3,}$/]);
    for (let i = start; i < end; i++) {
      if (/\*mA\s*:/i.test(lines[i])) { lines[i] = replaceNumberTokenInLine(lines[i], newValue); return lines.join('\n'); }
    }
  }
  if (path === 'pfe.seaUsTotal.voltageV') {
    const { start, end } = sectionBounds(lines, /PFE\s*SEA/i, [/PFE\s*BIFROST/i, /A\.\s*Lokasi/i, /^={3,}$/]);
    for (let i = start; i < end; i++) {
      if (/\*V\s*:/i.test(lines[i])) { lines[i] = replaceNumberTokenInLine(lines[i], newValue); return lines.join('\n'); }
    }
  }
  const convMatch = path.match(/^pfe\.seaUsConverters\.(\d+)\.(currentMa|voltageV)$/);
  if (convMatch) {
    const ci = parseInt(convMatch[1], 10);
    const field = convMatch[2];
    const { start, end } = sectionBounds(lines, /PFE\s*SEA/i, [/PFE\s*BIFROST/i, /A\.\s*Lokasi/i, /^={3,}$/]);
    let convStart = -1;
    for (let i = start; i < end; i++) {
      const mm = lines[i].match(/Conv\s*(\d+)/i);
      if (mm && parseInt(mm[1], 10) === ci + 1) { convStart = i; break; }
    }
    if (convStart !== -1) {
      let convEnd = end;
      for (let i = convStart + 1; i < end; i++) {
        if (/\*\s*Conv\s*\d/i.test(lines[i])) { convEnd = i; break; }
      }
      for (let i = convStart; i < convEnd; i++) {
        if (field === 'currentMa' && /mA/i.test(lines[i])) {
          lines[i] = replaceNumberAfterKeyword(lines[i], /mA/i, newValue);
          return lines.join('\n');
        }
        if (field === 'voltageV' && /\bV\b/i.test(lines[i]) && !/mA/i.test(lines[i])) {
          lines[i] = replaceNumberTokenInLine(lines[i], newValue);
          return lines.join('\n');
        }
      }
      // fallback: cari baris dengan mA
      for (let i = convStart; i < convEnd; i++) {
        if (field === 'currentMa' && /mA/i.test(lines[i])) {
          lines[i] = replaceNumberAfterKeyword(lines[i], /mA/i, newValue);
          return lines.join('\n');
        }
      }
    }
  }

  // siteCondition temperature
  const siteTempMatch = path.match(/^siteCondition\.(\d+)\.temperatureC$/);
  if (siteTempMatch) {
    const si = parseInt(siteTempMatch[1], 10);
    const re = /-?\d+(?:[.,]\d+)?\s*°C/g;
    const matches: RegExpExecArray[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(rawText)) !== null) matches.push(m);
    if (matches[si]) {
      const m0 = matches[si];
      const token = m0[0];
      const numPart = token.replace(/\s*°C/i, '');
      const replacementNum = formatLike(newValue, numPart);
      const replacement = replacementNum + token.slice(numPart.length);
      return rawText.slice(0, m0.index) + replacement + rawText.slice(m0.index + token.length);
    }
  }

  // bbmGenset daily/main tank
  const bbmMatch = path.match(/^bbmGenset\.(\d+)\.(dailyTankLiters|mainTankLiters)$/);
  if (bbmMatch) {
    const bi = parseInt(bbmMatch[1], 10);
    const field = bbmMatch[2];
    const labelRe = field === 'dailyTankLiters' ? /Daily\s*tank/i : /Main\s*tank/i;
    const targetLines: number[] = [];
    for (let i = 0; i < lines.length; i++) {
      if (labelRe.test(lines[i])) targetLines.push(i);
    }
    const li = targetLines[bi];
    if (li !== undefined) {
      lines[li] = replaceNumberTokenInLine(lines[li], newValue);
      return lines.join('\n');
    }
  }

  // fallback
  return genericSync(rawText, oldValue, newValue);
}

export function syncRawReportText(rawText: any, a: any, b?: any, c?: any): string {
  let path: string | undefined;
  let oldValue: RawSyncValue;
  let newValue: RawSyncValue;
  if (c !== undefined) {
    path = String(a);
    oldValue = b;
    newValue = c;
  } else {
    oldValue = a;
    newValue = b;
  }

  if (rawText == null) return rawText ?? '';
  if (path) {
    return syncByPath(String(rawText), path, oldValue, newValue);
  }
  return genericSync(String(rawText), oldValue, newValue);
}

export const syncRawReportInput = syncRawReportText;
export const syncRawText = syncRawReportText;
export const applyEditToRawReport = syncRawReportText;
export const applyDashboardEditToRawText = syncRawReportText;
export const updateRawReportText = syncRawReportText;
export const updateRawReportInput = syncRawReportText;

export default syncRawReportText;
