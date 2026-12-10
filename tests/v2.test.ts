/**
 * V2 SEMANTIC AI ENGINE — REQUIREMENT COVERAGE TESTS
 * Jalankan: npx tsx tests/v2.test.ts
 *
 * Cakupan requirement yang belum punya test sebelumnya:
 * - Req #4   : timestamp lengkap + timezone Asia/Makassar (WITA, UTC+08:00)
 * - Req #11  : REPORT KNOWLEDGE GRAPH artefak eksplisit
 * - Req #28/#51/#53 : executive focus data invariant + no false conclusion
 * - Req #37/#38/#49 : semantic observations — source span/offset + session binding
 * - Req #39/#47     : AI gagal tidak mematikan app; hybrid >= deterministic
 * - Req #41  : matriks CONTEXT (site/date/weather/team di header & body) + random order
 * - Req #43  : synthetic adversarial variations dari corpus
 * - Req #58  : pipeline tahapan NYATA [1]..[8] (+[9] Ready oleh UI)
 */

import { parseRawOperationalReport } from '../src/parser/masterParser';
import { normalizeDateToIso, extractDocumentContext } from '../src/parser/semantic/documentContext';
import { buildReportKnowledgeGraph, describeKnowledgeGraph } from '../src/parser/semantic/knowledgeGraph';
import { runSemanticPipeline, PIPELINE_STAGE_LABELS } from '../src/services/semanticPipeline';

let passed = 0;
let failed = 0;

