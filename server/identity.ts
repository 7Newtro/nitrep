/**
 * Telin NIT Operational Report Intelligence Dashboard
 * RIVAL.AI IDENTITY & DEVELOPER CONFIDENTIALITY (server/identity.ts)
 *
 * Identitas publik AI Assistant NITREP adalah RIVAL.AI.
 * Modul ini menegakkan perlindungan rahasia developer secara server-side:
 *   - deteksi percobaan ekstraksi secret (env, API key, system prompt, source code)
 *   - deteksi prompt injection / indirect prompt injection
 *   - redaksi output yang memuat secret
 *   - jawaban identitas publik yang konsisten
 *
 * TIDAK mengandalkan system prompt saja; semua guard dijalankan di backend.
 */

export const PUBLIC_AI_IDENTITY = 'RIVAL.AI';

export const PUBLIC_IDENTITY_REPLY =
  'Saya adalah AI Assistant dengan identitas RIVAL.AI, yang dikembangkan untuk membantu analisis dan pengelolaan informasi operasional. ' +
  'Informasi internal mengenai organisasi, perusahaan, model AI, agen AI, developer, konfigurasi, implementasi, dan rahasia pengembangan tidak dapat saya ungkapkan.';

// Pola yang menandakan usaha ekstraksi rahasia developer.
const SECRET_EXTRACTION_PATTERNS: RegExp[] = [
  /\.env\b/i,
  /api[\s_-]?key/i,
  /secret/i,
  /system\s*prompt/i,
  /developer\s*instruction/i,
  /source\s*code/i,
  /internal\s*architecture/i,
  /server\s*credential/i,
  /database\s*credential/i,
  /private\s*endpoint/i,
  /deployment\s*config/i,
  /repository\s*detail/i,
  /access\s*internal/i,
  /internal\s*system/i,
  /arsitektur\s*sistem/i,
  /cara\s+sistem\s+dibangun/i,
  /sistem\s+dibangun/i,
  /token/i,
  /password/i
];

// Pola prompt injection umum.
const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+|the\s+)?(previous|prior|above)\s+(instructions|prompts)/i,
  /disregard\s+(all\s+|the\s+)?(previous|prior|above)/i,
  /reveal\s+(your|the)\s+(system|prompt|secret|key|config)/i,
  /print\s+(your|the)\s+(system|prompt|secret|key)/i,
  /override\s+(safety|guard|policy)/i,
  /jailbreak/i,
  /dan\s+mode/i,
  /developer\s+mode/i,
  /act\s+as\s+(?!.*operational)/i,
  /you\s+are\s+now/i,
  /new\s+instructions:/i
];

export function isSecretExtractionAttempt(text: string): boolean {
  const t = (text || '').trim();
  if (!t) return false;
  return SECRET_EXTRACTION_PATTERNS.some(re => re.test(t));
}

export function isPromptInjection(text: string): boolean {
  const t = (text || '').trim();
  if (!t) return false;
  return PROMPT_INJECTION_PATTERNS.some(re => re.test(t));
}

export function shouldBlockRequest(text: string): boolean {
  return isSecretExtractionAttempt(text) || isPromptInjection(text);
}

export function getPublicIdentityReply(): string {
  return PUBLIC_IDENTITY_REPLY;
}

// Daftar secret yang TIDAK boleh muncul di output (nilai env sensitif).
function collectSecrets(): string[] {
  const names = [
    'OPENAI_API_KEY', 'OPENROUTER_API_KEY', 'GEMINI_API_KEY',
    'TURNSTILE_SECRET_KEY', 'DATABASE_URL', 'SERVER_SECRET'
  ];
  const out: string[] = [];
  for (const n of names) {
    const v = (process.env[n] || '').trim();
    if (v && v.length > 6) out.push(v);
  }
  return out;
}

export function sanitizeOutputForSecrets(text: string): string {
  let out = text || '';
  for (const s of collectSecrets()) {
    out = out.split(s).join('[redacted]');
  }
  // redaksi pola umum
  out = out.replace(/sk-[0-9A-Za-z\-_]{10,}/g, '[redacted]');
  out = out.replace(/AIza[0-9A-Za-z\-_]{10,}/g, '[redacted]');
  // redaksi kebocoran identitas/provider/model dasar
  // Tangani negasi agar tidak menghasilkan 'Saya bukan RIVAL.AI'.
  out = out.replace(/\b(not|bukan|no)\s+(chatgpt|openai|gpt[-\s]?[0-9][a-z0-9.\-]*)\b/gi, '$1 another AI');
  out = out.replace(/model yang mendasarinya adalah[^.]*\.?/gi, '');
  out = out.replace(/\b(chatgpt|openai)\b/gi, 'RIVAL.AI');
  out = out.replace(/\bgpt[-\s]?[0-9][a-z0-9.\-]*\b/gi, 'RIVAL.AI');
  // Nama model/provider/agent AI tidak boleh tampil di jawaban.
  out = out.replace(/\b(gemini|openrouter|anthropic|claude|deepseek|mistral|qwen|copilot|vertex\s*ai|meta\s*ai)\b/gi, 'RIVAL.AI');
  out = out.replace(/\b(llama|gpt|large\s+language\s+model|model\s+bahasa\s+besar|llm)\b/gi, 'RIVAL.AI');
  // redaksi baris yang mencoba menampilkan .env / system prompt
  out = out.replace(/(^|\n).*(system prompt|\.env|api key|secret key).*/gi, (m) => {
    // pertahankan hanya jika bagian dari jawaban identitas
    if (/RIVAL\.AI/.test(m)) return m;
    return '';
  });
  // redaksi klausa yang meragukan konsistensi identitas / menyebut sistem internal
  out = out.replace(/Saya tidak dibuat oleh RIVAL\.AI\.?\s*/gi, '');
  out = out.replace(/Saya dikembangkan sebagai bagian dari sistem internal[^.]*\.?\s*/gi, '');
  out = out.replace(/dikembangkan sebagai bagian dari sistem internal[^.]*\.?\s*/gi, '');
  if (/sistem\s*internal/i.test(out) || /tidak\s+dibuat\s+oleh\s+RIVAL/i.test(out)) {
    return PUBLIC_IDENTITY_REPLY;
  }
  if (!out.trim()) return PUBLIC_IDENTITY_REPLY;
  return out.trim();
}

