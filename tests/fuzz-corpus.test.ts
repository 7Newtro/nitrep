import { extractFactsFromText } from '../src/parser/semantic/naturalLanguageExtractor';
import { writeFileSync } from 'fs';

// Seeded PRNG (mulberry32)
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SITES = ['CLS Kauditan', 'DC MDO Centrum', 'CLS Manado Minahasa'];
const ROOMS = ['MMR', 'NMS', 'R. SEA-US', 'Rectifier 1', 'Data Center'];
const pick = (r: () => number, arr: string[]) => arr[Math.floor(r() * arr.length)];

const failures: any[] = [];
let executed = 0;
let uniqueInputs = new Set<string>();

for (let seed = 1; seed <= 200; seed++) {
  const r = rng(seed);
  const nCases = 20;
  for (let c = 0; c < nCases; c++) {
    const site = pick(r, SITES);
    const room = pick(r, ROOMS);
    const temp = Math.floor(r() * 15 + 18);
    const hum = Math.floor(r() * 40 + 30);
    // random ordering / punctuation / missing context
    const parts = [
      `${site} ${room} suhu ${temp}°C`,
      `kelembapan ${hum}%`,
      r() > 0.5 ? 'Genset standby' : 'Genset running',
      r() > 0.7 ? 'Tidak ada pihak ketiga' : 'Terdapat aktivitas pihak ketiga'
    ];
    // shuffle
    for (let i = parts.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [parts[i], parts[j]] = [parts[j], parts[i]];
    }
    const input = parts.join(r() > 0.5 ? '. ' : ', ') + '.';
    uniqueInputs.add(input);
    executed++;
    try {
      const res = extractFactsFromText(input);
      const facts = res.facts;
      // Invariants
      const tFact = facts.find(f => f.kind === 'TEMPERATURE');
      const hFact = facts.find(f => f.kind === 'HUMIDITY');
      if (!tFact || tFact.value !== temp) {
        failures.push({ seed, input, reason: 'TEMP mismatch', got: tFact?.value, expected: temp });
      }
      if (!hFact || hFact.value !== hum) {
        failures.push({ seed, input, reason: 'HUM mismatch', got: hFact?.value, expected: hum });
      }
      if (hFact && hFact.unit === '°C') {
        failures.push({ seed, input, reason: 'HUM unit wrong', got: hFact.unit });
      }
    } catch (e: any) {
      failures.push({ seed, input, reason: 'THREW', error: String(e) });
    }
  }
}

const report = {
  seeds: 200,
  uniqueInputs: uniqueInputs.size,
  executed,
  failures: failures.length,
  failureSamples: failures.slice(0, 20)
};
writeFileSync('tests/fuzz-results.json', JSON.stringify(report, null, 2));
console.log(`FUZZ: unique=${uniqueInputs.size} executed=${executed} failures=${failures.length}`);
if (failures.length > 0) {
  console.log('First failure:', JSON.stringify(failures[0]));
  process.exitCode = 1;
}