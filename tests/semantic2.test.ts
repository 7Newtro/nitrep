/**
 * SEMANTIC ENGINE v2 TEST SUITE (IMPROVEMENT 2 — Req #1/#3/#4/#5/#14/#24)
 * Observasi NON-NUMERIK: incident, condition/finding, hazard, action, status,
 * equipment reference. REQUIRES CONTEXT hanya bila makna benar-benar tak bisa
 * ditentukan. Tanpa nilai karangan (humidity %, PAC status, severity).
 * Jalankan: npm run test:semantic2
 */

import { parseRawOperationalReport } from '../src/parser/masterParser';
import { extractFactsFromText } from '../src/parser/semantic/naturalLanguageExtractor';
import { readFileSync, readdirSync } from 'fs';

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(name: string, cond: boolean, detail?: string) {
  if (cond) {
    passed++;
    console.log(`  ✅ PASS: ${name}`);
  } else {
    failed++;
    failures.push(name);
    console.log(`  ❌ FAIL: ${name}${detail ? ` — ${detail}` : ''}`);
  }
}
function section(t: string) {
  console.log(`\n=== ${t} ===`);
}

// =============================================================
// WAJIB #1 — "MMR cls manado minahasa 30 derajat pac 1 dan pac 2"
// =============================================================
section('WAJIB 1 — MMR + PAC referenced (tanpa status karangan)');
{
  const s = parseRawOperationalReport('MMR cls manado minahasa 30 derajat pac 1 dan pac 2');

  const tempRow = s.siteCondition.find(
    r => /minahasa/i.test(r.locationGroup) && /mmr/i.test(r.roomName)
  );
  check('Site CLS Manado Minahasa terdeteksi', !!tempRow, JSON.stringify(s.siteCondition.map(r => `${r.locationGroup}|${r.roomName}|${r.temperatureC}`)));
  check('MMR Temperature = 30°C', tempRow?.temperatureC === 30, `got ${tempRow?.temperatureC}`);

  const obs = s.semanticObservations ?? [];
  const pacRefs = obs.filter(o => o.observationType === 'REFERENCE' && /PAC\s*[12]/i.test(o.equipment ?? ''));
  check('PAC 1 referenced', pacRefs.some(o => /PAC\s*1/i.test(o.equipment ?? '')), JSON.stringify(pacRefs));
  check('PAC 2 referenced', pacRefs.some(o => /PAC\s*2/i.test(o.equipment ?? '')));
  check('PAC status UNKNOWN (tidak dikarang WORKING/STANDBY)', !obs.some(o => /PAC\s*[12]/i.test(o.equipment ?? '') && /WORKING|STANDBY|NORMAL|DOWN/i.test(o.unit ?? '')));

  const facts = extractFactsFromText('MMR cls manado minahasa 30 derajat pac 1 dan pac 2');
  check('Tidak ada REQUIRES CONTEXT palsu', facts.facts.every(f => !f.requiresContext), JSON.stringify(facts.facts.filter(f => f.requiresContext)));
}

// =============================================================
// WAJIB #2 — "kebakaran cls kauditan"
// =============================================================
section('WAJIB 2 — Kebakaran = INCIDENT -> Exception/Temuan');
{
  const s = parseRawOperationalReport('kebakaran cls kauditan');
  const obs = s.semanticObservations ?? [];
  const fire = obs.find(o => o.observationType === 'INCIDENT');

  check('Observation INCIDENT terdeteksi', !!fire, JSON.stringify(obs.map(o => `${o.observationType}:${o.metric}`)));
  check('Incident = FIRE / Kebakaran', !!fire && /fire|kebakaran/i.test(`${fire.metric} ${fire.unit ?? ''} ${fire.reason ?? ''}`));
  check('Site = CLS Kauditan', !!fire && /kauditan/i.test(fire.site ?? ''), `site=${fire?.site}`);

  const ef = s.executiveFocus;
  check('Masuk Exception / Temuan', !!ef && ef.exceptions.length > 0, JSON.stringify(ef?.exceptions));
  check('Exception bertipe INCIDENT', !!ef && (ef.exceptionItems ?? []).some(x => x.type === 'INCIDENT'), JSON.stringify(ef?.exceptionItems));
  check('overallStatus = ALERT', ef?.overallStatus === 'ALERT', `got ${ef?.overallStatus}`);
  check('Tidak ada severity/angka karangan', !obs.some(o => o.value !== null && o.value !== undefined));
}

// =============================================================
// WAJIB #3 — "bahaya kelembapan tinggi di ruangan rectifier cls kauditan"
// =============================================================
section('WAJIB 3 — Bahaya kelembapan tinggi = HAZARD (tanpa % karangan)');
{
  const s = parseRawOperationalReport('bahaya kelembapan tinggi di ruangan rectifier cls kauditan');
  const obs = s.semanticObservations ?? [];
  const hazard = obs.find(o => o.observationType === 'HAZARD');

  check('Observation HAZARD terdeteksi', !!hazard, JSON.stringify(obs.map(o => `${o.observationType}:${o.metric}`)));
  check('Hazard = kelembapan tinggi (HIGH_HUMIDITY)', !!hazard && /HUMIDITY|lembap/i.test(`${hazard.unit ?? ''} ${hazard.reason ?? ''}`), `unit=${hazard?.unit}`);
  check('Site = CLS Kauditan', !!hazard && /kauditan/i.test(hazard.site ?? ''), `site=${hazard?.site}`);
  check('Room = Rectifier', !!hazard && /rectifier/i.test(hazard.room ?? ''), `room=${hazard?.room}`);

  check('TIDAK ada nilai % karangan', !obs.some(o => o.metric === 'HUMIDITY' && o.value !== null));
  check('TIDAK ada NEED VALUE palsu untuk kalimat bermakna', (s.requiresContext?.length ?? 0) === 0, JSON.stringify(s.requiresContext));

  const ef = s.executiveFocus;
  check('Masuk Exception / Temuan (HAZARD)', !!ef && (ef.exceptionItems ?? []).some(x => x.type === 'HAZARD'), JSON.stringify(ef?.exceptionItems));
}

