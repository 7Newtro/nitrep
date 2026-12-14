/**
 * Document IR (Intermediate Representation) for NITREP DUSE.
 * Preserves original document structure and facts separately from normalized
 * dashboard mapping. Backward-compatible: all fields optional except core.
 */

export type DocumentIRType =
  | 'PATROL'
  | 'FIELD_ENGINEER'
  | 'SECURITY'
  | 'BMH_OSP'
  | 'DWDM'
  | 'POWER_SYSTEM'
  | 'GENERATOR'
  | 'BATTERY'
  | 'PREVENTIVE_MAINTENANCE'
  | 'CORRECTIVE_MAINTENANCE'
  | 'INCIDENT'
  | 'CUSTOM'
  | 'UNKNOWN';

export type DocumentIRLanguage = 'id' | 'en' | 'mixed' | 'unknown';

export interface DocumentIRMetadata {
  site?: string;
  date?: string;
  time?: string;
  personnel?: string[];
  weather?: string;
  reportTitle?: string;
  [key: string]: unknown;
}

export interface DocumentIRItem {
  // Existing canonical fields (kept for compatibility).
  itemId: string;
  originalLabel: string;
  normalizedLabel: string;
  extractedValue: unknown;
  normalizedValue: unknown;
  unit?: string;
  context?: string;
  sourceText: string;
  sourceLocation?: string;
  confidence: number;
  validationStatus: 'VALID' | 'INVALID' | 'NEEDS_REVIEW' | 'UNRESOLVED' | 'CONFLICT' | 'UNSUPPORTED';
  // Spec-facing aliases (optional, normalized by validation).
  id?: string;
  label?: string;
  value?: unknown;
  valueType?: string;
  location?: string;
  sourceReference?: string;
  reviewStatus?: string;
}

export interface DynamicSection {
  // Existing canonical fields (kept for compatibility).
  sectionId: string;
  sectionType: string;
  originalTitle: string;
  normalizedTitle: string;
  parentSectionId?: string;
  location?: string;
  items: DocumentIRItem[];
  observations: string[];
  sourceText: string;
  confidence: number;
  unresolvedFields: string[];
  // Spec-facing fields.
  id?: string;
  title?: string;
  category?: string;
  description?: string;
  parentId?: string;
  sourceReference?: string;
  subsections?: DynamicSection[];
  createdAt?: string;
  updatedAt?: string;
  approvalStatus?: string;
}

export interface DocumentIR {
  documentType: DocumentIRType;
  documentTitleOriginal: string;
  documentLanguage: DocumentIRLanguage;
  metadata: DocumentIRMetadata;
  commonSections: Record<string, unknown>;
  dynamicSections: DynamicSection[];
  entities: Array<Record<string, unknown>>;
  observations: Array<Record<string, unknown>>;
  measurements: Array<Record<string, unknown>>;
  operationalStates: Array<Record<string, unknown>>;
  sourceReferences: Array<{ refId: string; text: string; location?: string }>;
  unresolvedItems: string[];
  conflicts: string[];
  originalText: string;
}

export function createEmptyDocumentIR(originalText: string = ''): DocumentIR {
  return {
    documentType: 'UNKNOWN',
    documentTitleOriginal: '',
    documentLanguage: 'unknown',
    metadata: {},
    commonSections: {},
    dynamicSections: [],
    entities: [],
    observations: [],
    measurements: [],
    operationalStates: [],
    sourceReferences: [],
    unresolvedItems: [],
    conflicts: [],
    originalText
  };
}