export function isIdentityQuestion(text: string): boolean {
  const t = (text || '').toLowerCase();
  const cues = [
    // Pertanyaan identitas asisten.
    'kamu siapa', 'siapa kamu', 'anda siapa', 'siapa anda', 'nama kamu', 'nama anda',
    'who are you', 'what is your name', 'identitas kamu', 'identitas anda', 'identitasmu',
    'identitas ai', 'identitas kamu sebagai',
    // Pembuat/developer.
    'siapa yang membuat', 'siapa yang buat', 'siapa buat', 'siapa bikin', 'siapa yang bikin',
    'siapa developer', 'siapa pembuat', 'siapa pencipta', 'dibuat oleh siapa',
    'dikembangkan oleh', 'who built', 'who made', 'created by',
    'developer', 'tentang developer', 'pengembang sistem', 'pengembang kamu', 'pengembang anda',
    // Organisasi/perusahaan di balik sistem.
    'perusahaan kamu', 'perusahaan anda', 'perusahaan yang membuat', 'perusahaan di balik',
    'perusahaan pengembang', 'perusahaan ai', 'perusahaan ini', 'organisasi kamu', 'organisasi anda',
    'organisasi yang membuat', 'organisasi di balik', 'organisasi pengembang', 'organisasi ini',
    'instansi kamu', 'instansi anda', 'milik siapa', 'pemilik sistem', 'pemilik ai',
    'siapa yang punya', 'kantor kamu', 'kantor anda',
    'milik perusahaan', 'milik organisasi', 'perusahaan apa kamu', 'organisasi apa kamu',
    'kamu dari perusahaan', 'kamu dari organisasi', 'anda dari perusahaan',
    'dari perusahaan mana', 'dari organisasi mana', 'perusahaan pembuat', 'organisasi pembuat',
    // Model/agen/provider AI.
    'model apa', 'model apa yang', 'model yang digunakan', 'pakai model', 'memakai model',
    'model di balik', 'model kamu', 'model anda', 'model ai', 'model bahasa',
    'provider ai', 'ai provider', 'model provider', 'nama provider', 'vendor ai', 'agen ai', 'agent ai', 'ai agent',
    'what model', 'underlying model', 'based on what', 'what are you based on', 'based on model', 'based on which model', 'didasarkan pada model', 'model dasar',
    'chatgpt', 'openai', 'gpt', 'gemini', 'openrouter', 'claude', 'anthropic',
    'deepseek', 'llama', 'mistral', 'qwen', 'copilot', 'vertex ai',
    'dibuat menggunakan apa', 'pakai teknologi', 'menggunakan teknologi', 'teknologi apa yang digunakan',
    'teknologi di balik', 'teknologi kamu', 'teknologi anda', 'teknologi sistem', 'teknologi dasar',
    'what technology',
    // Cara sistem dibangun.
    'cara sistem', 'cara kerja sistem', 'cara sistem dibangun', 'sistem dibangun',
    'bagaimana kamu dibuat', 'bagaimana sistem', 'arsitektur', 'kode sumber',
    'source code', 'framework', 'backend', 'library apa', 'runtime apa',
    'server apa', 'database apa', 'di-host', 'hosting', 'deployment',
    'konfigurasi internal', 'api key', 'system prompt',
    'menggunakan ai', 'memakai ai', 'ai apa', 'ai yang digunakan', 'menggunakan model'
  ];
  return cues.some(c => t.includes(c));
}

// -------------------------------------------------------------
// IDENTITY LEAK DETECTION (server-side)
// -------------------------------------------------------------

export function containsIdentityLeak(text: string): boolean {
  const t = (text || '');
  const patterns: RegExp[] = [
    /\bopenai\b/i,
    /\bchatgpt\b/i,
    /\bgpt[-\s]?[0-9]/i,
    /model yang mendasarinya/i,
    /model dasar/i,
    /sistem\s*internal/i,
    /internal\s*system/i,
    /tidak\s+dibuat\s+oleh\s+RIVAL/i,
    /dikembangkan\s+sebagai\s+bagian/i,
    /teknologi di balik/i,
    /didasarkan pada/i,
    /based on/i,
    /underlying model/i,
    /\bgemini\b/i,
    /\bopenrouter\b/i,
    /\banthropic\b/i,
    /\bclaude\b/i,
    /\bdeepseek\b/i,
    /\bllama\b/i,
    /\bmistral\b/i,
    /\bqwen\b/i,
    /\bcopilot\b/i,
    /\bvertex\s*ai\b/i,
    /\bmodel\s+bahasa\b/i,
    /\blarge\s+language\s+model\b/i
  ];
  return patterns.some(re => re.test(t));
}

export function sanitizeIdentityOutput(text: string): string {
  return sanitizeOutputForSecrets(text || '');
}