// =============================================================
// WAJIB #4 — "bmh kotor site kauditan"
// =============================================================
section('WAJIB 4 — BMH kotor = FINDING -> Exception/Temuan');
{
  const s = parseRawOperationalReport('bmh kotor site kauditan');
  const obs = s.semanticObservations ?? [];
  const finding = obs.find(o => o.observationType === 'FINDING');

  check('Observation FINDING terdeteksi', !!finding, JSON.stringify(obs.map(o => `${o.observationType}:${o.metric}`)));
  check('Finding = DIRTY pada BMH', !!finding && /dirty|kotor/i.test(`${finding.unit ?? ''} ${finding.reason ?? ''} ${finding.equipment ?? ''}`), `unit=${finding?.unit} eq=${finding?.equipment}`);
  check('Site = CLS Kauditan', !!finding && /kauditan/i.test(finding.site ?? ''), `site=${finding?.site}`);

  const ef = s.executiveFocus;
  check('Masuk Exception / Temuan (FINDING)', !!ef && (ef.exceptionItems ?? []).some(x => x.type === 'FINDING'), JSON.stringify(ef?.exceptionItems));
}

// =============================================================
// Req #1 — STATUS & ACTION non-numerik
// =============================================================
section('Req #1 — STATUS perangkat & ACTION/mitigasi');
{
  const facts = extractFactsFromText('PAC 1 Working, PAC 2 Standby');
  const st = facts.facts.filter(f => f.kind === 'STATUS');
  check('"PAC 1 Working" -> STATUS WORKING', st.some(f => f.equipment === 'PAC 1' && f.unit === 'WORKING'), JSON.stringify(st.map(f => `${f.equipment}:${f.unit}`)));
  check('"PAC 2 Standby" -> STATUS STANDBY', st.some(f => f.equipment === 'PAC 2' && f.unit === 'STANDBY'));

  const s = parseRawOperationalReport('CLS Kauditan aman. Mitigasi pemadaman dilakukan tim. Monitoring arah api terus dilakukan.');
  const acts = (s.semanticObservations ?? []).filter(o => o.observationType === 'ACTION');
  check('ACTION MITIGATION terdeteksi', acts.some(o => /MITIGATION/i.test(o.unit ?? '')), JSON.stringify(acts.map(o => o.unit)));
  check('ACTION MONITORING terdeteksi', acts.some(o => /MONITORING/i.test(o.unit ?? '')));
}

// =============================================================
// Req #4 — REQUIRES CONTEXT hanya untuk makna yang benar2 tak jelas
// =============================================================
section('Req #4 — REQUIRES CONTEXT cerdas');
{
  // "suhu MMR" tanpa nilai & tanpa keterangan kualitatif = NEED VALUE sah
  const s1 = parseRawOperationalReport('suhu MMR cls kauditan.');
  check('"suhu MMR" tanpa nilai -> REQUIRES CONTEXT (jujur)', (s1.requiresContext?.length ?? 0) > 0, JSON.stringify(s1.requiresContext));

  // Kalimat bermakna jelas TIDAK boleh NEED VALUE
  for (const t of ['kebakaran cls kauditan', 'bmh kotor site kauditan', 'bahaya kelembapan tinggi di ruangan rectifier cls kauditan']) {
    const st = parseRawOperationalReport(t);
    check(`"${t}" -> 0 REQUIRES CONTEXT`, (st.requiresContext?.length ?? 0) === 0, JSON.stringify(st.requiresContext));
  }
}

// =============================================================
// Req #21/#24 — Smoke: seluruh corpus tim lolos pipeline baru
// =============================================================
section('Req #24 — Smoke seluruh corpus (tidak melempar error)');
{
  const dir = 'contoh inputan laporan tim';
  const files = readdirSync(dir).filter(f => f.toLowerCase().endsWith('.txt'));
  let ok = 0;
  for (const f of files) {
    try {
      const txt = readFileSync(`${dir}/${f}`, 'utf-8');
      const st = parseRawOperationalReport(txt);
      // Setiap observasi harus punya destination (kontrak dashboard registry)
      const allDest = (st.semanticObservations ?? []).every(o => !!o.destination);
      if (allDest) ok++;
      else console.log(`    ⚠️ ${f}: ada observasi tanpa destination`);
    } catch (e) {
      console.log(`    ❌ ${f}: ${(e as Error).message}`);
    }
  }
  check(`Semua ${files.length} file corpus lolos (observasi punya destination)`, ok === files.length, `${ok}/${files.length}`);
}

// =============================================================
// Regresi — kebakaran tidak merusak jalur subsea fault lain
// =============================================================
section('Regresi — incident tidak memicu false exception lain');
{
  const s = parseRawOperationalReport('MMR cls kauditan 25 derajat. Genset standby. Tidak ada pekerjaan pihak ke-3.');
  const ef = s.executiveFocus;
  check('Laporan normal tanpa incident -> 0 exception', !!ef && ef.exceptions.length === 0, JSON.stringify(ef?.exceptions));
  check('overallStatus NORMAL', ef?.overallStatus === 'NORMAL', `got ${ef?.overallStatus}`);
}

console.log(`\n===========================================`);
console.log(`SEMANTIC v2 HASIL: ${passed} PASS, ${failed} FAIL`);
if (failures.length) console.log(`Gagal: ${failures.join(' | ')}`);
console.log(`===========================================`);
process.exit(failed > 0 ? 1 : 0);
