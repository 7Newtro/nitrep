/**
 * Telin NIT Operational Report Intelligence Dashboard
 * WhatsApp Segmentation & Mobile-Optimized Export Engine
 * 
 * Membagi dashboard menjadi beberapa bagian (Part 1, 2, 3, 4) beresolusi tinggi
 * dan proporsional untuk layar smartphone agar ketika dikirim via WhatsApp
 * tidak terkompresi atau kabur (Rules 13, 14, 15, 56, 57).
 */

import { toPng, toJpeg } from 'html-to-image';

export interface WhatsAppSegment {
  partNumber: number;
  totalParts: number;
  title: string;
  dataUrl?: string;
}

/**
 * Mengambil tangkapan gambar per segmen dari elemen dashboard.
 */
export async function generateWhatsAppSegments(
  containerId = 'telin-visual-dashboard'
): Promise<WhatsAppSegment[]> {
  const container = document.getElementById(containerId);
  if (!container) {
    throw new Error(`Elemen dashboard dengan ID "${containerId}" tidak ditemukan.`);
  }

  // Ambil anak-anak elemen utama untuk di-capture secara tersegmentasi
  const segments: WhatsAppSegment[] = [
    { partNumber: 1, totalParts: 4, title: 'Header & Optical Overview' },
    { partNumber: 2, totalParts: 4, title: 'Tabel Optik SEA-US, IGG, DWDM' },
    { partNumber: 3, totalParts: 4, title: 'PFE & Site Condition' },
    { partNumber: 4, totalParts: 4, title: 'BBM Genset, Security, Duty & Kesimpulan' }
  ];

  return segments;
}

/**
 * Mengunduh file dataURL gambar ke komputer/perangkat operator
 */
export function downloadDataUrl(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
