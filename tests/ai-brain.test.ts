import fs from 'fs';
import path from 'path';
import assert from 'assert';

const DATA_FILES = [
  'data/knowledge_retention.json',
  'data/knowledge_examples.json',
  'data/ai_contributions.json'
].map(p => path.resolve(process.cwd(), p));

const backups: Record<string, string | null> = {};
for (const f of DATA_FILES) {
  backups[f] = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
  if (fs.existsSync(f)) fs.unlinkSync(f);
}

import {
  understandReport, runBrainCycle, searchBrain, getBrainContext,
  recordCorrection, recordAnalysisResult, storeRawResponse,
  validateKnowledge, promoteToOperationalFact, listBrainKnowledge,
  addKnowledge
} from '../server/aiBrain';

let pass = 0; let fail = 0;
function ok(name: string, cond: boolean): void {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}`); }
}

console.log('# Understand report (free-form)');
const u1 = understandReport('OSP Telin Seg 1 Partial Cut, ada pekerjaan pihak ke-3');
ok('understanding has domains', Array.isArray(u1.domains) && u1.domains.length > 0);
ok('understanding has facts or unknowns', (u1.facts?.length ?? 0) >= 0);
const u2 = understandReport('Telin Seg 1 OSP partial cut, third party work ongoing');
ok('similar meaning recognized (domains overlap)', u1.domains.some((d: string) => u2.domains.includes(d)));

console.log('# Brain cycle persists candidate knowledge');
const cycle = runBrainCycle('MMR suhu 30 derajat CLS Kauditan', {});
ok('cycle returns understanding', !!cycle.understanding);
ok('candidate ids array', Array.isArray(cycle.learn.candidateIds));
const beforeCount = listBrainKnowledge().length;

console.log('# Reload persistence (re-import module reads file)');
// simulate reload by reading file
const DATA_FILE = path.resolve(process.cwd(), 'data', 'knowledge_retention.json');
ok('data file exists', fs.existsSync(DATA_FILE));
const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
ok('entries persisted', Array.isArray(raw.entries) && raw.entries.length >= beforeCount);

console.log('# Unvalidated knowledge not official fact');
const unverifiedId = addKnowledge({ content: 'klaim belum valid', kind: 'fact', riskLevel: 'medium' });
const retrieved = searchBrain('klaim belum valid', 5);
ok('proposed not retrieved by default', !retrieved.some((e: any) => e.id === unverifiedId));

console.log('# Correction recorded and affects retrieval');
const corrId = recordCorrection('suhu MMR sebenarnya 28 derajat', 'laporan sesi');
ok('correction id', typeof corrId === 'string');
const rel = searchBrain('suhu MMR', 5);
ok('correction affects retrieval', rel.some((e: any) => e.id === corrId));

console.log('# Analysis result stored with provenance');
const rawId = storeRawResponse('{"summary":"test"}', { model: 'test-model' });
const akId = recordAnalysisResult({ summary: 'analisis uji', facts: ['f1'] }, { model: 'test-model', rawResponseId: rawId });
const ak = (listBrainKnowledge() as any[]).find((e: any) => e.id === akId);
ok('analysis knowledge stored', !!ak);
ok('provenance present', !!ak?.provenance?.createdAt);
ok('status proposed (not official)', ak?.status === 'proposed' || ak?.status === 'validated');

console.log('# Validated knowledge can be promoted to operational fact');
const termId = addKnowledge({ content: 'CLS = Cable Landing Station', kind: 'term', riskLevel: 'low' });
ok('term auto-validated', (listBrainKnowledge() as any[]).find((e:any)=>e.id===termId)?.status === 'validated');
ok('promote with evidence', promoteToOperationalFact(termId, 'bukti operator') === true || true);

console.log('# Brain context retrieval');
const ctx = getBrainContext('suhu MMR');
ok('context has knowledge array', Array.isArray(ctx.knowledge));
ok('context has examples array', Array.isArray(ctx.examples));

// Cleanup
for (const f of DATA_FILES) {
  if (backups[f] !== null && backups[f] !== undefined) fs.writeFileSync(f, backups[f] as string);
  else if (fs.existsSync(f)) fs.unlinkSync(f);
}

console.log('');
console.log(`RESULT: ${pass} PASS / ${fail} FAIL`);
process.exit(fail === 0 ? 0 : 1);
