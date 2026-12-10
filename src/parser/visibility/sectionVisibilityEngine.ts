/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Section Visibility Engine & Adaptive Scope Classifier
 * 
 * Menentukan bagian dashboard mana yang boleh dirender berdasarkan
 * kategori operasional yang benar-benar memiliki bukti (evidence) dalam input saat ini (Rules J, K, L, M).
 * 
 * Default: Sembunyikan (HIDE) section yang tidak dilaporkan, bukan menampilkan kartu kosong bertuliskan NO DATA.
 */

import { OperationalCategory } from '../validity/inputValidityGate';

export interface SectionVisibilityState {
  showExecutiveSummary: boolean;
  showSubseaFaultRoute: boolean; // Jika ada shunt fault / fiber break dengan jarak km
  showOpticalOverview: boolean;
  showOpticalTables: boolean;
  showPfeSeaUs: boolean;
  showPfeBifrost: boolean;
  showSiteCondition: boolean;
  showBbmGenset: boolean;
  showSecurity: boolean;
  showBmhOsp: boolean;
  showOnDuty: boolean;
  showTeamHealth: boolean;
  showConclusion: boolean;
  showNextFocus: boolean;
  reportScopeLabel: string;
  dynamicSubtitle: string;
}

export function computeSectionVisibility(
  rawText: string,
  categories: OperationalCategory[]
): SectionVisibilityState {
  if (!rawText || categories.length === 0) {
    return {
      showExecutiveSummary: false,
      showSubseaFaultRoute: false,
      showOpticalOverview: false,
      showOpticalTables: false,
      showPfeSeaUs: false,
      showPfeBifrost: false,
      showSiteCondition: false,
      showBbmGenset: false,
      showSecurity: false,
      showBmhOsp: false,
      showOnDuty: false,
      showTeamHealth: false,
      showConclusion: false,
      showNextFocus: false,
      reportScopeLabel: 'NO DATA',
      dynamicSubtitle: 'Belum Ada Laporan'
    };
  }

  const hasOptical = categories.includes('OPTICAL');
  const hasPfe = categories.includes('PFE') || /\bconv\b/i.test(rawText); // V2: "Conv normal" = bukti PFE
  const hasSite = categories.includes('SITE_ENVIRONMENT');
  const hasFuel =
    categories.includes('BBM_GENSET') ||
    // V2 Req #7: fakta BBM/fuel apa pun (mis. "BBM genset 500L") wajib menampilkan section BBM
    /\b(bbm|genset|solar|fuel|tangki|tank)\b/i.test(rawText) && /\b\d+(?:[.,]\d+)?\s*(?:l|liter|ltr)\b/i.test(rawText);
  const hasSecurity = categories.includes('SECURITY');
  const hasPatrol = categories.includes('PATROL_BMH_OSP');
  const hasHealth = categories.includes('HEALTH');
  const hasFault = categories.includes('INCIDENT_FAULT') || /shunt\s*fault|fiber\s*break|fault|km/i.test(rawText);
  // V2.1: "Laporan Kesehatan Team Patroli" berisi daftar personil tanpa kata
  // "on duty" — jangan tampilkan blok ON DUTY kosong (Master #9: baris tanpa
  // data tidak dirender; section kosong tidak dipaksa tampil).
  const hasDuty = /on\s*duty|petugas\s*on|danru/i.test(rawText) && !/laporan\s*kesehatan/i.test(rawText);

  // Klasifikasi Judul Dinamis (Rule R)
  let dynamicSubtitle = 'Operational Status';
  let reportScopeLabel = categories.join(' + ');

  if (hasOptical && hasPfe && hasSite && hasFuel && hasSecurity) {
    dynamicSubtitle = 'Perangkat & ALPRO';
    reportScopeLabel = 'FULL INFRASTRUCTURE REPORT';
  } else if (hasSecurity && !hasOptical && !hasPfe) {
    dynamicSubtitle = 'Security & Facility Status';
    reportScopeLabel = 'SECURITY & SITE GUARDING';
  } else if (hasHealth && !hasOptical && !hasPfe) {
    dynamicSubtitle = 'Team Health Status';
    reportScopeLabel = 'PERSONNEL HEALTH COMPLIANCE';
  } else if (hasOptical && !hasSecurity && !hasFuel) {
    dynamicSubtitle = 'Optical Submarine Transmission';
    reportScopeLabel = 'OPTICAL & FIBER TRANSMISSION';
  } else if (hasPatrol && !hasOptical) {
    dynamicSubtitle = 'OSP Route & Beach Manhole Patrol';
    reportScopeLabel = 'PATROL & RIGHT-OF-WAY';
  }

  return {
    showExecutiveSummary: true, // Selalu tampil jika ada minimal 1 data operasional
    showSubseaFaultRoute: hasFault,
    showOpticalOverview: hasOptical,
    showOpticalTables: hasOptical,
    showPfeSeaUs: hasPfe || /pfe\s*sea\s*[-–—]?\s*us/i.test(rawText),
    showPfeBifrost: hasPfe || /pfe\s*bifrost|bifrost\s*pfe/i.test(rawText),
    showSiteCondition: hasSite,
    showBbmGenset: hasFuel,
    showSecurity: hasSecurity || hasPatrol,
    showBmhOsp: hasPatrol || hasSecurity,
    showOnDuty: hasDuty,
    showTeamHealth: hasHealth,
    showConclusion: true, // Kesimpulan dinamis sesuai cakupan data
    showNextFocus: true,
    reportScopeLabel,
    dynamicSubtitle
  };
}
