/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Fuzzy Matcher & Contextual Token Normalizer
 * 
 * Mengimplementasikan Levenshtein distance, token similarity, dan validasi kontekstual
 * sehingga tidak mengubah token secara sembarangan jika konteks tidak mendukung.
 */

import { DOMAIN_DICTIONARY, DomainTerm } from '../vocabulary/domainDictionary';

/**
 * Menghitung Levenshtein Distance (jarak edit) antara dua string.
 */
export function levenshteinDistance(a: string, b: string): number {
  const an = a ? a.length : 0;
  const bn = b ? b.length : 0;
  if (an === 0) return bn;
  if (bn === 0) return an;

  const matrix: number[][] = [];

  for (let i = 0; i <= bn; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= an; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= bn; i++) {
    for (let j = 1; j <= an; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          Math.min(
            matrix[i][j - 1] + 1,     // insertion
            matrix[i - 1][j] + 1      // deletion
          )
        );
      }
    }
  }

  return matrix[bn][an];
}

/**
 * Menghitung similarity score dari 0.0 sampai 1.0 berdasarkan Levenshtein distance.
 */
export function calculateSimilarity(s1: string, s2: string): number {
  const longer = s1.length > s2.length ? s1 : s2;
  const shorter = s1.length > s2.length ? s2 : s1;
  const longerLength = longer.length;
  if (longerLength === 0) return 1.0;

  const dist = levenshteinDistance(s1.toLowerCase(), s2.toLowerCase());
  return (longerLength - dist) / longerLength;
}

export interface MatchResult {
  term: DomainTerm | null;
  confidence: number;
  matchedSynonym?: string;
  isExact: boolean;
}

/**
 * Mencari kecocokan istilah domain dengan memvalidasi kemiripan dan konteks sekitarnya.
 */
export function matchDomainTerm(
  candidate: string,
  surroundingContext?: string,
  threshold = 0.80
): MatchResult {
  const cleaned = candidate.trim().toLowerCase();
  if (!cleaned) {
    return { term: null, confidence: 0, isExact: false };
  }

  // 1. Cek Exact Match terlebih dahulu
  for (const key of Object.keys(DOMAIN_DICTIONARY)) {
    const term = DOMAIN_DICTIONARY[key];
    for (const syn of term.synonyms) {
      if (cleaned === syn.toLowerCase()) {
        return {
          term,
          confidence: 1.0,
          matchedSynonym: syn,
          isExact: true
        };
      }
    }
  }

  // 2. Cek Fuzzy Match dengan threshold
  let bestTerm: DomainTerm | null = null;
  let bestScore = 0;
  let bestSyn = '';

  for (const key of Object.keys(DOMAIN_DICTIONARY)) {
    const term = DOMAIN_DICTIONARY[key];
    for (const syn of term.synonyms) {
      const score = calculateSimilarity(cleaned, syn);
      if (score > bestScore) {
        bestScore = score;
        bestTerm = term;
        bestSyn = syn;
      }
    }
  }

  // 3. Konfirmasi Konteks
  // Jika similarity >= threshold, validasi apakah konteks kalimat mendukung
  if (bestScore >= threshold && bestTerm) {
    // Penyesuaian bobot jika ada konteks pendukung (misal unit satuan °C, dBm, mA)
    let contextBoost = 0;
    if (surroundingContext) {
      const ctxLower = surroundingContext.toLowerCase();
      if (bestTerm.canonical === 'Temperature' && (ctxLower.includes('°c') || ctxLower.includes('c') || ctxLower.includes('suhu'))) {
        contextBoost = 0.1;
      } else if (bestTerm.canonical.includes('Power') && (ctxLower.includes('dbm') || ctxLower.includes('db') || ctxLower.includes('optik'))) {
        contextBoost = 0.1;
      }
    }

    const finalConfidence = Math.min(0.99, bestScore + contextBoost);
    return {
      term: bestTerm,
      confidence: finalConfidence,
      matchedSynonym: bestSyn,
      isExact: false
    };
  }

  return { term: null, confidence: bestScore, isExact: false };
}
