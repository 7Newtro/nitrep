/**
 * Perhitungan turunan metrik optik (bukan fakta baru dari laporan).
 *
 * SPAN LOSS (dB)
 * Referensi: Cisco NCS 1010/1014 "Span loss" — span loss adalah selisih daya
 * antara port TX (near end) dan RX (far end) pada span yang sama, dalam dB;
 * dipakai untuk alarm "Span Loss Value Out Of Range". Rumusnya konsisten
 * dengan optical power budget: Prx = Ptx − total path loss.
 *
 * Nilai null bila TX atau RX tidak dilaporkan — tidak ada angka karangan.
 */
export function computeSpanLossDb(
  txPower: number | null | undefined,
  rxPower: number | null | undefined
): number | null {
  const tx = typeof txPower === 'number' && !Number.isNaN(txPower) ? txPower : null;
  const rx = typeof rxPower === 'number' && !Number.isNaN(rxPower) ? rxPower : null;
  if (tx === null || rx === null) return null;
  return Math.round((tx - rx) * 100) / 100;
}
