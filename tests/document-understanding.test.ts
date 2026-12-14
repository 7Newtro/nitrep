import { validateDocumentIR } from '../server/documentUnderstanding';

let pass = 0, fail = 0;
function check(name: string, cond: boolean) {
  if (cond) { pass++; console.log('PASS', name); }
  else { fail++; console.log('FAIL', name); }
}

const original = 'Generator: OFF (PLN ON)\nAC 2: OFF (OK)\nTemperature: 19,5°C/59\nNotes: Mancarli';
const ir = validateDocumentIR({
  documentType: 'SECURITY',
  documentTitleOriginal: 'Test',
  documentLanguage: 'mixed',
  metadata: { site: 'CLS Kauditan' },
  dynamicSections: [
    { sectionId: 's1', sectionType: 'CUSTOM_DYNAMIC_SECTION', originalTitle: 'Generator', normalizedTitle: 'Generator', items: [
      { itemId: 'i1', originalLabel: 'Generator', normalizedLabel: 'generatorState', extractedValue: 'OFF', normalizedValue: 'OFF', unit: null, sourceText: 'Generator: OFF (PLN ON)', confidence: 0.9, validationStatus: 'VALID' }
    ], sourceText: 'Generator: OFF (PLN ON)', confidence: 0.9, unresolvedFields: [] }
  ],
  unresolvedItems: ['Meaning of 59 unresolved'],
  conflicts: [],
  originalText: original
}, original);

check('IR not null', !!ir);
check('original text preserved', ir?.originalText === original);
check('document type', ir?.documentType === 'SECURITY');
check('dynamic section count', ir?.dynamicSections.length === 1);
check('item label preserved', ir?.dynamicSections[0].items[0].originalLabel === 'Generator');
check('unresolved preserved', (ir?.unresolvedItems || []).includes('Meaning of 59 unresolved'));
check('unknown type fallback', validateDocumentIR({ documentType: 'FOO' }, original)?.documentType === 'UNKNOWN');

console.log(`\nRESULT: ${pass} PASS / ${fail} FAIL`);
if (fail > 0) process.exit(1);
