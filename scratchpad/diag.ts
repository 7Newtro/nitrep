import 'dotenv/config';
import fs from 'node:fs';
import { understandDocument } from '../server/documentUnderstanding';
import { dashboardMapOperational } from '../server/openrouter';

const longText = JSON.parse(fs.readFileSync('scratchpad/p_long.json', 'utf8')).text;
const fullText = 'Morning check CLS Kauditan. Battery room lantai 1, AC pertama ON, AC kedua standby. Temperature 21.5°C. Ada kebocoran kecil di saluran pendingin. Ruang generator aman, generator masih OFF karena PLN normal. ATS motorized normal. CCTV 21 display dan 3 tidak tampil. APAR ada 8 unit, satu tekanan rendah. Catatan security: Mancarli.';

type Attempt = {
  run: number;
  label: string;
  kind: string;
  attemptIndex: number;
  status: number;
  elapsedMs: number;
  model: string | null;
  routedModel: string | null;
  finishReason: string | null;
  usage: any;
  contentLength: number;
  maxTokensSent: number | null;
  inputCharsSent: number | null;
  reason: string | null;
  error: any;
  resultOk: boolean | null;
  resultKeys: string[] | null;
};

const attempts: Attempt[] = [];

const originalFetch = global.fetch;
global.fetch = async (input: any, init?: any) => {
  const body = init?.body ? JSON.parse(String(init.body)) : null;
  const start = Date.now();
  const res = await originalFetch(input, init);
  const clone = res.clone();
  const text = await clone.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { json = text; }
  const attempt: Attempt = {
    run: (global as any).__run ?? 0,
    label: (global as any).__label ?? '',
    kind: (global as any).__kind ?? '',
    attemptIndex: attempts.filter(a => a.run === (global as any).__run && a.label === (global as any).__label && a.kind === (global as any).__kind).length + 1,
    status: res.status,
    elapsedMs: Date.now() - start,
    model: json?.model ?? null,
    routedModel: json?.model ?? null,
    finishReason: json?.choices?.[0]?.finish_reason ?? null,
    usage: json?.usage ?? null,
    contentLength: (json?.choices?.[0]?.message?.content ?? '').length,
    maxTokensSent: body?.max_tokens ?? null,
    inputCharsSent: body?.messages?.reduce((acc: number, m: any) => acc + (m?.content?.length ?? 0), 0) ?? null,
    reason: null,
    error: json?.error ?? null,
    resultOk: null,
    resultKeys: null
  };
  attempts.push(attempt);
  (global as any).__lastAttempt = attempt;
  return new Response(text, { status: res.status, statusText: res.statusText, headers: res.headers });
};

function summarizeResult(r: any): { ok: boolean | null; keys: string[] | null; reason: string | null; extra: any } {
  if (!r || typeof r !== 'object') return { ok: null, keys: null, reason: null, extra: r };
  const ok = typeof r.ok === 'boolean' ? r.ok : null;
  const keys = Object.keys(r);
  const reason = typeof r.reason === 'string' ? r.reason : (typeof r.error === 'string' ? r.error : null);
  const extra: any = {};
  if (r.ir) extra.irSections = r.ir?.dynamicSections?.length ?? null;
  if (r.fields) extra.fields = r.fields?.length ?? null;
  if (r.documentIR) extra.documentIRSections = r.documentIR?.dynamicSections?.length ?? null;
  if (r.usage) extra.usage = r.usage;
  if (r.model) extra.model = r.model;
  return { ok, keys, reason, extra };
}

async function runOne(label: string, kind: string, fn: (text: string) => Promise<any>, text: string, runIndex: number) {
  (global as any).__run = runIndex;
  (global as any).__label = label;
  (global as any).__kind = kind;
  const start = Date.now();
  let result: any = null;
  let thrown: any = null;
  try { result = await fn(text); } catch (e) { thrown = e; }
  const elapsed = Date.now() - start;
  const s = summarizeResult(result);
  const last = (global as any).__lastAttempt;
  if (last) {
    last.reason = s.reason;
    last.resultOk = s.ok;
    last.resultKeys = s.keys;
    last.elapsedMs = elapsed;
  }
  console.log(JSON.stringify({
    label, kind, run: runIndex, elapsedMs: elapsed,
    result: s,
    http: last ? { status: last.status, finishReason: last.finishReason, model: last.model, usage: last.usage, contentLength: last.contentLength, maxTokensSent: last.maxTokensSent, inputCharsSent: last.inputCharsSent, error: last.error } : null
  }));
  console.log('---');
  if (thrown) console.log('THROWN:', String(thrown));
  return { result, last };
}

async function main() {
  const scenarios: { label: string; kind: string; fn: (t: string) => Promise<any>; text: string }[] = [
    { label: 'full-cls', kind: 'document-understand', fn: (t) => understandDocument({ text: t }), text: fullText },
    { label: 'full-cls', kind: 'dashboard-mapping', fn: (t) => dashboardMapOperational({ text: t }), text: fullText },
    { label: 'long-patrol', kind: 'document-understand', fn: (t) => understandDocument({ text: t }), text: longText },
    { label: 'long-patrol', kind: 'dashboard-mapping', fn: (t) => dashboardMapOperational({ text: t }), text: longText },
  ];

  let runIndex = 0;
  for (const sc of scenarios) {
    for (let i = 1; i <= 3; i++) {
      runIndex++;
      await runOne(sc.label, sc.kind, sc.fn, sc.text, runIndex);
    }
  }

  fs.writeFileSync('scratchpad/diag-attempts.json', JSON.stringify(attempts, null, 2));
  console.log('WROTE scratchpad/diag-attempts.json with', attempts.length, 'attempts');
}

main().catch(e => { console.error(e); process.exit(1); });
