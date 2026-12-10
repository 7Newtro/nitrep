/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Full-Stack Server Entry Point
 *
 * Menangani API routes server-side untuk proxy Gemini (API key TIDAK PERNAH
 * keluar dari proses server ini), health checks, dan mounting Vite middleware
 * pada mode development.
 *
 * Arsitektur semantic (wajib dipertahankan):
 *   Local Semantic Engine (deterministik, selalu hidup)
 *   -> Gemini Fallback (hanya bila dibutuhkan & dikonfigurasi)
 *   -> Strict Validation (server + parser frontend)
 *   -> Dashboard (render/state tetap milik aplikasi, BUKAN model AI)
 *
 * Modul:
 *   server/gemini.ts              — config env, scope guard, panggilan SDK, validator ketat
 *   server/security.ts            — rate limit per-IP + Cloudflare Turnstile opsional
 *   server/deterministicAnswer.ts — fallback chat ter-grounding (tanpa nilai karangan)
 */

import express, { Request, Response, NextFunction } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  initGeminiServer, isGeminiReady, isOperationalInput, NON_OPERATIONAL_REPLY,
  semanticInterpret, extractFacts, chatAnswer
} from './server/gemini';
import {
  aiGlobalRateLimit, aiEndpointRateLimit, verifyTurnstileIfRequired
} from './server/security';
import { generateGroundedAnswer } from './server/deterministicAnswer';
import { APP_VERSION } from './src/version';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

// Production berjalan di belakang SATU proxy (Render/Cloudflare). Tanpa ini,
// req.ip berisi alamat proxy sehingga semua klien berbagi satu bucket rate
// limit. Dengan trust proxy=1, Express memakai entri X-Forwarded-For terakhir
// yang ditambahkan proxy — bukan nilai yang bisa dipalsukan klien.
app.set('trust proxy', 1);

app.use(express.json({ limit: '1mb' })); // laporan teks cukup 1MB — batasi request

// Inisialisasi Gemini (keamanan: hanya server-side; tanpa key → graceful lokal)
initGeminiServer();

// -------------------------------------------------------------
// API Endpoints
// -------------------------------------------------------------

app.get('/api/health', (req: Request, res: Response) => {
  res.json({
    status: 'OK',
    service: 'Telin NIT Operational Report Intelligence Server',
    version: APP_VERSION,
    geminiConfigured: isGeminiReady(), // ready = key ada DAN di-enable (switch privasi)
    timestamp: new Date().toISOString()
  });
});

// -------------------------------------------------------------
// PERTAHANAN AKSES ENDPOINT AI (semua endpoint AI):
//   rate limit global → rate limit endpoint → Turnstile (opsional)
// -------------------------------------------------------------

async function gate(req: Request, res: Response): Promise<boolean> {
  return await verifyTurnstileIfRequired(req, res);
}

/**
 * Chat & Reasoning Assistant untuk Analisis Laporan (HANYA pertanyaan domain).
 * MASTER #13: pertanyaan non-operasional DITOLAK SEBELUM menyentuh Gemini.
 */
app.post('/api/gemini/chat', aiGlobalRateLimit, aiEndpointRateLimit, async (req: Request, res: Response) => {
  if (!(await gate(req, res))) return;

  const { question, reportSummary } = req.body || {};

  if (!question || typeof question !== 'string') {
    return res.status(400).json({ error: 'Pertanyaan (question) wajib disertakan.' });
  }

  // Scope guard: tolak pertanyaan di luar konteks laporan operasional.
  if (!isOperationalInput(question)) {
    return res.status(422).json({
      reply: NON_OPERATIONAL_REPLY,
      isAiGenerated: false,
      outOfScope: true
    });
  }

  // Tanpa Gemini aktif: jawaban deterministik TER-GROUNDING pada reportSummary.
  if (!isGeminiReady()) {
    const fallbackAnswer = generateGroundedAnswer(question, reportSummary);
    return res.json({
      reply: fallbackAnswer,
      isAiGenerated: false
    });
  }

  const result = await chatAnswer(question, reportSummary);
  if (result.ok) {
    return res.json({ reply: result.reply, isAiGenerated: true });
  }
  const fallbackAnswer = generateGroundedAnswer(question, reportSummary);
  return res.json({
    reply: fallbackAnswer,
    isAiGenerated: false
  });
});

