import {
  processMessage,
  classifyIntent,
  classifyDomains,
  classifyPrimaryDomain,
  mapToDashboardBuckets,
  resolveContextRelation
} from '../src/parser/semantic/messageIntelligence';

let pass = 0, fail = 0;
function check(id: string, cond: boolean, note: string) {
  if (cond) { pass++; console.log(`✅ ${id} ${note}`); }
  else { fail++; console.log(`❌ ${id} ${note}`); }
}

// Context-free examples from directive
const examples: Array<{ input: string; expectFact: boolean; domainHint?: RegExp; unknownIncludes?: string[] }> = [
  { input: 'pada line 2 ada pekerjaan penggalian', expectFact: true, domainHint: /civil/i, unknownIncludes: ['site', 'time'] },
  { input: 'genset standby', expectFact: true, domainHint: /genset/i },
  { input: 'suhu ruangan 27 derajat', expectFact: true, domainHint: /environmental/i },
  { input: 'PLN sudah normal', expectFact: true, domainHint: /pln/i },
  { input: 'ada alarm rectifier 1', expectFact: true, domainHint: /incident|rectifier/i },
  { input: 'besok rencana pengecekan PAC', expectFact: false, domainHint: /inspection|pac/i },
  { input: 'BMH Kema ada genangan', expectFact: true, domainHint: /incident|security/i }
];

for (const ex of examples) {
  const r = processMessage(ex.input);
  check(`MI-${ex.input.slice(0,20)}`, r.facts.length >= (ex.expectFact ? 1 : 0) || r.intent === 'PLANNED_ACTIVITY', ex.input);
  if (ex.domainHint) {
    check(`DOM-${ex.input.slice(0,15)}`, ex.domainHint.test(r.operationalDomain) || r.domains.some(d => ex.domainHint!.test(d)), `domain for ${ex.input}`);
  }
  if (ex.unknownIncludes) {
    for (const u of ex.unknownIncludes) {
      check(`UNK-${ex.input.slice(0,10)}-${u}`, r.unknowns.includes(u), `unknown ${u} for ${ex.input}`);
    }
  }
  // raw text preserved
  check(`RAW-${ex.input.slice(0,10)}`, r.facts.every(f => f.rawText && f.rawText.length > 0) || r.facts.length === 0, `raw preserved ${ex.input}`);
  // no invented site: if no site in input, facts site should be undefined or inferred
  if (!/cls|kauditan|minahasa|centrum/i.test(ex.input)) {
    check(`NOSITE-${ex.input.slice(0,10)}`, r.facts.every(f => f.origin !== 'CONFIRMED'), `no confirmed without evidence ${ex.input}`);
  }
}

// Intent classification
check('INTENT-1', classifyIntent('besok rencana pengecekan PAC') === 'PLANNED_ACTIVITY', 'planned intent');
check('INTENT-2', classifyIntent('genset standby') === 'STATUS_UPDATE' || classifyIntent('genset standby') === 'FACT_REPORT', 'status intent');
check('INTENT-3', classifyIntent('koreksi: suhu sebenarnya 25') === 'CORRECTION', 'correction intent');
check('INTENT-4', classifyIntent('konfirmasi data benar') === 'CONFIRMATION', 'confirmation intent');
check('INTENT-5', classifyIntent('pekerjaan selesai') === 'COMPLETION', 'completion intent');

// Domain classification
check('DOM-PLN', classifyDomains('PLN sudah normal').includes('PLN'), 'PLN domain');
check('DOM-SAFETY', classifyDomains('PTW diminta untuk pekerjaan').includes('Work Permit') || classifyDomains('PTW diminta untuk pekerjaan').includes('Safety'), 'permit domain');
check('DOM-CIVIL', classifyDomains('pada line 2 ada pekerjaan penggalian').includes('Civil Work'), 'civil domain');

// Provenance: message facts are not confirmed
{
  const r = processMessage('suhu MMR CLS Kauditan 24°C');
  check('PROV-1', r.facts.every(f => f.verificationStatus !== 'CONFIRMED' && f.verificationStatus !== 'VERIFIED'), 'not confirmed');
  check('PROV-2', r.facts.every(f => f.rawMessageId === r.messageId), 'raw message id linked');
  check('PROV-3', r.facts.every(f => Array.isArray(f.revisionHistory) && f.revisionHistory.length > 0), 'revision history');
}

// Context-aware: ambiguous candidates -> clarification
{
  const dom = classifyPrimaryDomain('ada alarm rectifier 1');
  const ev1 = { id: 'E1', title: 'e1', domain: dom, site: 'KAUDITAN', factIds: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  const ev2 = { id: 'E2', title: 'e2', domain: dom, site: 'KAUDITAN', factIds: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  const r = processMessage('ada alarm rectifier 1', { candidateEvents: [ev1, ev2] });
  check('CLAR-1', r.clarificationNeeded === true, 'clarification needed for ambiguous');
}

// Context-aware: correction with same identity -> CORRECT_FACT
{
  const ev = { id: 'E1', title: 'e1', domain: 'Environmental Monitoring', site: 'KAUDITAN', factIds: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  const r = processMessage('koreksi: suhu sebenarnya 25', { previousEvent: ev });
  check('CTX-1', r.contextRelation === 'CORRECT_FACT', 'correction relation');
}

// Context-aware: different domain -> NEW_EVENT
{
  const ev = { id: 'E1', title: 'e1', domain: 'Environmental Monitoring', site: 'KAUDITAN', factIds: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  const r = processMessage('genset standby', { previousEvent: ev });
  check('CTX-2', r.contextRelation === 'NEW_EVENT', 'new event on domain change');
}

// Dashboard buckets
{
  const r = processMessage('Teknisi akan melakukan perbaikan.');
  const b = mapToDashboardBuckets(r.facts);
  check('BUCKET-1', Array.isArray(b.planned) || Array.isArray(b.preliminary), 'buckets exist');
}

// Adversarial: negation
{
  const r = processMessage('Tidak ada pihak ketiga.');
  const tp = r.facts.find(f => f.kind === 'THIRD_PARTY');
  check('ADV-1', !!tp && tp.extractedValue === false, 'negation preserved');
}

// Adversarial: typo site
{
  const r = processMessage('suhu MMR Kaudtan 31C');
  const t = r.facts.find(f => f.kind === 'TEMPERATURE');
  check('ADV-2', !!t && t.extractedValue === 31, 'typo site temp extracted');
}

// Short messages (1-2 words)
for (const m of ['genset standby', 'PLN normal', 'alarm']) {
  const r = processMessage(m);
  check(`SHORT-${m}`, r.rawText === m, 'short message processed');
}

console.log(`\nMESSAGE INTELLIGENCE: ${pass} PASS / ${fail} FAIL`);
if (fail > 0) process.exitCode = 1;
