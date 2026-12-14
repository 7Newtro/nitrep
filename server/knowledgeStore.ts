/**
 * Dynamic Few-Shot Knowledge Store (tanpa DB — flat JSON).
 *
 * Menyimpan pasangan Input Teks Laporan -> JSON Dashboard Valid yang sudah
 * terbukti sukses dirender, lalu menyediakan retrieval contoh paling mirip
 * untuk disisipkan ke System Prompt AI gratis (Dynamic Few-Shot Prompting).
 *
 * File: data/knowledge_examples.json (relatif terhadap root project).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_FILE = path.resolve(__dirname, '..', 'data', 'knowledge_examples.json');
const MAX_ENTRIES = 200;

interface KnowledgeExample {
  id: string;
  name?: string;
  inputText: string;
  dashboard?: unknown;
  validatedAt?: string;
  renderVerified?: boolean;
}

interface KnowledgeStore {
  version: string;
  description?: string;
  schema?: unknown;
  examples: KnowledgeExample[];
}

function normalize(s: string): string {
  return (s || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function tokenize(s: string): Set<string> {
  return new Set(
    normalize(s)
      .split(/[^a-z0-9\u00c0-\u024f]+/i)
      .filter(t => t.length >= 2)
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

function loadStore(): KnowledgeStore {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      return { version: '1.0', examples: [] };
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.examples)) {
      return { version: '1.0', examples: [] };
    }
    return parsed as KnowledgeStore;
  } catch {
    return { version: '1.0', examples: [] };
  }
}

function saveStore(store: KnowledgeStore): void {
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
  } catch (err) {
    console.warn('Knowledge store save gagal:', err instanceof Error ? err.message : String(err));
  }
}

/** Ambil N contoh paling mirip dengan teks input (Dynamic Few-Shot). */
export function retrieveSimilarExamples(text: string, k = 3): KnowledgeExample[] {
  const store = loadStore();
  const examples = store.examples || [];
  if (examples.length === 0) return [];
  const qTokens = tokenize(text);
  const scored = examples
    .map(ex => ({ ex, score: jaccard(qTokens, tokenize(ex.inputText)) }))
    .sort((a, b) => b.score - a.score);
  // Hanya ambil yang punya kemiripan minimal; fallback ke top-k bila semua 0
  const filtered = scored.filter(s => s.score > 0);
  const pool = filtered.length >= 1 ? filtered : scored;
  return pool.slice(0, k).map(s => s.ex);
}

/** Simpan pasangan baru bila belum ada (dedup by inputText). */
export function appendKnowledgeExample(inputText: string, dashboard: unknown): { saved: boolean; id?: string } {
  const text = (inputText || '').trim();
  if (text.length < 3) return { saved: false };
  const store = loadStore();
  const examples = store.examples || [];
  const norm = normalize(text);
  const exists = examples.some(ex => normalize(ex.inputText) === norm);
  if (exists) return { saved: false };
  const id = `KE-${Date.now().toString(36).toUpperCase()}`;
  const entry: KnowledgeExample = {
    id,
    name: `Auto-learned ${id}`,
    inputText: text,
    dashboard,
    validatedAt: new Date().toISOString(),
    renderVerified: true
  };
  examples.push(entry);
  // Cap ukuran: buang entri tertua bila melebihi MAX_ENTRIES
  while (examples.length > MAX_ENTRIES) examples.shift();
  store.examples = examples;
  saveStore(store);
  return { saved: true, id };
}

export function listKnowledgeExamples(): KnowledgeExample[] {
  return loadStore().examples || [];
}
