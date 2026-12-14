import { extractFactsFromText } from '../src/parser/semantic/naturalLanguageExtractor';

interface Case { id: string; input: string; check: (facts: any[]) => boolean; note: string; }
const cases: Case[] = [
  { id: 'B1', input: 'Teknisi akan melakukan perbaikan.', check: f => f.some(x=>x.kind==='ACTIVITY_STATUS' && x.unit==='PLANNED'), note: 'planned' },
  { id: 'B2', input: 'Teknisi sedang melakukan perbaikan.', check: f => f.some(x=>x.kind==='ACTIVITY_STATUS' && x.unit==='IN_PROGRESS'), note: 'in progress' },
  { id: 'B3', input: 'Perbaikan belum selesai.', check: f => f.some(x=>x.kind==='ACTIVITY_STATUS' && x.unit==='IN_PROGRESS'), note: 'not completed' },
  { id: 'B4', input: 'Perbaikan selesai tetapi belum diuji.', check: f => f.some(x=>x.kind==='ACTIVITY_STATUS' && x.unit==='AWAITING_VERIFICATION'), note: 'awaiting verification' },
  { id: 'B5', input: 'Perbaikan telah diverifikasi.', check: f => f.some(x=>x.kind==='ACTIVITY_STATUS' && x.unit==='VERIFIED'), note: 'verified' },
  { id: 'B6', input: 'Link sudah up tetapi belum dilakukan monitoring lanjutan.', check: f => f.some(x=>x.kind==='ACTIVITY_STATUS' && x.unit==='RESTORED'), note: 'restored' },
  { id: 'B7', input: 'Menunggu spare part.', check: f => f.some(x=>x.kind==='ACTIVITY_STATUS' && x.unit==='PENDING'), note: 'pending' },
  { id: 'B8', input: 'Spare part sudah tersedia, pekerjaan belum dimulai.', check: f => f.some(x=>x.kind==='ACTIVITY_STATUS' && x.unit==='NOT_STARTED'), note: 'not started' },
  { id: 'B9', input: 'Vendor sedang melakukan koordinasi.', check: f => f.some(x=>x.kind==='ACTIVITY_STATUS' && x.unit==='IN_PROGRESS'), note: 'in progress' },
  { id: 'B10', input: 'Monitoring masih berjalan.', check: f => f.some(x=>x.kind==='ACTIVITY_STATUS' && x.unit==='ONGOING'), note: 'ongoing' },
  { id: 'B11', input: 'Problem resolved, verification pending.', check: f => f.some(x=>x.kind==='ACTIVITY_STATUS' && x.unit==='AWAITING_VERIFICATION'), note: 'awaiting verification' },
  { id: 'B12', input: 'Rectifier normal, Battery Bank A abnormal, Battery Bank B normal.', check: f => f.some(x=>x.kind==='STATUS' && /rectifier/i.test(x.equipment||'') && x.unit==='NORMAL') && f.some(x=>x.kind==='STATUS' && /battery/i.test(x.equipment||'') && x.unit==='ABNORMAL'), note: 'component statuses' },
  { id: 'B13', input: 'PTW diminta untuk pekerjaan di MMR.', check: f => f.some(x=>x.kind==='SAFETY' && x.unit==='PERMIT_REQUESTED'), note: 'permit requested' },
  { id: 'B14', input: 'JSA disetujui sebelum pekerjaan.', check: f => f.some(x=>x.kind==='SAFETY' && x.unit==='PERMIT_APPROVED'), note: 'permit approved' },
  { id: 'B15', input: 'Near miss: kabel tersandung di area MMR.', check: f => f.some(x=>x.kind==='SAFETY' && x.unit==='SAFETY_OBSERVATION'), note: 'safety observation' },
  { id: 'B16', input: 'Kebakaran kecil di CLS Kauditan MMR.', check: f => f.some(x=>x.kind==='INCIDENT'), note: 'incident' },
  { id: 'B17', input: 'Kabel putus antara BMH 14 dan 15.', check: f => f.some(x=>x.kind==='INCIDENT'), note: 'cable break incident' },
  { id: 'B18', input: 'PLN normal, ATS transfer otomatis, genset standby.', check: f => f.some(x=>x.kind==='GENSET_STATUS' && x.unit==='STANDBY'), note: 'genset standby' },
  { id: 'B19', input: 'Suhu MMR 24°C kelembapan 62%.', check: f => f.some(x=>x.kind==='TEMPERATURE' && x.value===24) && f.some(x=>x.kind==='HUMIDITY' && x.value===62), note: 'temp+hum' },
  { id: 'B20', input: 'Tidak ada pihak ketiga.', check: f => f.some(x=>x.kind==='THIRD_PARTY' && x.thirdPartyPresent===false), note: 'third party none' }
];

let pass = 0, fail = 0;
for (const c of cases) {
  const r = extractFactsFromText(c.input);
  const ok = c.check(r.facts);
  if (ok) { pass++; console.log(`✅ ${c.id} ${c.note}`); }
  else { fail++; console.log(`❌ ${c.id} ${c.note} -> ${JSON.stringify(r.facts.map((f:any)=>({k:f.kind,u:f.unit,v:f.value})))}`); }
}
console.log(`BLIND EVAL: ${pass} PASS / ${fail} FAIL (of ${cases.length})`);
if (fail > 0) process.exitCode = 1;
