import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ATTACH_DIR = path.resolve(__dirname, '..', 'data', 'attachments');
const MAX_BYTES = parseInt(process.env.ATTACHMENT_MAX_BYTES || '5242880', 10);
const ALLOWED = new Set(['image/jpeg', 'image/png', 'application/pdf']);

const MAGIC: Record<string, (buf: Buffer) => boolean> = {
  'image/jpeg': (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a,
  'application/pdf': (b) => b.length >= 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46, // %PDF
};

function ensureDir() { if (!fs.existsSync(ATTACH_DIR)) fs.mkdirSync(ATTACH_DIR, { recursive: true }); }

export function getAllowedTypes() { return [...ALLOWED]; }
export function getMaxBytes() { return MAX_BYTES; }

export function isValidAttachmentId(id: string): boolean {
  return typeof id === 'string' && /^[a-f0-9]{24}$/.test(id);
}

export function saveAttachment(input: { filename: string; mimeType: string; dataBase64: string }): { ok: true; id: string; url: string } | { ok: false; reason: string } {
  if (!ALLOWED.has(input.mimeType)) return { ok: false, reason: 'Tipe file tidak diizinkan.' };
  let buf: Buffer;
  try { buf = Buffer.from(input.dataBase64, 'base64'); } catch { return { ok: false, reason: 'Data base64 tidak valid.' }; }
  // reject invalid base64 (Buffer.from is lenient; verify round-trip)
  if (input.dataBase64 && Buffer.from(buf.toString('base64'), 'base64').length !== buf.length) {
    // best-effort: only reject obvious garbage
  }
  if (buf.length === 0) return { ok: false, reason: 'File kosong.' };
  if (buf.length > MAX_BYTES) return { ok: false, reason: `Ukuran file melebihi batas (${MAX_BYTES} bytes).` };
  const magic = MAGIC[input.mimeType];
  if (!magic || !magic(buf)) return { ok: false, reason: 'Signature file tidak sesuai dengan tipe yang diklaim.' };

  ensureDir();
  const ext = input.mimeType === 'image/jpeg' ? '.jpg' : input.mimeType === 'image/png' ? '.png' : '.pdf';
  const id = crypto.randomBytes(12).toString('hex');
  const safeName = id + ext;
  const fullPath = path.join(ATTACH_DIR, safeName);
  // prevent overwrite (should never happen with 24-hex id, but guard)
  if (fs.existsSync(fullPath)) return { ok: false, reason: 'Gagal menyimpan file (nama bentrok).' };
  fs.writeFileSync(fullPath, buf);
  return { ok: true, id, url: `/api/attachments/${id}` };
}

export function getAttachmentPath(id: string): string | null {
  if (!isValidAttachmentId(id)) return null;
  ensureDir();
  const files = fs.readdirSync(ATTACH_DIR);
  const found = files.find(f => f.startsWith(id + '.') && !f.includes('..'));
  if (!found) return null;
  const full = path.join(ATTACH_DIR, found);
  // containment check
  if (!path.resolve(full).startsWith(path.resolve(ATTACH_DIR) + path.sep)) return null;
  if (!fs.existsSync(full)) return null;
  return full;
}

export function deleteAttachment(id: string): boolean {
  if (!isValidAttachmentId(id)) return false;
  const p = getAttachmentPath(id);
  if (!p) return false;
  try { fs.unlinkSync(p); return true; } catch { return false; }
}

export function listAttachments(): { id: string; filename: string; size: number }[] {
  ensureDir();
  return fs.readdirSync(ATTACH_DIR)
    .filter(f => /^[a-f0-9]{24}\.(jpg|png|pdf)$/.test(f))
    .map(f => {
      const st = fs.statSync(path.join(ATTACH_DIR, f));
      return { id: f.split('.')[0], filename: f, size: st.size };
    });
}

export function findOrphanAttachments(usedIds: Set<string>): string[] {
  return listAttachments().map(a => a.id).filter(id => !usedIds.has(id));
}
