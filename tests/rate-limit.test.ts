/**
 * RATE LIMIT IDENTITY TEST (Batch 1 — AUD-04)
 *
 * Membuktikan bahwa limiter memakai `req.ip` (yang diisi Express dari
 * X-Forwarded-For tepercaya setelah `trust proxy` dikonfigurasi), BUKAN header
 * X-Forwarded-For mentah dari klien. Header mentah dapat dipalsukan sehingga
 * setiap request mendapat bucket baru dan limit tidak berfungsi.
 *
 * Jalankan: npm run test:rate-limit
 */

import type { Request, Response } from 'express';
import { createRateLimit } from '../server/security';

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

function section(title: string) {
  console.log(`\n=== ${title} ===`);
}

interface FakeResponse {
  code: number;
  body: unknown;
  status(code: number): FakeResponse;
  json(body: unknown): FakeResponse;
}

function makeResponse(): FakeResponse {
  const res: FakeResponse = {
    code: 200,
    body: null,
    status(code: number) {
      res.code = code;
      return res;
    },
    json(body: unknown) {
      res.body = body;
      return res;
    }
  };
  return res;
}

function makeRequest(ip: string, forwardedFor?: string): Request {
  return {
    ip,
    socket: { remoteAddress: ip },
    headers: forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}
  } as unknown as Request;
}

function hit(limiter: ReturnType<typeof createRateLimit>, req: Request): FakeResponse {
  const res = makeResponse();
  let nextCalled = false;
  limiter(req, res as unknown as Response, () => {
    nextCalled = true;
  });
  return { ...res, code: nextCalled ? 200 : res.code } as FakeResponse;
}

// =============================================================
// 1. LIMIT DASAR PER IP
// =============================================================
section('1. Limit per IP');

{
  const limiter = createRateLimit(2);
  const ip = '203.0.113.10';

  check('Request ke-1 diizinkan', hit(limiter, makeRequest(ip)).code === 200);
  check('Request ke-2 diizinkan', hit(limiter, makeRequest(ip)).code === 200);

  const third = hit(limiter, makeRequest(ip));
  check('Request ke-3 ditolak 429', third.code === 429, `code=${third.code}`);
  check('Respons 429 memuat pesan error', typeof (third.body as { error?: string })?.error === 'string');
}

// =============================================================
// 2. X-Forwarded-For MENTAH TIDAK MEMBUAT BUCKET BARU
// =============================================================
section('2. X-Forwarded-For tidak dapat dipakai untuk bypass');

{
  const limiter = createRateLimit(1);
  const trustedIp = '198.51.100.7';

  check('Request ke-1 diizinkan', hit(limiter, makeRequest(trustedIp, '10.0.0.1')).code === 200);

  const spoofedA = hit(limiter, makeRequest(trustedIp, '10.0.0.2'));
  const spoofedB = hit(limiter, makeRequest(trustedIp, '192.0.2.99'));
  check('XFF berbeda pada IP sama tetap 429 (A)', spoofedA.code === 429, `code=${spoofedA.code}`);
  check('XFF berbeda pada IP sama tetap 429 (B)', spoofedB.code === 429, `code=${spoofedB.code}`);
}

// =============================================================
// 3. IP BERBEDA TIDAK SALING MEMAKAN KUOTA
// =============================================================
section('3. Bucket terisolasi antar IP');

{
  const limiter = createRateLimit(1);

  check('IP A request ke-1 diizinkan', hit(limiter, makeRequest('203.0.113.20')).code === 200);
  check('IP A request ke-2 ditolak', hit(limiter, makeRequest('203.0.113.20')).code === 429);
  check('IP B tetap diizinkan', hit(limiter, makeRequest('203.0.113.21')).code === 200);
}

// =============================================================
// 4. DUA LIMITER PUNYA BUCKET SENDIRI (GLOBAL vs ENDPOINT)
// =============================================================
section('4. Bucket per limiter terpisah');

{
  const globalLimiter = createRateLimit(1);
  const endpointLimiter = createRateLimit(1);
  const ip = '203.0.113.30';

  check('Global limiter request ke-1 diizinkan', hit(globalLimiter, makeRequest(ip)).code === 200);
  check('Endpoint limiter tidak terpengaruh', hit(endpointLimiter, makeRequest(ip)).code === 200);
  check('Global limiter request ke-2 ditolak', hit(globalLimiter, makeRequest(ip)).code === 429);
  check('Endpoint limiter request ke-2 ditolak', hit(endpointLimiter, makeRequest(ip)).code === 429);
}

// =============================================================
// 5. FALLBACK IDENTITAS
// =============================================================
section('5. Fallback identitas aman');

{
  const limiter = createRateLimit(1);
  const noIpRequest = {
    headers: {},
    socket: { remoteAddress: '203.0.113.40' }
  } as unknown as Request;

  check('Tanpa req.ip → memakai remoteAddress socket', hit(limiter, noIpRequest).code === 200);
  check('Bucket yang sama tetap dibatasi', hit(limiter, noIpRequest).code === 429);
}

// =============================================================
// HASIL
// =============================================================
console.log('\n===========================================');
console.log(`RATE LIMIT: ${passed} PASS, ${failed} FAIL`);
console.log('===========================================');
if (failed > 0) {
  console.log('Failures:');
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exitCode = 1;
}
