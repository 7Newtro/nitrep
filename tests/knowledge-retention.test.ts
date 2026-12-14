import fs from 'fs';
import path from 'path';
import assert from 'assert';

// Isolasi file data: gunakan env? Module path fixed. Kita backup/restore.
const DATA_FILE = path.resolve(process.cwd(), 'data', 'knowledge_retention.json');
let backup: string | null = null;
if (fs.existsSync(DATA_FILE)) backup = fs.readFileSync(DATA_FILE, 'utf8');

// Reset sebelum test
if (fs.existsSync(DATA_FILE)) fs.unlinkSync(DATA_FILE);

import {
  addRawResponse, proposeKnowledge, validateKnowledge, rejectKnowledge,
  promoteToOperationalFact, addUserCorrection, retrieveRelevantKnowledge,
  listKnowledge, getKnowledge, countByStatus
} from '../server/knowledgeRetention';

let pass = 0; let fail = 0;
function ok(name: string, cond: boolean): void {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}`); }
}

console.log('# Raw AI response tersimpan');
const rawId = addRawResponse('{"hello":"world"}', { model: 'test-model' });
ok('raw id ada', typeof rawId === 'string' && rawId.startsWith('RAW-'));
const rawEntry = getKnowledge(rawId);
ok('status raw_response', rawEntry?.status === 'raw_response');
ok('provenance model tercatat', rawEntry?.provenance.model === 'test-model');

console.log('# Proposed knowledge + auto-validation istilah');
const termId = proposeKnowledge({ content: 'CLS = Cable Landing Station', kind: 'term', riskLevel: 'low' });
ok('term id ada', termId.startsWith('PROP-'));
const termEntry = getKnowledge(termId);
ok('istilah low-risk auto-validated', termEntry?.status === 'validated' && termEntry?.validation.status === 'auto_validated');

const factId = proposeKnowledge({ content: 'MMR suhu 27 derajat', kind: 'fact', riskLevel: 'high' });
const factEntry = getKnowledge(factId);
ok('fakta high-risk tetap proposed/unverified', factEntry?.status === 'proposed' && factEntry?.validation.status === 'unverified');

console.log('# Validasi manual');
ok('validate approved', validateKnowledge(factId, { approved: true, reason: 'bukti ada' }));
ok('status validated', getKnowledge(factId)?.status === 'validated');

console.log('# Promosi ke operational fact membutuhkan bukti');
ok('promosi tanpa bukti gagal', !promoteToOperationalFact(factId, ''));
ok('promosi dengan bukti berhasil', promoteToOperationalFact(factId, 'laporan operator 2026-12-13'));
ok('status operational_fact', getKnowledge(factId)?.status === 'operational_fact');
ok('evidence tercatat', (getKnowledge(factId)?.evidence || '').length > 0);

console.log('# Pengetahuan belum validated tidak bisa jadi fact');
const unverifiedId = proposeKnowledge({ content: 'fakta ambigu', kind: 'fact', riskLevel: 'medium' });
ok('promosi unverified gagal', !promoteToOperationalFact(unverifiedId, 'bukti'));

console.log('# Rejected knowledge');
const rejId = proposeKnowledge({ content: 'klaim palsu', kind: 'fact', riskLevel: 'medium' });
ok('reject berhasil', rejectKnowledge(rejId, 'tidak ada bukti'));
ok('status rejected', getKnowledge(rejId)?.status === 'rejected');

console.log('# User correction sebagai kandidat (unverified)');
const corrId = addUserCorrection({ content: 'suhu MMR sebenarnya 28', context: 'laporan sesi' });
const corrEntry = getKnowledge(corrId);
ok('status user_correction', corrEntry?.status === 'user_correction');
ok('validation unverified', corrEntry?.validation.status === 'unverified');

console.log('# Retrieval pengetahuan relevan');
const rel = retrieveRelevantKnowledge('suhu MMR', 5);
ok('retrieval tidak kosong', rel.length > 0);
ok('rejected tidak ikut retrieval', !rel.some(e => e.status === 'rejected'));

console.log('# List & count');
ok('list all >= 1', listKnowledge().length >= 1);
ok('countByStatus object', typeof countByStatus() === 'object');

// Cleanup: restore backup
if (backup !== null) fs.writeFileSync(DATA_FILE, backup);
else if (fs.existsSync(DATA_FILE)) fs.unlinkSync(DATA_FILE);

console.log('');
console.log(`RESULT: ${pass} PASS / ${fail} FAIL`);
process.exit(fail === 0 ? 0 : 1);
