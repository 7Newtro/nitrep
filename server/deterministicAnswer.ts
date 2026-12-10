/**
 * Telin NIT Operational Report Intelligence Dashboard
 * GROUNDED DETERMINISTIC ANSWER ENGINE (server-side, tanpa AI)
 *
 * Kontrak integritas:
 *   - Jawaban HANYA disusun dari `reportSummary` yang dikirim klien (state
 *     kanonikal hasil parser untuk sesi laporan aktif).
 *   - TIDAK ADA nilai operasional, lokasi, atau equipment literal di modul ini.
 *   - Bila data tidak ada di laporan, jawab jujur "tidak tersedia" — jangan
 *     menebak dan jangan memakai contoh dari dokumentasi.
 *   - Rujukan standar (ASHRAE TC 9.9, ITU-T G.650.3, ISO/IEC 30134-2) hanya
 *     dipakai sebagai NAMA standar, bukan sebagai nilai hasil pengukuran.
 *
 * Modul ini murni (tanpa I/O) supaya dapat diuji tanpa jaringan/API key.
 */

type AnyRecord = Record<string, any>;

export const NO_SESSION_DATA_REPLY =
  'Belum ada laporan aktif pada sesi ini. Muat atau generate laporan terlebih dahulu, lalu tanyakan kembali. Tidak ada nilai yang ditambahkan oleh sistem.';

const NOT_AVAILABLE_PREFIX = 'Data tersebut tidak tersedia pada laporan sesi ini.';

