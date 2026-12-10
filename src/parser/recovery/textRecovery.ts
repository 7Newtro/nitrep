/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Text Recovery Engine
 * 
 * Bertanggung jawab memulihkan teks laporan mentah yang mengalami kerusakan format
 * (spaced letters, merged tokens, noise WhatsApp, inconsistent line breaks, Indonesian decimals)
 * sebelum masuk ke tahap semantic parsing.
 */

export interface RecoveryResult {
  rawText: string;
  cleanedText: string;
  normalizedLines: string[];
  recoveredTokens: string[];
  transformationsApplied: string[];
}

/**
 * Normalisasi Unicode dan penghapusan karakter tak terlihat (invisible characters).
 * Mengganti non-breaking space, zero-width space, dan normalisasi line-endings.
 */
export function normalizeUnicode(input: string): string {
  if (!input) return '';

  return input
    .replace(/\r\n/g, '\n') // Standarisasi newline Windows ke UNIX
    .replace(/\r/g, '\n')   // Standarisasi newline Mac lawas
    .replace(/[\u200B-\u200D\uFEFF]/g, '') // Hapus zero-width space & invisible chars
    .replace(/\u00A0/g, ' ') // Ganti non-breaking space (NBSP) menjadi spasi biasa
    .replace(/[\u2018\u2019]/g, "'") // Ganti curly single quotes
    .replace(/[\u201C\u201D]/g, '"') // Ganti curly double quotes
    .replace(/\u2013|\u2014/g, '-');  // Ganti en-dash dan em-dash ke hyphen
}

/**
 * Memulihkan token huruf tunggal yang terpisah oleh spasi (Spaced Character Recovery).
 * Contoh: "S E A - U S" -> "SEA-US", "D a v a o" -> "Davao", "T X" -> "TX"
 */
export function recoverSpacedCharacters(text: string): { text: string; applied: boolean } {
  let applied = false;
  let result = text;

  // Pola kata kunci spesifik telekomunikasi yang sering terpisah spasi per huruf
  const domainPatterns: Array<{ regex: RegExp; replace: string }> = [
    { regex: /S\s+E\s+A\s*[-–—]\s*U\s+S/gi, replace: 'SEA-US' },
    { regex: /B\s+I\s+F\s+R\s+O\s+S\s+T/gi, replace: 'BIFROST' },
    { regex: /I\s+G\s+G/gi, replace: 'IGG' },
    { regex: /D\s+W\s+D\s+M/gi, replace: 'DWDM' },
    { regex: /P\s+F\s+E/gi, replace: 'PFE' },
    { regex: /D\s+a\s+v\s+a\s+o/gi, replace: 'Davao' },
    { regex: /G\s+u\s+a\s+m/gi, replace: 'Guam' },
    { regex: /K\s+a\s+u\s+d\s+i\s+t\s+a\s+n/gi, replace: 'Kauditan' },
    { regex: /M\s+a\s+n\s+a\s+d\s+o/gi, replace: 'Manado' },
    { regex: /M\s+i\s+n\s+a\s+h\s+a\s+s\s+a/gi, replace: 'Minahasa' },
    { regex: /T\s+X/gi, replace: 'TX' },
    { regex: /R\s+X/gi, replace: 'RX' },
    { regex: /d\s+B\s+m/gi, replace: 'dBm' },
    { regex: /T\s+e\s+m\s+p\s+e\s+r\s+a\s+t\s+u\s+r\s+e/gi, replace: 'Temperature' },
    { regex: /H\s+u\s+m\s+i\s+d\s+i\s+t\s+y/gi, replace: 'Humidity' },
    { regex: /C\s+U\s+R\s+R\s+E\s+N\s+T/gi, replace: 'CURRENT' },
    { regex: /V\s+O\s+L\s+T\s+A\s+G\s+E/gi, replace: 'VOLTAGE' },
    { regex: /C\s+O\s+N\s+V\s+E\s+R\s+T\s+E\s+R/gi, replace: 'CONVERTER' },
    { regex: /B\s+A\s+T\s+T\s+E\s+R\s+Y/gi, replace: 'BATTERY' },
    { regex: /R\s+E\s+C\s+T\s+I\s+F\s+I\s+E\s+R/gi, replace: 'RECTIFIER' },
    { regex: /G\s+E\s+N\s+S\s+E\s+T/gi, replace: 'GENSET' },
    { regex: /S\s+E\s+C\s+U\s+R\s+I\s+T\s+Y/gi, replace: 'SECURITY' },
    { regex: /P\s+A\s+T\s+R\s+O\s+L/gi, replace: 'PATROL' }
  ];

  for (const item of domainPatterns) {
    if (item.regex.test(result)) {
      result = result.replace(item.regex, item.replace);
      applied = true;
    }
  }

  // Pola umum sequence huruf kapital tunggal dipisahkan spasi: e.g. "P F E" -> "PFE"
  const singleLetterCapitalSeq = /\b([A-Z])\s+([A-Z])\s+([A-Z])(?:\s+([A-Z]))?\b/g;
  result = result.replace(singleLetterCapitalSeq, (match, c1, c2, c3, c4) => {
    applied = true;
    return `${c1}${c2}${c3}${c4 || ''}`;
  });

  return { text: result, applied };
}

