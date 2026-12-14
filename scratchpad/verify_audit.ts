import { initOpenRouterServer } from '../server/openrouter';
import { dashboardMapOperational } from '../server/openrouter';
import { understandDocument } from '../server/documentUnderstanding';

process.env.NODE_ENV = 'development';
process.env.OPENROUTER_ENABLED = 'true';
process.env.OPENAI_API_KEY = 'sk-TEST_DUMMY_KEY_1234567890';
process.env.OPENROUTER_TIMEOUT_MS = '200';
initOpenRouterServer();

let pass = 0, fail = 0;
function check(name: string, cond: boolean, detail?: string) {
  if (cond) { pass++; console.log('PASS', name); }
  else { fail++; console.log('FAIL', name, detail || ''); }
}

const originalFetch = globalThis.fetch;
function mockFetch(impl: any) { globalThis.fetch = impl as any; }
function restoreFetch() { globalThis.fetch = originalFetch; }

// 1. max_tokens in outgoing request
{
  let captured: any = null;
  mockFetch(async (url: any, init: any) => {
    captured = JSON.parse(init.body);
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"summary":"ok","fields":[],"missingInformation":[],"conflicts":[]}' }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }, model: 'm' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  const r = await dashboardMapOperational({ text: 'CLS Kauditan suhu 22' });
  check('dashboard mapping returns ok on valid JSON', r.ok === true);
  check('dashboard mapping outgoing max_tokens === 16384', captured?.max_tokens === 16384, String(captured?.max_tokens));
  // document understanding
  let captured2: any = null;
  mockFetch(async (url: any, init: any) => {
    captured2 = JSON.parse(init.body);
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"documentType":"UNKNOWN","dynamicSections":[],"originalText":"x"}' }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }, model: 'm' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  const r2 = await understandDocument({ text: 'CLS Kauditan suhu 22' });
  check('document understanding returns ok on valid JSON', r2.ok === true);
  check('document understanding outgoing max_tokens === 16384', captured2?.max_tokens === 16384, String(captured2?.max_tokens));
  restoreFetch();
}

// 2. HTTP 402 classification
{
  mockFetch(async () => new Response('{"error":{"message":"requires more credits"}}', { status: 402, headers: { 'Content-Type': 'application/json' } }));
  const r: any = await dashboardMapOperational({ text: 'CLS Kauditan suhu 22' });
  check('402 -> ok:false', r.ok === false);
  check('402 -> reason mentions kredit', /kredit/i.test(r.reason), r.reason);
  check('402 -> not token exhaustion', !/terpotong|token output/i.test(r.reason), r.reason);
  restoreFetch();
}

// 3. empty choices
{
  mockFetch(async () => new Response(JSON.stringify({ choices: [], usage: { prompt_tokens: 1, completion_tokens: 0, total_tokens: 1 } }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  const r: any = await dashboardMapOperational({ text: 'CLS Kauditan suhu 22' });
  check('empty choices -> ok:false', r.ok === false);
  check('empty choices -> reason mentions choices kosong', /choices kosong/i.test(r.reason), r.reason);
  restoreFetch();
}

// 4. refusal
{
  mockFetch(async () => new Response(JSON.stringify({ choices: [{ message: { content: '', refusal: 'cannot' }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  const r: any = await dashboardMapOperational({ text: 'CLS Kauditan suhu 22' });
  check('refusal -> ok:false', r.ok === false);
  check('refusal -> reason mentions menolak', /menolak/i.test(r.reason), r.reason);
  restoreFetch();
}

// 5. token exhaustion / truncation
{
  mockFetch(async () => new Response(JSON.stringify({ choices: [{ message: { content: '' }, finish_reason: 'length' }], usage: { prompt_tokens: 1, completion_tokens: 8192, total_tokens: 8193, completion_tokens_details: { reasoning_tokens: 8192 } } }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  const r: any = await dashboardMapOperational({ text: 'CLS Kauditan suhu 22' });
  check('truncation -> ok:false', r.ok === false);
  check('truncation -> reason mentions terpotong', /terpotong/i.test(r.reason), r.reason);
  restoreFetch();
}

// 6. empty output (no truncation)
{
  mockFetch(async () => new Response(JSON.stringify({ choices: [{ message: { content: '' }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 0, total_tokens: 1, completion_tokens_details: { reasoning_tokens: 0 } } }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  const r: any = await dashboardMapOperational({ text: 'CLS Kauditan suhu 22' });
  check('empty output -> ok:false', r.ok === false);
  check('empty output -> reason mentions output kosong', /output kosong/i.test(r.reason), r.reason);
  restoreFetch();
}

// 7. malformed JSON
{
  mockFetch(async () => new Response(JSON.stringify({ choices: [{ message: { content: '{bad json' }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  const r: any = await dashboardMapOperational({ text: 'CLS Kauditan suhu 22' });
  check('malformed JSON -> ok:false', r.ok === false);
  check('malformed JSON -> reason mentions JSON valid', /JSON valid/i.test(r.reason), r.reason);
  restoreFetch();
}

// 8. timeout
{
  mockFetch(async (_url: any, init: any) => {
    return new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const e = new Error('aborted'); (e as any).name = 'AbortError'; reject(e);
      });
    });
  });
  const r: any = await dashboardMapOperational({ text: 'CLS Kauditan suhu 22' });
  check('timeout -> ok:false', r.ok === false);
  check('timeout -> reason mentions timeout', /timeout/i.test(r.reason), r.reason);
  restoreFetch();
}

// 9. reasoning tokens handled separately from content (content present with reasoning tokens)
{
  mockFetch(async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"summary":"ok","fields":[],"missingInformation":[],"conflicts":[]}' }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 100, total_tokens: 101, completion_tokens_details: { reasoning_tokens: 80 } }, model: 'm' }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  const r: any = await dashboardMapOperational({ text: 'CLS Kauditan suhu 22' });
  check('content with reasoning tokens -> ok:true', r.ok === true);
  restoreFetch();
}

console.log(`\nRESULT: ${pass} PASS / ${fail} FAIL`);
process.exit(fail === 0 ? 0 : 1);