/**
 * AI EXTRACTION ENDPOINT (Requirement #4, #15, #16)
 *
 * AI tidak menulis laporan dan tidak mengubah dashboard — hanya menghasilkan
 * JSON terstruktur dari segmen AMBIGU yang kegagalan parser deterministik.
 * Client mem-validasi ulang (aiFactToCanonicalSentence → parser deterministik).
 */
app.post('/api/gemini/extract', aiGlobalRateLimit, aiEndpointRateLimit, async (req: Request, res: Response) => {
  if (!(await gate(req, res))) return;

  const { text, context } = req.body || {};

  if (!text || typeof text !== 'string') {
    return res.status(400).json({ error: 'Parameter text wajib disertakan.' });
  }

  // MASTER #13: teks non-operasional tidak diproses AI (input laporan saja).
  if (!isOperationalInput(text)) {
    return res.json({
      isAiGenerated: false,
      facts: [],
      note: NON_OPERATIONAL_REPLY,
      outOfScope: true
    });
  }

  if (!isGeminiReady()) {
    return res.json({
      isAiGenerated: false,
      facts: [],
      note: 'AI tidak aktif (GEMINI_API_KEY tidak ada atau GEMINI_ENABLED=false). Parser deterministik tetap sumber kebenaran.'
    });
  }

  const result = await extractFacts(text, context);
  if (!result.ok) {
    return res.json({ isAiGenerated: false, facts: [], note: result.reason });
  }
  return res.json({ isAiGenerated: true, facts: result.facts });
});

/**
 * SEMANTIC PROVIDER (GeminiSemanticProvider backend — Req #23 / AI-001)
 *
 * RAW REPORT → semantic interpretation → STRUCTURED OBSERVATIONS (JSON).
 * - API key server-side; tidak pernah dikirim ke frontend.
 * - Output structured JSON; server mem-validasi ketat (entity allow-list,
 *   evidence sourceSpan, enum type) sebelum dikirim ke client.
 * - Frontend memanggil endpoint ini HANYA via GeminiSemanticProvider
 *   (src/services/semantic/semanticProvider.ts) sebagai fallback resolusi ambigu.
 * - Tanpa Gemini → 503 graceful; LocalSemanticProvider tetap menjadi jalur utama.
 */
app.post('/api/semantic/interpret', aiGlobalRateLimit, aiEndpointRateLimit, async (req: Request, res: Response) => {
  if (!(await gate(req, res))) return;

  const { text } = req.body || {};

  if (!text || typeof text !== 'string') {
    return res.status(400).json({ error: 'Parameter text wajib disertakan.' });
  }

  if (!isOperationalInput(text)) {
    return res.status(422).json({
      observations: [],
      unresolved: [{ segment: text.slice(0, 200), reason: NON_OPERATIONAL_REPLY }]
    });
  }

  if (!isGeminiReady()) {
    // 503 = provider tak tersedia; frontend fallback ke LocalSemanticProvider.
    return res.status(503).json({ error: 'Semantic AI backend tidak terkonfigurasi/aktif.' });
  }

  const result = await semanticInterpret(text);
  if (!result.ok) {
    return res.status(502).json({ error: result.reason });
  }
  return res.json({ observations: result.observations, unresolved: result.unresolved });
});

// -------------------------------------------------------------
// ERROR HANDLER: jangan bocorkan stack/paths internal ke client.
// -------------------------------------------------------------
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  void err;
  if (res.headersSent) return next();
  if ((err as { status?: number })?.status === 413 || (err as { statusCode?: number })?.statusCode === 413) {
    res.status(413).json({ error: 'Input terlalu besar. Batas request body adalah 1MB.' });
    return;
  }
  res.status(500).json({ error: 'Terjadi kesalahan internal.' });
});

// -------------------------------------------------------------
// Vite Middleware / Static Files Serving
// -------------------------------------------------------------

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    // Mode produksi: sajikan berkas dari dist/
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    // Mode development: pasang Vite middleware
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Telin NIT Dashboard Server] Berjalan pada port ${PORT} (http://0.0.0.0:${PORT})`);
  });
}

startServer().catch(err => {
  console.error('Fatal Server Error:', err);
  process.exit(1);
});
