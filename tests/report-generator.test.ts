import { REPORT_REGISTRY, getTemplate } from '../src/report/registry';
import { normalizeManual } from '../src/report/normalization';
import { validateReport } from '../src/report/validation';
import { renderWhatsAppText } from '../src/report/renderers/whatsapp';
import { ReportCategory } from '../src/report/types';

let passed = 0, failed = 0;
function check(name: string, cond: boolean, detail?: string) {
  if (cond) { passed++; console.log(`  ✅ PASS: ${name}`); }
  else { failed++; console.log(`  ❌ FAIL: ${name}${detail ? ` — ${detail}` : ''}`); }
}

console.log('\n=== REPORT REGISTRY ===');
check('12 categories registered', REPORT_REGISTRY.length === 12, `got ${REPORT_REGISTRY.length}`);
check('all enabled', REPORT_REGISTRY.every(t => t.enabledStatus));
const cats: ReportCategory[] = REPORT_REGISTRY.map(t => t.reportCategory);
check('BMH category present', cats.includes('BMH_OSP_MONITORING'));

console.log('\n=== NORMALIZATION + VALIDATION ===');
const r = normalizeManual({
  category: 'DAILY_SITE_PATROL',
  site: 'CLS Manado',
  date: '2026-12-14',
  personnel: ['Operator A'],
  activity: 'Patroli rutin',
  findings: [{ item: 'BMH', observation: 'Kondisi normal', status: 'NORMAL' }],
  operationalStatus: 'NORMAL',
  actions: ['Monitoring'],
  recommendations: ['Lanjutkan']
});
const tpl = getTemplate('DAILY_SITE_PATROL')!;
const v = validateReport(r, tpl);
check('manual report validates', v.valid, JSON.stringify(v));
check('report id present', !!r.identity.reportId);

console.log('\n=== WHATSAPP RENDERER ===');
const wa = renderWhatsAppText(r);
check('whatsapp contains title', wa.includes(r.identity.reportTitle));
check('whatsapp contains status', wa.includes('NORMAL'));

console.log(`\n===========================================`);
console.log(`HASIL: ${passed} PASS, ${failed} FAIL`);
console.log(`===========================================`);
process.exit(failed > 0 ? 1 : 0);
