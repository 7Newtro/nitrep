/**
 * Telin NIT Operational Report Intelligence Dashboard
 * SERVER SECURITY HELPERS (server/security.ts)
 *
 * 1) Rate limiting per-IP (fixed window, in-process) berdasarkan `req.ip`
 *    yang diisi Express setelah `trust proxy` dikonfigurasi di server.ts.
 *    Server ini long-running Node (bukan serverless multi-instance), jadi
 *    penghitung in-process valid untuk instance tunggal. Untuk deployment
 *    multi-replica, lindungi juga di edge (Cloudflare/WAF) — dicatat di
 *    DEPLOYMENT_GUIDE.md. Ini BUKAN satu-satunya pertahanan: Turnstile
 *    (opsional) + scope guard + batas body/input bekerja bersama.
 *
 * 2) Access control bertingkat (tanpa autentikasi user):
 *    - Default: rate limit + scope guard + batas ukuran.
 *    - Jika TURNSTILE_SECRET_KEY di-set: token Turnstile WAJIB dan diverifikasi
 *      server-side via siteverify sebelum endpoint AI dieksekusi.
 *
 * Tanpa dependency baru. Tidak ada secret yang dicetak.
 */

import type { Request, Response, NextFunction } from 'express';

// -------------------------------------------------------------
// RATE LIMIT (per-IP, fixed window)
// -------------------------------------------------------------

function numEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

const WINDOW_MS = 60_000;
const globalMaxIo = numEnv('RATE_LIMIT_PER_MIN', 60);      // semua endpoint AI
const extractPerMin = numEnv('AI_RATE_LIMIT_PER_MIN', 20); // tiap endpoint AI

interface Bucket { count: number; windowStart: number }

/**
 * Identitas klien untuk bucket rate limit.
 *
 * PENTING: jangan membaca `x-forwarded-for` mentah di sini. Header itu bisa
 * dipalsukan klien sehingga setiap request mendapat bucket baru (limit tidak
 * berfungsi). Express mengisi `req.ip` dari X-Forwarded-For HANYA setelah
 * `app.set('trust proxy', 1)` di server.ts — entri yang dipakai adalah nilai
 * yang ditambahkan proxy tepercaya, bukan nilai kiriman klien.
 */
function clientId(req: Request): string {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

/** Factory limiter (diekspor agar dapat diuji tanpa server HTTP). */
export function createRateLimit(maxPerMinute: number) {
  // NOTE: masing-masing limiter punya bucket SENDIRI — limiter global dan
  // per-endpoint tidak boleh berbagi counter (request akan terhitung 2x).
  const buckets = new Map<string, Bucket>();
  let sweeps = Date.now();
  function sweep(now: number): void {
    if (now - sweeps < WINDOW_MS) return;
    sweeps = now;
    for (const [k, b] of buckets) {
      if (now - b.windowStart > WINDOW_MS * 2) buckets.delete(k);
    }
  }
  return function rateLimit(req: Request, res: Response, next: NextFunction): void {
    const now = Date.now();
    sweep(now);
    const key = clientId(req);
    const b = buckets.get(key);
    if (!b || now - b.windowStart >= WINDOW_MS) {
      buckets.set(key, { count: 1, windowStart: now });
      next();
      return;
    }
    b.count += 1;
    if (b.count > maxPerMinute) {
      res.status(429).json({ error: 'Terlalu banyak permintaan. Coba lagi sebentar lagi.' });
      return;
    }
    next();
  };
}

export const aiGlobalRateLimit = createRateLimit(globalMaxIo);
export const aiEndpointRateLimit = createRateLimit(extractPerMin);

// -------------------------------------------------------------
// CLOUDFLARE TURNSTILE (opsional — server-side verification)
// -------------------------------------------------------------

export function isTurnstileRequired(): boolean {
  return !!(process.env.TURNSTILE_SECRET_KEY || '').trim();
}

interface TurnstileVerifyResult { ok: boolean; errors?: string[]; }

/**
 * Verifikasi token Turnstile (header: x-turnstile-token) ke siteverify.
 * Bila Turnstile tidak dikonfigurasi → lulus (rate limit yang aktif).
 * Bila dikonfigurasi → token hilang/tidak valid = 403.
 */
export async function verifyTurnstileIfRequired(req: Request, res: Response): Promise<boolean> {
  const secret = (process.env.TURNSTILE_SECRET_KEY || '').trim();
  if (!secret) return true;
  const token = String(req.headers['x-turnstile-token'] || '');
  if (!token) {
    res.status(403).json({ error: 'Verifikasi akses diperlukan (Turnstile token hilang).' });
    return false;
  }
  try {
    const resp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(8_000)
    });
    const data = (await resp.json()) as TurnstileVerifyResult;
    if (!data?.ok) {
      // Jangan tampilkan detail error Cloudflare balik ke client.
      res.status(403).json({ error: 'Verifikasi akses gagal.' });
      return false;
    }
    return true;
  } catch {
    // Fail-closed: kalau verifikasi tidak bisa dijalankan, jangan buka akses.
    res.status(503).json({ error: 'Verifikasi akses tidak tersedia saat ini.' });
    return false;
  }
}