function check(name: string, cond: boolean, detail?: string) {
  if (cond) {
    passed++;
    console.log(`  ✅ PASS: ${name}`);
  } else {
    failed++;
    console.log(`  ❌ FAIL: ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function section(title: string) {
  console.log(`\n=== ${title} ===`);
}

const CANONICAL = 'CLS Kauditan\n01 Oktober 2026\nCuaca berawan\n\nBBM genset 500L\nConv normal\nMMR 31°C';

async function main() {
  // -------------------------------------------------------------
  // Req #4 — Timestamp lengkap + timezone Asia/Makassar (WITA)
  // -------------------------------------------------------------
  section('Req #4 — Timestamp + timezone Asia/Makassar (WITA, UTC+08:00)');
  {
    const n = normalizeDateToIso('2026-10-01 09:30:00');
    check('timestamp naive -> ISO +08:00 (WITA)', n?.iso === '2026-10-01T09:30:00+08:00', `got ${n?.iso}`);

    const n2 = normalizeDateToIso('2026-10-01T01:00:00-05:00');
    check('timestamp dengan offset eksplisit dipertahankan', n2?.iso === '2026-10-01T01:00:00-05:00', `got ${n2?.iso}`);

    const n3 = normalizeDateToIso('2026-10-01');
    check('date-only tetap YYYY-MM-DD tanpa offset', n3?.iso === '2026-10-01', `got ${n3?.iso}`);

    const st = parseRawOperationalReport('CLS Kauditan\n2026-10-01 09:30:00\nMMR 31°C');
    check('state.documentContext.reportTimezone = WITA', /Asia\/Makassar/.test(st.documentContext?.reportTimezone ?? ''), `got ${st.documentContext?.reportTimezone}`);
    check('dateIso timestamp dinormalisasi +08:00', st.documentContext?.reportDateIso === '2026-10-01T09:30:00+08:00', `got ${st.documentContext?.reportDateIso}`);
  }

  // -------------------------------------------------------------
  // Req #11 — REPORT KNOWLEDGE GRAPH artefak eksplisit
  // -------------------------------------------------------------
  section('Req #11 — REPORT KNOWLEDGE GRAPH');
  {
    const g = buildReportKnowledgeGraph();
    check('node SITE:CLS_KAUDITAN', g.nodes.some(n => n.id === 'SITE:CLS_KAUDITAN' && n.type === 'SITE'));
    check('node TEAM:CME/OSP/NIT', ['CME', 'OSP', 'NIT'].every(t => g.nodes.some(n => n.id === `TEAM:${t}`)));
    check('node METRIC:TEMPERATURE', g.nodes.some(n => n.id === 'METRIC:TEMPERATURE' && n.type === 'METRIC'));
    check('node ROOM (R. SEA-US dari registry)', g.nodes.some(n => n.type === 'ROOM' && n.label === 'R. SEA-US'));
    check('edge TEAM->SITE (OPERATES)', g.edges.some(e => e.from === 'TEAM:CME' && e.to === 'SITE:CLS_KAUDITAN' && e.relation === 'OPERATES'));
    check('edge METRIC->UNIT (MEASURED_IN)', g.edges.some(e => e.from === 'METRIC:TEMPERATURE' && e.to === 'UNIT:°C' && e.relation === 'MEASURED_IN'));
    check('edge EQUIPMENT->METRIC (GENSET->FUEL_LEVEL)', g.edges.some(e => e.from === 'EQUIPMENT:GENSET' && e.to === 'METRIC:FUEL_LEVEL'));
    check('edge SYSTEM->SITE (SEA-US LANDS_AT Kauditan)', g.edges.some(e => e.from === 'SYSTEM:SEA-US' && e.to === 'SITE:CLS_KAUDITAN'));

    const s = describeKnowledgeGraph();
    check('summary konsisten dgn graf', s.totalNodes === g.nodes.length && s.totalEdges === g.edges.length);
    check('semua node punya label', g.nodes.every(n => n.label.length > 0));
    check('tidak ada edge menggantung (endpoint tanpa node)', g.edges.every(e =>
      g.nodes.some(n => n.id === e.from) && g.nodes.some(n => n.id === e.to)
    ));
  }

  // -------------------------------------------------------------
  // Req #28/#51/#53 — Executive focus invariant (data-correct)
  // -------------------------------------------------------------
  section('Req #28/#51/#53 — Executive focus dari validated state');
  {
    const st = parseRawOperationalReport(CANONICAL);
    const ef = st.executiveFocus;
    check('executiveFocus terisi', !!ef);
    check('overallStatus NORMAL/MONITORING (31°C = WATCH = data-correct)',
      ef?.overallStatus === 'MONITORING' || ef?.overallStatus === 'NORMAL', `got ${ef?.overallStatus}`);
    check('keyObservations menyebut MMR & BBM',
      !!ef?.keyObservations.some(o => /MMR/i.test(o)) && !!ef?.keyObservations.some(o => /BBM/i.test(o)),
      JSON.stringify(ef?.keyObservations));
    check('exception menyebut MMR (31°C di atas band nyaman)', !!ef?.exceptions.some(e => /MMR/i.test(e)));
    check('hasExceptionAnalysis = true (ada data terverifikasi)', ef?.hasExceptionAnalysis === true);
    check('focus menyebut site CLS Kauditan', /Kauditan/i.test(ef?.focus ?? ''));

    // Konteks ada tapi TANPA fakta operasional -> INSUFFICIENT_DATA (no false conclusion)
    const st3 = parseRawOperationalReport('CLS Kauditan\n01 Oktober 2026');
    check('context tanpa fakta -> INSUFFICIENT_DATA', st3.executiveFocus?.overallStatus === 'INSUFFICIENT_DATA', `got ${st3.executiveFocus?.overallStatus}`);
    check('fokus jujur: tidak ada data terverifikasi', /tidak ada data operasional terverifikasi/i.test(st3.executiveFocus?.focus ?? ''));

    // Input acak -> gate menolak (empty), bukan dashboard lama
    const st4 = parseRawOperationalReport('hello test abc');
    check('input acak -> tidak parsed (empty state)', st4.isParsed === false);
  }

  // -------------------------------------------------------------
  // Req #37/#38/#49 — Semantic observations: span + offset + session
  // -------------------------------------------------------------
  section('Req #37/#38/#49 — Semantic observations (source span/offset + session)');
  {
    const raw = 'CLS Kauditan\n01 Oktober 2026\nBBM genset 500L\nMMR 31°C';
    const st = parseRawOperationalReport(raw);
    const obs = st.semanticObservations ?? [];
    check('observasi terstruktur ada', obs.length > 0, `got ${obs.length}`);

    const fuel = obs.find(o => o.metric === 'FUEL_LEVEL' && o.value === 500);
    check('observasi FUEL_LEVEL=500 ada', !!fuel);
    check('sessionId = sessionMetadata.sessionId (Req #49)', !!fuel && fuel.sessionId === st.sessionMetadata?.sessionId);
    check('capturedAt ISO valid (Req #49)', !!fuel && !Number.isNaN(Date.parse(fuel.capturedAt)));
    check('source = RAW_REPORT (Req #49)', fuel?.source === 'RAW_REPORT');
    check('destination = POWER->GENERATOR->FUEL (Req #23)', fuel?.destination === 'POWER→GENERATOR→FUEL', `got ${fuel?.destination}`);

    if (fuel?.sourceOffset) {
      const span = raw.slice(fuel.sourceOffset.start, fuel.sourceOffset.end);
      check('offset fuel memotong teks sumber yang benar (Req #38)', /500\s*L/i.test(span), `got "${span}"`);
      check('offset fuel base = raw (teks asli operator)', (fuel.sourceOffset.base ?? 'raw') === 'raw');
    } else {
      check('offset fuel ada (Req #38)', false);
    }

    // reasonCode: site diikat dari context dokumen -> INHERITED (V2 Req #3)
    check('reasonCode INHERITED (site dari context dokumen)', fuel?.reasonCode === 'INHERITED', `got ${fuel?.reasonCode}`);

    const temp = obs.find(o => o.metric === 'TEMPERATURE' && o.value === 31);
    if (temp?.sourceOffset) {
      const span = raw.slice(temp.sourceOffset.start, temp.sourceOffset.end);
      check('offset temp -> segmen "MMR 31°C"', /MMR\s*31/i.test(span), `got "${span}"`);
    } else {
      check('offset temp ada', false);
    }

    // Site+room+value dalam satu segmen (binding lokal) -> EXPLICIT;
    // site tidak disebut -> NEEDS_REVIEW (tidak menebak, Req #53)
    const stExplicit = parseRawOperationalReport('Kauditan MMR 31°C');
    const tempExplicit = (stExplicit.semanticObservations ?? []).find(o => o.metric === 'TEMPERATURE' && o.value === 31);
    check('reasonCode EXPLICIT saat site terikat lokal', tempExplicit?.reasonCode === 'EXPLICIT', `got ${tempExplicit?.reasonCode}`);

    const stNoSite = parseRawOperationalReport('MMR 31°C');
    const tempNoSite = (stNoSite.semanticObservations ?? []).find(o => o.metric === 'TEMPERATURE' && o.value === 31);
    check('reasonCode NEEDS_REVIEW saat site tidak disebut (no-hallucination)', tempNoSite?.reasonCode === 'NEEDS_REVIEW', `got ${tempNoSite?.reasonCode}`);
  }

  // -------------------------------------------------------------
  // Req #58 — Pipeline tahapan nyata [1]..[8]
  // -------------------------------------------------------------
  section('Req #58 — Pipeline stages nyata');
  {
    const stages: number[] = [];
    const st = await runSemanticPipeline(CANONICAL, undefined, undefined, s => stages.push(s));
    check('stage monotonic tidak turun', stages.every((s, i) => i === 0 || s >= stages[i - 1]), JSON.stringify(stages));
    check('mencapai stage 8 (executive focus)', stages.includes(8), JSON.stringify(stages));
    check('label [9] = Ready.', PIPELINE_STAGE_LABELS[8] === 'Ready.');
    check('hasil pipeline = hasil deterministic (BBM 500)', st.bbmGenset.some(b => b.dailyTankLiters === 500));
    check('hasil pipeline punya executiveFocus', !!st.executiveFocus);
  }

  // -------------------------------------------------------------
  // Req #39/#47 — Pipeline tetap deterministic (tanpa AI browser)
  // Batch 1: modul AI browser (aiEngine + semanticAiWorker) dihapus karena
  // tidak pernah dikonsumsi. Invarian yang diuji tetap: hasil pipeline murni
  // deterministik dan stabil antar pemanggilan.
  // -------------------------------------------------------------
  section('Req #39/#47 — Pipeline deterministic & stabil');
  {
    const before = parseRawOperationalReport(CANONICAL);
    const after = parseRawOperationalReport(CANONICAL);
    check('hasil deterministic identik antar pemanggilan',
      JSON.stringify(before.executiveFocus) === JSON.stringify(after.executiveFocus) &&
      before.siteCondition.every((r, i) => r.temperatureC === after.siteCondition[i]?.temperatureC));

    const viaPipeline = await runSemanticPipeline(CANONICAL, undefined, undefined, () => {});
    check('pipeline fallback main-thread = deterministic output',
      viaPipeline.bbmGenset.some(b => b.dailyTankLiters === 500) && !!viaPipeline.executiveFocus);
  }

  // -------------------------------------------------------------
  // Req #41 — CONTEXT matrix: team/date/weather/site di header & body
  // -------------------------------------------------------------
  section('Req #41 — CONTEXT: header & body (site/date/weather/team)');
  {
    const h = extractDocumentContext('SITE: CLS Kauditan\nDATE: 01 October 2026\nWEATHER: Cloudy\nTEAM: CME');
    check('site di header', h.siteId === 'CLS_KAUDITAN', `got ${h.siteId}`);
    check('date di header', h.dateIso === '2026-10-01', `got ${h.dateIso}`);
    check('weather di header', h.weather === 'CLOUDY', `got ${h.weather}`);
    check('team di header (TEAM: CME)', h.team === 'CME', `got ${h.team}`);

    const b = extractDocumentContext('Laporan harian NIT\nMMR 31°C\n\nKauditan\nberawan\n01 Oktober 2026\nCME:');
    check('site di body (standalone)', b.siteId === 'CLS_KAUDITAN', `got ${b.siteId}`);
    check('weather di body (berawan)', b.weather === 'CLOUDY', `got ${b.weather}`);
    check('date di body', b.dateIso === '2026-10-01', `got ${b.dateIso}`);
    check('team di body (CME:)', b.team === 'CME', `got ${b.team}`);

    // Team ikut ke executive focus (Req #17)
    const stTeam = parseRawOperationalReport('CLS Kauditan\n01 Oktober 2026\nCME:\nBBM genset 500L');
    check('focus menyebut Tim CME', /Tim CME/i.test(stTeam.executiveFocus?.focus ?? ''), `got "${stTeam.executiveFocus?.focus}"`);
  }

  // -------------------------------------------------------------
  // Req #41 — RANDOM ORDER: site setelah metrik (order bukan sumber kebenaran)
  // -------------------------------------------------------------
  section('Req #41 — RANDOM ORDER (site di akhir)');
  {
    const st = parseRawOperationalReport('MMR 31°C\nBBM genset 500L\nConv normal\nberawan\n01 Oktober 2026\nCLS Kauditan');
    check('site tetap CLS_KAUDITAN walau di akhir', st.documentContext?.siteId === 'CLS_KAUDITAN', `got ${st.documentContext?.siteId}`);
    check('BBM 500 tercatat (inheritance)', st.bbmGenset.some(b => b.dailyTankLiters === 500));
    check('MMR 31°C tercatat', st.siteCondition.some(r => r.temperatureC === 31 && /MMR/i.test(r.roomName)));
    check('date 2026-10-01', st.documentContext?.reportDateIso === '2026-10-01');
  }

  // -------------------------------------------------------------
  // Req #43 — Synthetic adversarial variations dari corpus
  // -------------------------------------------------------------
  section('Req #43 — Adversarial variations (invariant semantic tetap)');
  {
    const invariants = (label: string, st: ReturnType<typeof parseRawOperationalReport>) => {
      check(`${label}: site CLS_KAUDITAN`, st.documentContext?.siteId === 'CLS_KAUDITAN', `got ${st.documentContext?.siteId}`);
      check(`${label}: BBM 500L`, st.bbmGenset.some(b => b.dailyTankLiters === 500));
      check(`${label}: MMR 31°C`, st.siteCondition.some(r => r.temperatureC === 31 && /MMR/i.test(r.roomName)));
      check(`${label}: date 2026-10-01`, st.documentContext?.reportDateIso === '2026-10-01', `got ${st.documentContext?.reportDateIso}`);
    };

    invariants('reversed-order', parseRawOperationalReport('MMR 31°C\nConv normal\nBBM genset 500L\nCuaca berawan\n01 Oktober 2026\nCLS Kauditan'));
    invariants('lowercase', parseRawOperationalReport('cls kauditan\n01 oktober 2026\ncuaca berawan\nbbm genset 500l\nconv normal\nmmr 31°c'));
    invariants('uppercase', parseRawOperationalReport('CLS KAUDITAN\n01 OKTOBER 2026\nCUACA BERAWAN\nBBM GENSET 500L\nCONV NORMAL\nMMR 31°C'));
    invariants('shorthand-suhu', parseRawOperationalReport('CLS Kauditan\n01 Oktober 2026\nmmr suhu 31\nbbm genset 500 liter\nconv normal'));
    invariants('fragmented-31C', parseRawOperationalReport('CLS Kauditan\n01 Oktober 2026\nBBM genset\n500 liter\nConv normal\nMMR 31 C'));
  }

  // -------------------------------------------------------------
  // Ringkasan
  // -------------------------------------------------------------
  console.log(`\n========================================`);
  console.log(`TOTAL: ${passed} passed, ${failed} failed`);
  console.log(`========================================\n`);
  if (failed > 0) process.exitCode = 1;
}

main().catch(err => {
  console.error('FATAL:', err);
  process.exitCode = 1;
});