/**
 * Memulihkan angka desimal atau angka terpisah spasi.
 * Contoh: "1 3 . 2" -> "13.2", "2 . 6" -> "2.6", "1 2 0 0" -> "1200"
 */
export function recoverSpacedNumbers(text: string): { text: string; applied: boolean } {
  let applied = false;

  // Tangani angka desimal yang terpisah spasi: e.g. "1 3 . 2" atau "1 3 , 2"
  const spacedDecimal = /\b(\d)\s+(\d)\s*([.,])\s*(\d)\b/g;
  let result = text.replace(spacedDecimal, (m, d1, d2, sep, d3) => {
    applied = true;
    return `${d1}${d2}${sep === ',' ? '.' : sep}${d3}`;
  });

  // Tangani satu digit sebelum titik: e.g. "2 . 6"
  const singleSpacedDecimal = /\b(\d)\s*([.,])\s*(\d)\b/g;
  result = result.replace(singleSpacedDecimal, (m, d1, sep, d2) => {
    applied = true;
    return `${d1}.${d2}`;
  });

  // Tangani 4 digit ribuan terpisah: e.g. "1 2 0 0" -> "1200"
  const spacedFourDigits = /\b(\d)\s+(\d)\s+(\d)\s+(\d)\b/g;
  result = result.replace(spacedFourDigits, (m, d1, d2, d3, d4) => {
    applied = true;
    return `${d1}${d2}${d3}${d4}`;
  });

  // Tangani koordinat GPS yang terpecah spasi: "1 . 3 6 5 4 3 2" -> "1.365432"
  const spacedCoordinates = /\b([0-9])\s*\.\s*([0-9])\s+([0-9])\s+([0-9])\s+([0-9])\s+([0-9])\s+([0-9])\b/g;
  result = result.replace(spacedCoordinates, (m, d1, d2, d3, d4, d5, d6, d7) => {
    applied = true;
    return `${d1}.${d2}${d3}${d4}${d5}${d6}${d7}`;
  });

  return { text: result, applied };
}

/**
 * Memisahkan token yang menempel tanpa spasi (Merged Tokens Recovery).
 * Contoh: "DavaoL1TX+13.2dBmRX+2.6dBm" -> "Davao L1 TX +13.2 dBm RX +2.6 dBm"
 * Contoh: "PFESEA-USCURRENT-1200mA" -> "PFE SEA-US CURRENT -1200 mA"
 */
export function separateMergedTokens(text: string): { text: string; applied: boolean } {
  let applied = false;
  let result = text;

  const separationRules: Array<{ regex: RegExp; replace: string }> = [
    // DavaoL1 -> Davao L1
    { regex: /(Davao)(L[12])/gi, replace: '$1 $2' },
    // GuamL1 -> Guam L1
    { regex: /(Guam)(L[12])/gi, replace: '$1 $2' },
    // L1TX -> L1 TX
    { regex: /(L[12])(TX|RX)/gi, replace: '$1 $2' },
    // TX+13.2 -> TX +13.2 (V27 FIX: [ \t]* bukan \s* — jangan gabungkan dua baris)
    { regex: /(TX|RX)[ \t]*([+-]?\d+(?:[.,]\d+)?)/gi, replace: '$1 $2' },
    // 13.2dBm -> 13.2 dBm (V27 FIX: [ \t]* — "1201\nV" tidak boleh jadi "1201 V")
    { regex: /([+-]?\d+(?:[.,]\d+)?)[ \t]*(dBm|dB|mA|V|°C|C|%|L|kVA|Hz|A)\b/gi, replace: '$1 $2' },
    // dBmRX -> dBm RX
    { regex: /(dBm|dB|mA|V)[ \t]*(TX|RX)/gi, replace: '$1 $2' },
    // PFESEA-US -> PFE SEA-US
    { regex: /(PFE)(SEA-US|BIFROST)/gi, replace: '$1 $2 ' },
    // SEA-USCURRENT -> SEA-US CURRENT
    { regex: /(SEA-US|BIFROST)(CURRENT|VOLTAGE|CONVERTER)/gi, replace: '$1 $2' },
    // CURRENT-1200mA -> CURRENT -1200 mA
    { regex: /(CURRENT|VOLTAGE)[ \t]*([+-]?\d+)/gi, replace: '$1 $2' }
  ];

  for (const rule of separationRules) {
    if (rule.regex.test(result)) {
      result = result.replace(rule.regex, rule.replace);
      applied = true;
    }
  }

  return { text: result, applied };
}

/**
 * Normalisasi format desimal Indonesia (koma menjadi titik desimal standar)
 * Hanya mengubah jika berada dalam konteks numerik dengan satuan telekomunikasi / suhu.
 * Contoh: "+13,2 dBm" -> "+13.2 dBm", "23,5 °C" -> "23.5 °C"
 */