function isRecord(value: unknown): value is AnyRecord {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isPresent(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim() !== '' && value.trim() !== '—';
  return true;
}

function statusLabel(value: unknown): string {
  return isPresent(value) ? String(value).replace(/_/g, ' ') : 'tidak dilaporkan';
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function formatNumber(value: number): string {
  // Tampilkan apa adanya dari laporan; pemisah ribuan hanya kosmetik tampilan.
  return new Intl.NumberFormat('id-ID').format(value);
}

function opticalRows(summary: AnyRecord): string[] {
  const optical = isRecord(summary.optical) ? summary.optical : {};
  const rows: string[] = [];

  const collect = (channels: unknown, kind: 'TX/RX' | 'DWDM'): void => {
    if (!Array.isArray(channels)) return;
    for (const channel of channels) {
      if (!isRecord(channel)) continue;
      const tx = numberOrNull(channel.txPower);
      const rx = numberOrNull(channel.rxPower);
      if (tx === null && rx === null) continue;

      const label = isPresent(channel.name)
        ? String(channel.name)
        : isPresent(channel.direction)
          ? String(channel.direction)
          : 'kanal';
      const group = kind === 'DWDM' && isPresent(channel.lineGroup) ? ` (${channel.lineGroup})` : '';
      const txText = tx === null ? 'TX tidak dilaporkan' : `TX ${tx} dBm`;
      const rxText = rx === null ? 'RX tidak dilaporkan' : `RX ${rx} dBm`;
      rows.push(`- ${label}${group}: ${txText}, ${rxText} — status ${statusLabel(channel.status)}`);
    }
  };

  collect(optical.seaUsChannels, 'TX/RX');
  collect(optical.iggChannels, 'TX/RX');
  collect(optical.dwdmChannels, 'DWDM');
  return rows;
}

function roomRows(summary: AnyRecord): string[] {
  if (!Array.isArray(summary.siteCondition)) return [];
  const rows: string[] = [];
  for (const room of summary.siteCondition) {
    if (!isRecord(room)) continue;
    const temp = numberOrNull(room.temperatureC);
    const humidity = numberOrNull(room.humidityPct);
    if (temp === null && humidity === null) continue;

    const site = isPresent(room.locationGroup) ? String(room.locationGroup) : 'Site tidak disebut';
    const name = isPresent(room.roomName) ? String(room.roomName) : 'ruangan tidak disebut';
    const parts: string[] = [];
    if (temp !== null) parts.push(`${temp} °C`);
    if (humidity !== null) parts.push(`kelembapan ${humidity}%`);
    rows.push(`- ${site} / ${name}: ${parts.join(', ')} — status ${statusLabel(room.status)}`);
  }
  return rows;
}

function fuelRows(summary: AnyRecord): string[] {
  if (!Array.isArray(summary.bbmGenset)) return [];
  const rows: string[] = [];
  for (const item of summary.bbmGenset) {
    if (!isRecord(item)) continue;
    const daily = numberOrNull(item.dailyTankLiters);
    const main = numberOrNull(item.mainTankLiters);
    if (daily === null && main === null) continue;

    const location = isPresent(item.locationName) ? String(item.locationName) : 'lokasi tidak disebut';
    const parts: string[] = [];
    if (daily !== null) parts.push(`daily tank ${formatNumber(daily)} L`);
    if (main !== null) parts.push(`main tank ${formatNumber(main)} L`);
    rows.push(`- ${location}: ${parts.join(', ')}`);
  }
  return rows;
}

function securityRows(summary: AnyRecord): string[] {
  const rows: string[] = [];
  if (Array.isArray(summary.bmhSecurity)) {
    for (const item of summary.bmhSecurity) {
      if (!isRecord(item)) continue;
      if (!isPresent(item.statusText) || String(item.statusText).trim() === '—') continue;
      rows.push(
        `- ${isPresent(item.itemName) ? item.itemName : 'item OSP'}: ${item.statusText} — status ${statusLabel(item.status)}`
      );
    }
  }

  const onDuty = isRecord(summary.onDuty) ? summary.onDuty : {};
  const lists: string[] = [];
  if (Array.isArray(onDuty.nitManado) && onDuty.nitManado.length > 0) {
    lists.push(`- NIT Manado on duty: ${onDuty.nitManado.join(', ')}`);
  }
  if (Array.isArray(onDuty.patroli) && onDuty.patroli.length > 0) {
    lists.push(`- Patroli on duty: ${onDuty.patroli.join(', ')}`);
  }
  return [...rows, ...lists];
}

function executiveSnapshot(summary: AnyRecord): string[] {
  const exec = isRecord(summary.executiveSummary) ? summary.executiveSummary : {};
  const map: Array<{ status: string; note: string; label: string }> = [
    { status: 'seaUsStatus', note: 'seaUsNote', label: 'SEA-US' },
    { status: 'iggStatus', note: 'iggNote', label: 'IGG' },
    { status: 'dwdmStatus', note: 'dwdmNote', label: 'DWDM' },
    { status: 'pfeSeaUsStatus', note: 'pfeSeaUsNote', label: 'PFE SEA-US' },
    { status: 'pfeBifrostStatus', note: 'pfeBifrostNote', label: 'PFE BIFROST' },
    { status: 'sitePowerStatus', note: 'sitePowerNote', label: 'Catudaya site' },
    { status: 'ospBmhStatus', note: 'ospBmhNote', label: 'OSP/BMH' }
  ];

  const rows: string[] = [];
  for (const entry of map) {
    const status = exec[entry.status];
    if (!isPresent(status) || String(status) === 'NO_DATA') continue;
    const note = isPresent(exec[entry.note]) ? ` — ${exec[entry.note]}` : '';
    rows.push(`- ${entry.label}: ${statusLabel(status)}${note}`);
  }
  return rows;
}

function hasReportContent(summary: AnyRecord): boolean {
  return (
    opticalRows(summary).length > 0 ||
    roomRows(summary).length > 0 ||
    fuelRows(summary).length > 0 ||
    securityRows(summary).length > 0 ||
    executiveSnapshot(summary).length > 0 ||
    (Array.isArray(summary.conclusion) && summary.conclusion.length > 0) ||
    isPresent(summary.metadata?.reportDayDate)
  );
}

function answerOptical(summary: AnyRecord): string {
  const rows = opticalRows(summary);
  if (rows.length === 0) {
    return `${NOT_AVAILABLE_PREFIX} Tidak ada nilai TX/RX atau kanal DWDM yang dilaporkan pada sesi ini.`;
  }
  return [
    'Nilai optik yang dilaporkan pada laporan sesi ini:',
    ...rows,
    '',
    'Angka di atas diambil langsung dari laporan operator. Rujukan ambang batas yang dipakai aplikasi adalah Telin Subsea NOC Optical Standard Instruction dan ITU-T G.650.3; band persisnya dapat dilihat pada panel Threshold.'
  ].join('\n');
}

function answerEnvironment(summary: AnyRecord, asksGuidance: boolean): string {
  const rows = roomRows(summary);
  if (rows.length === 0) {
    return `${NOT_AVAILABLE_PREFIX} Tidak ada suhu atau kelembapan ruangan yang dilaporkan pada sesi ini.`;
  }
  const lines = ['Kondisi lingkungan yang dilaporkan pada laporan sesi ini:', ...rows];
  if (asksGuidance) {
    lines.push(
      '',
      'Panduan yang dirujuk aplikasi adalah ASHRAE TC 9.9. Perbandingan status terhadap band dilakukan oleh threshold engine dan dapat ditinjau pada panel Threshold; modul ini tidak menambahkan nilai pengukuran baru.'
    );
  }
  return lines.join('\n');
}

function answerFuel(summary: AnyRecord, asksRuntime: boolean): string {
  const rows = fuelRows(summary);
  if (rows.length === 0) {
    return `${NOT_AVAILABLE_PREFIX} Tidak ada volume bahan bakar genset yang dilaporkan pada sesi ini.`;
  }
  const lines = ['Volume bahan bakar yang dilaporkan pada laporan sesi ini:', ...rows];
  if (asksRuntime) {
    lines.push(
      '',
      'Estimasi jam otonom tidak dapat dihitung karena laporan sesi ini tidak memuat kapasitas tangki maupun laju konsumsi bahan bakar. Yang tersedia hanya volume yang dilaporkan di atas.'
    );
  }
  return lines.join('\n');
}

function answerSecurity(summary: AnyRecord): string {
  const rows = securityRows(summary);
  if (rows.length === 0) {
    return `${NOT_AVAILABLE_PREFIX} Tidak ada status BMH/OSP, patroli, atau personil on duty yang dilaporkan pada sesi ini.`;
  }
  return ['Status keamanan dan patroli yang dilaporkan pada laporan sesi ini:', ...rows].join('\n');
}

function answerPower(summary: AnyRecord): string {
  const exec = isRecord(summary.executiveSummary) ? summary.executiveSummary : {};
  if (!isPresent(exec.sitePowerStatus) || String(exec.sitePowerStatus) === 'NO_DATA') {
    return `${NOT_AVAILABLE_PREFIX} Status catudaya site tidak dilaporkan pada sesi ini.`;
  }
  const note = isPresent(exec.sitePowerNote) ? ` Catatan laporan: ${exec.sitePowerNote}` : '';
  return `Status catudaya site pada laporan sesi ini: ${statusLabel(exec.sitePowerStatus)}.${note}`.trim();
}

function answerPue(): string {
  return [
    'PUE tidak dihitung oleh aplikasi karena laporan sesi ini tidak memuat batas pengukuran energi yang valid (energi total fasilitas dan energi perangkat IT murni).',
    'Merujuk ISO/IEC 30134-2, PUE tidak sah diestimasi tanpa boundary pengukuran tersebut. Aplikasi tidak menambahkan angka pengganti.'
  ].join('\n');
}

/**
 * Jawaban deterministik yang ter-grounding pada reportSummary.
 * Tidak pernah membaca nilai dari luar laporan sesi.
 */
export function generateGroundedAnswer(question: string, reportSummary: unknown): string {
  const summary: AnyRecord = isRecord(reportSummary) ? reportSummary : {};
  if (!hasReportContent(summary)) return NO_SESSION_DATA_REPLY;

  const q = (question || '').toLowerCase();
  const has = (...terms: string[]): boolean => terms.some(term => q.includes(term));

  if (has('pue', 'power usage effectiveness')) return answerPue();

  if (has('suhu', 'temperatur', 'temperature', 'temp', 'kelembapan', 'kelembaban', 'humidity', 'ashrae', 'lingkungan')) {
    return answerEnvironment(summary, has('ashrae', 'guidance', 'panduan', 'sesuai', 'standar'));
  }

  if (has('solar', 'fuel', 'bbm', 'genset', 'tangki', 'tank')) {
    return answerFuel(summary, has('jam', 'otonom', 'runtime', 'ketahanan', 'berapa lama'));
  }

  if (has('optik', 'optical', 'rx', 'tx', 'dbm', 'dwdm', 'sea-us', 'sea us', 'igg', 'pfe', 'converter', 'conv ')) {
    return answerOptical(summary);
  }

  if (has('bmh', 'osp', 'patroli', 'security', 'keamanan', 'cctv', 'apar', 'on duty', 'piket')) {
    return answerSecurity(summary);
  }

  if (has('pln', 'listrik', 'power', 'catudaya', 'rectifier', 'ups', 'baterai', 'battery', 'monitoring', 'fluktuasi', 'tegangan')) {
    return answerPower(summary);
  }

  const snapshot = executiveSnapshot(summary);
  const conclusion = Array.isArray(summary.conclusion)
    ? summary.conclusion.filter((item: unknown) => isPresent(item)).map((item: unknown) => String(item))
    : [];

  if (snapshot.length === 0 && conclusion.length === 0) {
    return `${NOT_AVAILABLE_PREFIX} Ringkasan eksekutif pada sesi ini belum memuat status yang dapat dijawab.`;
  }

  const lines = ['Ringkasan status yang tersedia pada laporan sesi ini:'];
  if (snapshot.length > 0) lines.push(...snapshot);
  if (conclusion.length > 0) lines.push('', 'Kesimpulan laporan:', ...conclusion.map(item => `- ${item}`));
  lines.push('', 'Sebutkan metrik spesifik (optik, PFE, suhu, bahan bakar, keamanan, atau catudaya) untuk jawaban yang lebih rinci.');
  return lines.join('\n');
}
