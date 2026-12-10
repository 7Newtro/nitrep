/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Semantic Relationship Graph & Site Disambiguation Engine
 * 
 * Membangun relasi semantik hierarkis:
 * Site -> System -> Subsystem -> Equipment -> Metric -> Value + Unit
 * Menjamin nilai numerik tidak salah ditempatkan antar Site (Kauditan vs Manado-Minahasa).
 */

export interface SemanticFact {
  site: 'Kauditan' | 'Manado_Minahasa' | 'DC_MDO' | 'GLOBAL';
  system?: string; // e.g. "SEA-US", "IGG", "DWDM", "PFE", "POWER", "FACILITY"
  subsystem?: string; // e.g. "Davao L1", "PU1", "Tangki A"
  metric: string; // e.g. "RX", "TX", "TEMPERATURE", "CURRENT", "FUEL"
  value: number | string;
  unit?: string;
  rawText: string;
  reconstructedText: string;
  confidence: number;
  sourceBlockIndex: number;
}

export class RelationshipGraph {
  private facts: SemanticFact[] = [];

  public addFact(fact: SemanticFact) {
    this.facts.push(fact);
  }

  public getFacts(): SemanticFact[] {
    return [...this.facts];
  }

  /**
   * Menemukan fakta berdasarkan Site dan Metrik
   */
  public findFact(site: string, metric: string, subsystem?: string): SemanticFact | undefined {
    return this.facts.find(f => {
      const matchSite = f.site === site || f.site === 'GLOBAL' || site === 'ANY';
      const matchMetric = f.metric.toUpperCase() === metric.toUpperCase();
      const matchSub = subsystem ? f.subsystem?.toLowerCase() === subsystem.toLowerCase() : true;
      return matchSite && matchMetric && matchSub;
    });
  }

  /**
   * Menemukan semua fakta untuk sistem tertentu (misal SEA-US)
   */
  public findSystemFacts(systemName: string): SemanticFact[] {
    return this.facts.filter(f => f.system?.toUpperCase() === systemName.toUpperCase());
  }

  public clear() {
    this.facts = [];
  }
}

/**
 * Mendeteksi Site yang sedang menjadi konteks aktif dalam suatu blok baris laporan.
 */
export function detectContextSite(
  blockText: string,
  currentSite: 'Kauditan' | 'Manado_Minahasa' | 'DC_MDO' = 'Kauditan'
): 'Kauditan' | 'Manado_Minahasa' | 'DC_MDO' {
  const lower = blockText.toLowerCase();

  // Deteksi eksplisit Kauditan
  if (lower.includes('kauditan') || lower.includes('cls kdt') || lower.includes('kdt')) {
    return 'Kauditan';
  }

  // Deteksi eksplisit Manado / Minahasa
  if (lower.includes('manado minahasa') || lower.includes('cls manado') || lower.includes('dc mdo')) {
    return 'Manado_Minahasa';
  }

  return currentSite;
}
