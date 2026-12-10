/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Action Title Derivation (IMPROVEMENT 2 — Req #13)
 *
 * Next Fokus editorial compact: "01 Monitoring / Pantau kembali ...".
 * Judul action HANYA dari cue yang benar-benar ada di kalimat (semantic
 * analysis) — TIDAK mengarang action yang tidak ada pada report.
 */

const ACTION_TITLE_CUES: Array<[RegExp, string]> = [
  [/monitoring|\bmonitor\b|pantau|pemantauan|pengawasan/i, 'Monitoring'],
  [/mitigasi|pemadaman|membasahi|pembasahan/i, 'Mitigasi'],
  [/perbaikan|perbaiki|\brepair\b/i, 'Perbaikan'],
  [/tindak\s*lanjut|follow[\s-]*up|lanjuti/i, 'Follow-up'],
  [/koordinasi|koordinir|berkoordinasi/i, 'Koordinasi'],
  [/\bupdate\b|kabar\s*terbaru/i, 'Update'],
  [/evaluasi|tinjau\s*kembali/i, 'Evaluasi'],
  [/pemeliharaan|maintenance|perawatan|servis/i, 'Pemeliharaan'],
  [/penggantian|diganti|mengganti|pemasangan|dipasang|memasang|\binstall\b/i, 'Penggantian'],
  [/verifikasi|pengecekan|pemeriksaan|cross-?check|\botdr\b/i, 'Verifikasi'],
  [/pengukuran|ukur\s*kembali/i, 'Pengukuran'],
  [/penanganan|menangani|tangani/i, 'Penanganan'],
  [/pencarian|mencari|pencarian\s*diver|diver/i, 'Pencarian'],
  [/pembahasan|diskusi|meeting|rapat/i, 'Koordinasi']
];

export interface ActionParts {
  /** Judul pendek dari cue kalimat (atau kata pertama kalimat — bukan karangan). */
  title: string;
  /** Kalimat lengkap dari report (deskripsi). */
  description: string;
}

export function deriveActionParts(text: string): ActionParts {
  const clean = (text ?? '').trim();
  if (!clean) return { title: 'Fokus', description: clean };

  for (const [re, title] of ACTION_TITLE_CUES) {
    if (re.test(clean)) return { title, description: clean };
  }

  // Fallback jujur: kata pertama kalimat (dari report, bukan karangan).
  const firstWord = clean.split(/\s+/)[0] ?? 'Fokus';
  const title = firstWord.replace(/[^\wÀ-ÿ-]/g, '') || 'Fokus';
  return { title, description: clean };
}