export function normalizeIndonesianDecimals(text: string): string {
  // Hanya konversi koma jika diapit digit dan diikuti unit atau batas kata
  return text.replace(/([+-]?\d+),(\d+)(?=\s*(?:dBm|dB|°C|C|%|V|mA|L|kVA|Hz|A|\b))/gi, '$1.$2');
}

/**
 * Membersihkan noise umum dari pesan copy-paste WhatsApp
 * (Timestamp pesan, nomor telepon, tanda bintang tebal yang terisolasi, emoji berlebih).
 */
export function cleanWhatsAppNoise(text: string): string {
  let cleaned = text;

  // Hapus header WhatsApp seperti "[30/09/2026, 07:15:22] +62 812-xxxx: "
  cleaned = cleaned.replace(/^\[\d{1,2}[/-]\d{1,2}[/-]\d{2,4},?\s*\d{1,2}:\d{1,2}(?::\d{1,2})?(?:\s*[APap][Mm])?\]\s*(?:[^:]+:)?\s*/gm, '');

  // Hapus format pesan forwarded WhatsApp
  cleaned = cleaned.replace(/Forwarded message|Pesan yang diteruskan/gi, '');

  // Asterisk di AWAL baris (bold/bullet WhatsApp) = penanda baris:
  // HAPUS asterisknya TANPA menggabungkan baris ("\n* R.SEA-US" tetap di baris sendiri).
  // V27 FIX: hanya spasi/tab — JANGAN lintas newline, dan asterisk mid-line hanya
  // bila DIKELILINGI spasi di baris yang SAMA (\s+ sebelumnya menelan "\n*V" dan
  // menggabungkan dua baris data menjadi satu — root cause PFE V hilang).
  cleaned = cleaned.replace(/^[ \t]*\*[ \t]*/gm, '');
  cleaned = cleaned.replace(/(\n)[ \t]*\*[ \t]*/g, '$1');
  // Sisanya asterisk tengah baris (e.g. "T X * 1 3 . 2") -> spasi (same-line only)
  cleaned = cleaned.replace(/[ \t]+\*[ \t]+/g, ' ');

  // --- Jargon & typo operasional berulang (dari knowledge base laporan tim) ---
  // "dB2" -> "dBm" (typo unit yang nyata muncul di laporan ALPRO)
  cleaned = cleaned.replace(/(\d\s*)dB2\b/gi, '$1dBm');
  // "Stanby" -> "Standby" (typo berulang di laporan building security)
  cleaned = cleaned.replace(/\bStanby\b/gi, 'Standby');
  // "supervison" -> "supervision" (typo berulang)
  cleaned = cleaned.replace(/\bsupervison\b/gi, 'supervision');

  return cleaned;
}

/**
 * Pipeline Utama Pemulihan Teks (Text Recovery Pipeline)
 * Menjalankan semua tahapan recovery secara berurutan dan mengembalikan metadata lengkap.
 */
export function runTextRecoveryPipeline(rawInput: string): RecoveryResult {
  const transformations: string[] = [];

  // Tahap 1 & 2: Unicode & Noise Cleanup
  let processed = normalizeUnicode(rawInput);
  transformations.push('Unicode normalization & newline standardization');

  const withoutNoise = cleanWhatsAppNoise(processed);
  if (withoutNoise !== processed) {
    transformations.push('WhatsApp noise & timestamp extraction cleanup');
    processed = withoutNoise;
  }

  // Tahap 3: Spaced Character Recovery
  const charRecovery = recoverSpacedCharacters(processed);
  if (charRecovery.applied) {
    transformations.push('Spaced characters recovery (e.g. S E A - U S -> SEA-US)');
    processed = charRecovery.text;
  }

  // Tahap 4: Spaced Numbers & Decimal Recovery
  const numRecovery = recoverSpacedNumbers(processed);
  if (numRecovery.applied) {
    transformations.push('Spaced digits & numbers recovery (e.g. 1 3 . 2 -> 13.2)');
    processed = numRecovery.text;
  }

  // Tahap 5: Merged Tokens Separation
  const tokenSeparation = separateMergedTokens(processed);
  if (tokenSeparation.applied) {
    transformations.push('Merged tokens separation (e.g. DavaoL1TX -> Davao L1 TX)');
    processed = tokenSeparation.text;
  }

  // Tahap 6: Indonesian Comma Decimal Normalization
  const withNormalizedDecimals = normalizeIndonesianDecimals(processed);
  if (withNormalizedDecimals !== processed) {
    transformations.push('Indonesian comma decimal normalization (e.g. 13,2 -> 13.2)');
    processed = withNormalizedDecimals;
  }

  // Pecah menjadi baris-baris bersih non-kosong
  const lines = processed
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0);

  // Kumpulkan token-token penting
  const tokens = processed
    .split(/\s+/)
    .map(t => t.trim())
    .filter(t => t.length > 0);

  return {
    rawText: rawInput,
    cleanedText: processed,
    normalizedLines: lines,
    recoveredTokens: tokens,
    transformationsApplied: transformations
  };
}
