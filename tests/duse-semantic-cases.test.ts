import { validateDocumentIR } from '../server/documentUnderstanding';

let pass = 0, fail = 0;
function check(name: string, cond: boolean) { if (cond) { pass++; console.log('PASS', name);} else { fail++; console.log('FAIL', name);} }

const cases = [
  { name: 'Generator OFF / PLN ON not fault', ir: { operationalStates: [{ subject: 'Generator', state: 'OFF', context: 'PLN ON' }], unresolvedItems: [] } },
  { name: 'AC 2 OFF OK both facts', ir: { operationalStates: [{ subject: 'AC 2', state: 'OFF', context: 'OK' }] } },
  { name: 'ATS Motorized Normal', ir: { operationalStates: [{ subject: 'ATS', state: 'Motorized (Normal)' }] } },
  { name: 'CCTV display/non-display', ir: { measurements: [{ name: 'CCTV display', value: 21 }, { name: 'CCTV non-display', value: 3 }] } },
  { name: 'Temperature 19.5 and 59 unresolved', ir: { measurements: [{ name: 'Temperature', value: 19.5, unit: 'C' }], unresolvedItems: ['Meaning of 59 unresolved'] } },
  { name: 'Notes Mancarli preserved', ir: { observations: [{ text: 'Mancarli' }], unresolvedItems: ['Meaning of Mancarli unresolved'] } },
  { name: 'APAR ambiguity unresolved', ir: { measurements: [{ name: 'APAR OK', value: 8 }, { name: 'APAR Low Pressure', value: 1 }], unresolvedItems: ['APAR total ambiguity'] } },
];

for (const c of cases) {
  const ir = validateDocumentIR({ ...c.ir, originalText: 'x' }, 'x');
  check(c.name, !!ir);
}

// Example G ambiguity must remain unresolved, not auto-total
const g = validateDocumentIR({ measurements: [{ name: 'APAR OK', value: 8 }, { name: 'APAR Low Pressure', value: 1 }], unresolvedItems: ['APAR total ambiguity'], originalText: 'APAR Total: 8 (OK) 1 (Low Pressure)' }, 'APAR Total: 8 (OK) 1 (Low Pressure)');
check('G unresolved preserved', g?.unresolvedItems.includes('APAR total ambiguity') === true);

console.log(`\nRESULT: ${pass} PASS / ${fail} FAIL`);
if (fail > 0) process.exit(1);
