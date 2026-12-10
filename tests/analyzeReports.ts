/**
 * REPORT KNOWLEDGE BASE ANALYZER (Requirement #40, #55, #68)
 *
 * Membedah seluruh file di "contoh inputan laporan tim" menjadi:
 *  1. Statistik frekuensi token (kandidat terminology)
 *  2. Kandidat entity: site / ruangan / equipment (frasa berulang)
 *  3. Kandidat metric + unit (baris berisi angka)
 *  4. Pola negasi third-party yang dipakai tim
 *  5. Typo berulang (kata mirip kata lain, jarak Levenshtein kecil)
 *  6. COVERAGE TEST: seberapa banyak segmen yang SUDAH dipahami parser
 *     sekarang, dan segmen mana yang belum (-> backlog enrichment)
 *
 * Jalankan: npm run analyze:reports
 * Output   : docs/REPORT_ANALYSIS.md (deterministik, bisa di-diff antar versi)
 */

import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import { parseRawOperationalReport } from '../src/parser/masterParser';
import { extractFactsFromText } from '../src/parser/semantic/naturalLanguageExtractor';

const REPORT_DIR = join(process.cwd(), 'contoh inputan laporan tim');
const OUT_DIR = join(process.cwd(), 'docs');

// -------------------------------------------------------------
// Util
// -------------------------------------------------------------

const STOPWORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'pada', 'dengan', 'the', 'a',
  'no', 'ada', 'tidak', 'sudah', 'sudah', 'saya', 'pak', 'terima', 'kasih',
  'pagi', 'siang', 'malam', 'selamat', 'hasil', 'otdr', 'jam', 'wita'
]);

interface TokenStat { word: string; count: number; }

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9°%\s.-]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 1 && !/^\d/.test(w) && !STOPWORDS.has(w));
}

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[m][n];
}

// -------------------------------------------------------------
// Analisa
// -------------------------------------------------------------

