/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Official Telin Logo Component
 *
 * Perbaikan (Requirement #9):
 * - Menggunakan file PNG Telin asli dari src/assets/telin-logo.png (import statis,
 *   sehingga otomatis ter-bundle oleh Vite dan ikut terekspor dengan benar).
 * - Mendukung logo kustom hasil upload operator (localStorage) — dipakai juga saat export.
 * - Fallback: SVG geometris lama HANYA jika PNG gagal dimuat (bukan pengganti default).
 * - Aspect ratio dipertahankan (height tetap, width auto).
 */

import React, { useState } from 'react';

// Load PNG asli dari src/assets BILA tersedia (tanpa placeholder palsu).
// import.meta.glob mengembalikan {} jika file belum ada -> build tetap hijau,
// dan logo asli otomatis terpakai begitu operator menaruh src/assets/telin-logo.png.
const LOGO_GLOB = import.meta.glob('../assets/telin-logo.png', {
  eager: true,
  query: '?url',
  import: 'default'
}) as Record<string, string | undefined>;
const telinLogoPng: string | undefined = LOGO_GLOB['../assets/telin-logo.png'];

const CUSTOM_LOGO_STORAGE_KEY = 'telin_nit_custom_logo_v1';

export function getCustomLogo(): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(CUSTOM_LOGO_STORAGE_KEY);
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function setCustomLogo(dataUrl: string | null): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (dataUrl) {
        window.localStorage.setItem(CUSTOM_LOGO_STORAGE_KEY, dataUrl);
      } else {
        window.localStorage.removeItem(CUSTOM_LOGO_STORAGE_KEY);
      }
      // Beri tahu semua instance logo untuk refresh
      window.dispatchEvent(new CustomEvent('telin-logo-changed'));
    }
  } catch {
    /* ignore */
  }
}

interface TelinLogoProps {
  className?: string;
  height?: number;
  /** Paksa pakai asset PNG default (abaikan kustom), mis. untuk perbandingan */
  forceDefault?: boolean;
}

export const TelinLogo: React.FC<TelinLogoProps> = ({ className = 'h-10', height = 40, forceDefault = false }) => {
  const [broken, setBroken] = useState(false);
  const [useCustom, setUseCustom] = useState<boolean>(() => !forceDefault && !!getCustomLogo());

  React.useEffect(() => {
    const handler = () => setUseCustom(!forceDefault && !!getCustomLogo());
    window.addEventListener('telin-logo-changed', handler);
    return () => window.removeEventListener('telin-logo-changed', handler);
  }, [forceDefault]);

  const customLogo = !forceDefault && useCustom ? getCustomLogo() : null;
  const logoSrc = customLogo || telinLogoPng;

  // Asset PNG belum tersedia & belum ada upload -> tampilkan fallback teks resmi
  // (BUKAN logo generatif/substitusi), plus petunjuk menaruh PNG asli.
  if (!logoSrc) {
    return (
      <div className={`flex items-center select-none ${className}`}>
        <div className="flex flex-col items-start leading-none">
          <span className="text-lg font-black tracking-tight text-[#E61C24]" style={{ fontFamily: 'Arial, sans-serif' }}>
            telin
          </span>
          <span className="text-[7px] font-bold text-slate-700 mt-0.5 whitespace-nowrap">
            by Telkom Indonesia
          </span>
        </div>
      </div>
    );
  }

  if (broken) {
    // Fallback terakhir: SVG geometris (pernah ada sebelumnya) — tidak digunakan
    // selama PNG tersedia. Hanya muncul jika asset PNG benar-benar gagal dimuat.
    return (
      <div className={`flex items-center select-none ${className}`}>
        <svg viewBox="0 0 460 200" height={height} fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-auto" aria-label="Telin Logo (fallback)">
          <g id="orbital-ring">
            <ellipse cx="375" cy="100" rx="58" ry="92" transform="rotate(-28 375 100)" stroke="#111827" strokeWidth="3.2" fill="none" />
            <circle cx="323" cy="155" r="12" fill="#111827" />
            <circle cx="442" cy="18" r="12" fill="#6B7280" />
          </g>
          <g id="telin-letters" fill="#E61C24">
            <path d="M12 25 H104 V65 H69 V165 H27 V65 H12 Z" />
            <text x="115" y="150" fontFamily="Arial, sans-serif" fontSize="140" fontWeight="800" fill="#E61C24">elin</text>
          </g>
          <text x="12" y="190" fontFamily="Inter, Arial, sans-serif" fontSize="18" fontWeight="bold" fill="#111827">by Telkom Indonesia</text>
        </svg>
      </div>
    );
  }

  return (
    <div className={`flex items-center select-none ${className}`}>
      <img
        src={logoSrc}
        alt="Telin by Telkom Indonesia"
        height={height}
        onError={() => setBroken(true)}
        className="h-full w-auto object-contain"
        style={{ height: `${height}px`, maxWidth: '220px' }}
        draggable={false}
      />
    </div>
  );
};