function analyze(): void {
  if (!existsSync(REPORT_DIR)) {
    console.error('Folder "contoh inputan laporan tim" tidak ditemukan.');
    process.exit(1);
  }

  const files = readdirSync(REPORT_DIR).filter(f => /\.(txt|md|log)$/i.test(f));
  if (files.length === 0) {
    console.error('Tidak ada file .txt/.md/.log di folder contoh laporan.');
    process.exit(1);
  }

  console.log(`Membedah ${files.length} file laporan tim...\n`);

  const tokenFreq = new Map<string, number>();
  const capPhrases = new Map<string, number>();
  const metricLines: Array<{ file: string; line: string; units: string[] }> = [];
  const negationPatterns: string[] = [];
  const allSegments: Array<{ file: string; seg: string }> = [];

  for (const file of files) {
    const raw = readFileSync(join(REPORT_DIR, file), 'utf-8');

    // --- Token frequency ---
    for (const w of tokenize(raw)) {
      tokenFreq.set(w, (tokenFreq.get(w) || 0) + 1);
    }

    // --- Frasa berkapital (entity candidate: site/equipment/system) ---
    for (const m of raw.matchAll(/\b[A-Z][A-Za-z0-9-]*(?:\s+[A-Z][A-Za-z0-9-]*){0,3}\b/g)) {
      const phrase = m[0].trim();
      if (phrase.length >= 3) capPhrases.set(phrase, (capPhrases.get(phrase) || 0) + 1);
    }

    // --- Baris metric (mengandung angka) ---
    for (const line of raw.split('\n')) {
      if (/\d/.test(line) && line.trim().length > 3) {
        const units = [...line.matchAll(/\d+(?:[.,]\d+)?\s*(°?\s*C|dBm|dB|mA|V\b|kVA|A\b|%|L\b|km|WITA|orang|ch|channel)/gi)].map(u => u[1].toUpperCase());
        metricLines.push({ file, line: line.trim(), units });
      }
    }

    // --- Pola negasi / third-party ---
    for (const line of raw.split('\n')) {
      if (/pihak|party|galian|mencurigakan|tamu/i.test(line)) {
        negationPatterns.push(`[${file}] ${line.trim()}`);
      }
    }

    // --- Segments utk coverage test ---
    const extraction = extractFactsFromText(raw);
    const st = parseRawOperationalReport(raw);
    const mapped = extraction.facts.length;
    const total = extraction.facts.length + extraction.unmatchedSegments.length;
    allSegments.push({ file, seg: `${mapped}/${total} fakta terpetakan; scope=${st.visibility?.reportScopeLabel}` });
  }

  // --- Typo detection: pasangan kata dgn similarity >= 0.8, salah satu freq rendah ---
  const words = [...tokenFreq.entries()].sort((a, b) => b[1] - a[1]);
  const typoPairs: Array<{ rare: string; common: string; score: number }> = [];
  for (let i = 0; i < words.length; i++) {
    for (let j = 0; j < i; j++) {
      const [common, cFreq] = words[j];
      const [rare, rFreq] = words[i];
      if (rFreq >= cFreq) continue;
      const dist = levenshtein(rare, common);
      const score = 1 - dist / Math.max(rare.length, common.length);
      if (score >= 0.8 && dist > 0) {
        typoPairs.push({ rare, common, score });
        break;
      }
    }
  }

  // -------------------------------------------------------------
  // Render laporan
  // -------------------------------------------------------------

  const top = (map: Map<string, number>, n: number) =>
    [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);

  let md = `# REPORT KNOWLEDGE BASE ANALYSIS\n\n`;
  md += `> Dihasilkan otomatis oleh \`npm run analyze:reports\`. Jangan edit manual — jalankan ulang setelah menambah contoh laporan.\n\n`;
  md += `Sumber: ${files.length} file dari folder \`contoh inputan laporan tim/\`\n\n`;

  md += `## 1. COVERAGE PARSER SAAT INI\n\n`;
  md += `| File | Coverage |\n|---|---|\n`;
  for (const s of allSegments) md += `| ${s.file} | ${s.seg} |\n`;

  md += `\n## 2. TERMINOLOGY TERBANYAK (kandidat controlled vocabulary)\n\n`;
  md += `| Kata | Frekuensi |\n|---|---|\n`;
  for (const [w, c] of top(tokenFreq, 40)) md += `| ${w} | ${c} |\n`;

  md += `\n## 3. KANDIDAT ENTITY (frasa berkapital berulang)\n\n`;
  md += `| Frasa | Frekuensi |\n|---|---|\n`;
  for (const [p, c] of top(capPhrases, 30).filter(([, c]) => c >= 2)) md += `| ${p} | ${c} |\n`;

  md += `\n## 4. KANDIDAT METRIC + UNIT\n\n`;
  md += `| File | Baris contoh | Unit terdeteksi |\n|---|---|---|\n`;
  for (const m of metricLines.slice(0, 40)) {
    md += `| ${m.file} | \`${m.line.slice(0, 70)}\` | ${m.units.join(', ') || '-'} |\n`;
  }

  md += `\n## 5. POLA THIRD-PARTY / NEGASI DIPAKAI TIM\n\n`;
  for (const p of negationPatterns) md += `- ${p}\n`;
  if (negationPatterns.length === 0) md += `- (tidak ditemukan)\n`;

  md += `\n## 6. KANDIDAT TYPO BERULANG (perlu alias di knowledge layer)\n\n`;
  md += `| Kata jarang | Kemiripan dengan | Score |\n|---|---|---|\n`;
  for (const t of typoPairs.slice(0, 20)) {
    md += `| ${t.rare} | ${t.common} | ${t.score.toFixed(2)} |\n`;
  }
  if (typoPairs.length === 0) md += `| (tidak ada kandidat typo) | | |\n`;

  md += `\n## 7. REKOMENDASI ENRICHMENT KNOWLEDGE LAYER\n\n`;
  md += `- Tambahkan alias baru dari kolom "Kata jarang" di atas ke \`siteRegistry.ts\` bila merujuk site/ruangan.\n`;
  md += `- Unit yang belum didukung parser akan terlihat di kolom Unit pada bagian 4 — tambahkan ke \`extractEnvironmentFact\`/\`thresholdEngine\`.\n`;
  md += `- Variasi kalimat third-party di bagian 5 harus menghasilkan state berbeda — sudah tercakup di test semantic.\n`;

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, 'REPORT_ANALYSIS.md'), md);
  console.log(md);
  console.log(`\n📄 Laporan lengkap tersimpan: docs/REPORT_ANALYSIS.md`);
}

analyze();
