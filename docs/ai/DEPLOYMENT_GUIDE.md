# DEPLOYMENT_GUIDE.md — Install sampai Production

> Dari nol. **Jangan pernah tulis secret nyata** — placeholder `GEMINI_API_KEY=<SERVER_SECRET>`.
> Terakhir diperbarui: 2026-10-13 (Tahap 4 — salinan deploy tersanitasi; keputusan jalur: **Render Free**)

---

## 0a. SALINAN DEPLOYMENT (PHASE-4) — baca dulu

- **Lokasi salinan:** `<DRIVE>:\My Project\Dashboard NIT Reporting\V27-DEPLOY`
  (di luar project asli; project asli V27 TIDAK diubah, git-nya utuh).
- **Riwayat Git BARU:** root-commit `c967d50` — riwayat lama (yang memuat corpus
  & screenshot) TIDAK ikut; tanpa remote sampai user menyetujui push.
- **Yang DIKECUALIKAN:** 31 file laporan asli, 15 screenshot QA (`tests/*.png`),
  `docs/REPORT_ANALYSIS.md`, `server.log`, `.freebuff/`, `dist/`, `.env*` pribadi.
- **Yang DIPERTAHANKAN:** source, `package.json`+lockfile, `server/`, docs teknis,
  7 fixture corpus SINTETIS (nama file sama, format identik, isi milik sendiri).
- **`node_modules` = junction lokal** (tidak ikut git): di mesin lain jalankan
  `npm ci` dulu, baru `npx tsc --noEmit` / test / `npm run build`.
- Pemetaan fixture & bukti test: `TEST_LOG.md` blok "SANITIZED DEPLOY FIXTURE".
- Langkah Render (§0/§5/§9) berlaku untuk salinan ini.

---

## 0. KEPUTUSAN DEPLOYMENT (Tahap 2, 2026-10-13) — JALUR TERPILIH: RENDER FREE

**Fakta stack (audit Tahap 1):** Vite 8 + React 19 SPA + **server Express Node penuh**
(serve `dist/` statis via `sendFile`/fs + 4 API routes). **Tidak ada SSR, tidak ada database,
tidak ada penulisan filesystem** dengan penggunaan export client-side. Server oanda `PORT`
dari env (Render-injected kompatibel). Node ≥ 20 diwajibkan (tsx + Vite 8).

**Perbandingan berbasis docs resmi (2026-10-13):**
| Opsi | Kompatibilitas dengan kode aktual (TANPA diubah) | Biaya/batas plan | Putusan |
|---|---|---|---|
| **Render Free Web Service** | Bunyikan sepenuhnya: full Node; build `npm ci && npm run build`; start `NODE_ENV=production npm start`; health check `/api/health`; env secrets dashboard; tidak butuh kartu kredit | 750 instance-jam/bln per workspace (1 service 24/7 ≈ 720 jam — muat); spin-down 15 menit idle (cold start ~30–60s); bandwidth 5 GB/bln; $0 | **TERPILIH** — paling sederhana + aman + kompatibel |
| Cloud Run | Mentok sepenuhnya (full Node) | Free tier besar (2 juta request/bln) **TAPI wajib billing account (kartu kredit)** | Cadangan (opsi B) bila butuh no-sleep |
| Cloudflare Workers | **Tidak bisa mentok**: Express menjalankan listener HTTP port; Workers = request-handler (env Fetcher). nodejs_compat default (compat date 2026-08-04+) membantu API Node, TAPI server layer tetap harus diporting (Biosk/Hono). Static saja = API hilang | Free 100.000 req/hari | **TIDAK** — butuh migrasi framework-server, melanggar prinsip "jangan migrasi hanya karena ada adapter" |
| Static Pages (GitHub/GitLab) | API backend hilang | — | TIDAK |
| Vercel Hobby | Perlu porting Express → serverless functions (perubahan arsitektur); plan non-komersial | — | TIDAK |
| Fly.io / Railway | Mendukung Node, TAPI free tier berubah/menuntut verifikasi billing | — | Cadangan opsional |

**Peringatan penggunaan data:** free-plan.Render berjalan di server Sendiri (bukan LLM pihak ke-3).
Yang perlu keputusan privasi HANYA `GEMINI_ENABLED` (lihat §3) — server hosting tidak membaca
isi laporan; log Render mungkin menampung log aplikasi, TAPI backend sudah melarang log isi laporan.

### Konfigurasi yang DIBUTUHKAN (DIPILIH SEBELUM dipasang; menunggu konfirmasi user):
1. **Tidak ada file konfigurasi yang diubah/CREATE sebagai pra-syarat** — kode & `package.json`
   sudah kompatibel 100% (`start`/`build` script ada; `PORT` dibaca dari env).
2. Opsional (IaC): `render.yaml` **TIDAK direkomendasikan untuk fase ini** — konfigurasi dashboard
   sudah cukup (1 service; manfaat IaC tidak menutupi biaya kompleksitas). Draft tetap disimpan di
   git history bila dibutuhkan nanti. (Keputusan: 2026-10-13, Phase 3.)
3. Env di dashboard Render:
   - **`NODE_VERSION=22.23.1`** — WAJIB eksplisit. **Bukti:** `node -v` lokal = v22.23.1 = versi
     tempat seluruh baseline dijalankan (9 suite 456 PASS + hardening 40/40 + build OK).
     Docs resmi Render (2026-10-13): default service BARU (dibuat ≥2026-09-17) = **Node 24.21.0** —
     TIDAK teruji untuk project ini. precedence: `NODE_VERSION` env > `.node-version` > `.nvmrc`
     > `engines` package.json (range harus pakai upper bound).
   - **JANGAN** isi `GEMINI_API_KEY` / `GEMINI_ENABLED=true` pada deploy pertama.
4. Bukti aman untuk build/start (docs resmi Render `environment-variables` + `web-services`):
   - `NODE_ENV=production` di-Set Render **runtime only** → saat **build**, `npm ci`
     TIDAK melewatkan devDependencies → `tsx` (devDep) terpasang & `vite build` jalan.
   - Build Command: **`npm ci && npm run build`** — aman (lockfile-based; `vite` ada di dependencies).
   - Start Command: **`NODE_ENV=production npm start`** — deterministik (tidak bergantung default host).
     **JANGAN** pakai `npm ci --omit=dev` — `tsx` adalah runtime server (devDependency).
   - Health Check Path (Advanced): **`/api/health`** → terverifikasi lokal HTTP **200**.
   - Port: server baca `process.env.PORT` (Render default 10000) + bind `0.0.0.0` — persis syarat docs.
   - Repo private GitHub didukung docs Render ("deploy any public or private repo").
5. Catatan: `SKIP_INSTALL_DEPS=true` tidak perlu (biarkan default install). `NODE_MODULES_CACHE=true` default.

### Langkah manual di dashboard (summary; detail smoke test di §9):
1. Buat repo **private** di GitHub, push branch master (tanpa secret).
2. Render → New Web Service → connect repo → Language Node → set Build/Start di atas.
3. Set `NODE_VERSION=22`; **JANGAN** set `GEMINI_API_KEY` atau `GEMINI_ENABLED=true` pada deploy pertama.
4. Create → tunggu build hijau → jalankan smoke test §9 (health 200, non-report 422,
   interpret tanpa key 503, rate limit 429).
5. Opsional kemudian: custom domain, Turnstile (butuh juga widget client — LATAR belakangan, tidak perlu sekarang).

---

---

## 1. PREREQUISITES

- Node.js ≥ 20 (diuji: Node 22, Windows + shell bash/git-bash).
- npm (satu-satunya package manager sejak Batch 1; `package-lock.json` = acuan).
  File `.npmrc` berisi `legacy-peer-deps=true` — WAJIB ikut ter-commit, karena tanpa itu
  `npm ci` gagal ERESOLVE (peer `typescript-eslint@8` vs `typescript@7`; lihat DEP-005).
- Verifikasi cepat sebelum deploy: `npm ci --dry-run` dan `npm test` (12 suite, 555 assert).
- Internet hanya saat `npm install`.

## 2. INSTALL

```bash
npm install        # atau: npm ci
```

## 3. ENVIRONMENT & SECRETS

Salin `.env.example` → `.env` (`.env` sudah di `.gitignore`, `!.env.example`):

```
PUBLIC CONFIG (bukan secret):
  PORT=3000
  APP_URL=<PUBLIC_URL>
  GEMINI_MODEL=gemini-3.8-flash      # stable, terverifikasi di docs resmi Gemini API

PRIVATE SECRETS (jangan commit / jangan paste ke dokumen/chat):
  GEMINI_API_KEY=<SERVER_SECRET>     # opsional — tanpa ini app tetap jalan penuh (lokal)
  TURNSTILE_SECRET_KEY=<SERVER_SECRET>  # opsional — aktifkan Turnstile utk akses publik
```

Aturan secret:
- `.env` TIDAK pernah di-commit (sudah ter-ignore).
- Jangan tulis key ke markdown/log/screenshot/export/chat AI.
- Key hanya dibaca `server/gemini.ts` (server-side) — frontend tidak pernah menerima key.
- Scan bundel: `grep -rlE "GEMINI_API_KEY|AIza|generativelanguage" dist/ src/` harus kosong.

### Switch privasi data (WAJIB dipahami)

- `GEMINI_ENABLED` adalah sakelar pengiriman data ke Google:
  - **kosong** → hanya aktif di development; **production default AMAN (off) sampai kebijakan data disetujui**.
  - `true` → hidup (artinya izin penggunaan data sudah dikonfirmasi perusahaan).
  - `false` → mati total meski key ada.
- Free-tier Gemini dapat memakai data untuk training; **jangan aktifkan di production**
  (baik real data) sampai kebijakan data Google & izin perusahaan dikonfirmasi.
- Uji integrasi pertama pakai **data sintetis** (lihat §6).

### Access control endpoint AI (tanpa autentikasi user)

Lapisan aktif secara default: rate limit per-IP (`RATE_LIMIT_PER_MIN=60` global,
`AI_RATE_LIMIT_PER_MIN=20` per endpoint), scope guard (tolak non-laporan), body
limit 1MB, cap input laporan 20.000 karakter. Untuk endpoint bisa diakses publik:
opsi **Cloudflare Turnstile** — set `TURNSTILE_SECRET_KEY`; token WAJIB di header
`x-turnstile-token` dan diverifikasi server-side (fail-closed). Catatan
multi-replica: rate limiter in-process hanya berlaku per instance — lindungi di
edge/Load Balancer bila scale-out.

## 4. DEVELOPMENT

```bash
npm run dev        # tsx server.ts → http://localhost:3000 (Vite middleware)
# verifikasi: curl localhost:3000/api/health → geminiConfigured:false (tanpa key)
```

## 5. TEST (wajib sebelum deploy)

```bash
npx tsc --noEmit                                # typecheck (alias lint)
for t in validation fixture semantic semantic2 real golden golden-alpro v2 master;
  do npm run test:$t; done                      # regresi parser/dashboard
npm run test:gemini-hardening                   # hardening Gemini baru (40 assert)
node tests/view-check.cjs                       # UI view QA (server :3000 harus hidup)
```

Baseline sehat (2026-10-13): 9 suite 456 PASS / 0 FAIL, hardening 40 PASS,
tsc clean, view-check 10/10.

## 6. BUILD & PRODUKSI

```bash
npm run build      # vite build → dist/
npm start          # NODE_ENV=production: serve dist/ + API routes
```

Server memilih mode otomatis dari `NODE_ENV` (`server.ts`): production →
`express.static(dist)`, selain itu → Vite middleware (dev).

### Smoke test data sintetis (TANPA data perusahaan nyata)

```bash
# tanpa key → 503 graceful (lokal tetap full)
curl -s -X POST <BASE_URL>/api/semantic/interpret -H "Content-Type: application/json" \
  -d '{"text":"kebakaran CLS Kauditan"}'
# non-report ditolak SEBELUM Gemini
curl -s -X POST <BASE_URL>/api/semantic/interpret -H "Content-Type: application/json" \
  -d '{"text":"test"}'   # → 422
# rate limit
for i in $(seq 1 25); do curl -s -o /dev/null -w "%{http_code}\n" \
  -X POST <BASE_URL>/api/gemini/chat -H "Content-Type: application/json" \
  -d '{"question":"suhu MMR"}'; done   # → 20x 200 lalu 429
```

Dengan key + `GEMINI_ENABLED=true`: respons interpret menjadi HTTP 200 berisi
`{observations[], unresolved[]}` ter-validated.

## 7. DEPLOY GRATIS — AUDIT OPSI LAMA (referensi — keputusan aktif DI §0)

> Diperbarui oleh keputusan §0: **jalur utama = Render Free** (opsi "Render" kini jadi pilihan utama).
> Detail di bawah ini disimpan sebagai referensi pilihan alternatif — bukan rekomendasi aktif.

**Yang TIDAK cocok:** GitHub/GitLab **static Pages** — backend Express tidak bisa
jalan di static hosting (API Gemini & health route hilang). **Vercel Hobby**
hanya pas bila endpoint Express diporting ke serverless functions (perubahan
arsitektur — tidak disarankan pada fase ini; juga Hobby non-komersial).
**Cloudflare Workers** membutuhkan porting Express → Hono/workers adapter —
Dimungkinkan sebagai jalan lanjutan, BUKAN quick win.

### Opsi A — Cloud Run (jalur exist) · Cadangan (butuh billing account/kartu)
Project berasal dari AI Studio applet (`metadata.json`). Deploy applet yang
sama/ulang: **Cloud Run serving free tier** (2 juta request/bln).
```bash
# Set secret di dashboard AI Studio / env var service:
GEMINI_API_KEY=<SERVER_SECRET>   GEMINI_ENABLED=<true|false>
# start command produksi: NODE_ENV=production npm start
```
- Runtime: full Node — Express + Vite static aman.
- Env secret via varian variabel lingkungan service (bukan file di repo).

### Pilihan TERPILIH — Render.com free Web Service (detail lengkap di §0)
1. Repo **private**, bersih dari secret (verifikasi git sebelum push).
2. Build: `npm ci && npm run build`; Start: `NODE_ENV=production npm start`.
3. Env: `GEMINI_API_KEY`, `GEMINI_ENABLED` (Render Environment secrets).
4. Catatan: free tier bisa sleep ~15 menit idle (cold start 30-60s saat pertama).
   Health endpoint `/api/health` cocok untuk Render health check.

### Opsi C — Fly.io free allowance / VPS pribadi
`fly launch` (Docker: base image Node 20, start `npm start`), secret via
`fly secrets set GEMINI_API_KEY=...`.

### Keperluan perilaku export/PDF
Export semuanya client-side (jspdf + html-to-image) — tidak butuh filesystem server.
Semua opsi di atas aman untuk fitur export.

## 8. ROLLBACK

- Git: checkout commit sehat terakhir (`git log --oneline`), build & deploy ulang.
- Runtime: matikan proses, jalankan dist versi sebelumnya.
- Gemini: set `GEMINI_ENABLED=false` — app kembali 100% engine lokal TANPA
  downsampir/aplikasi downgrade (suite test pun tetap hijau).

## 9. PRODUCTION VERIFICATION (sesudah deploy):

```bash
curl -s -o /dev/null -w "%{http_code}" <BASE_URL>/          # 200
curl -s <BASE_URL>/api/health                               # status OK, geminiConfigured sesuai setting
curl -s -X POST <BASE_URL>/api/semantic/interpret \
  -H "Content-Type: application/json" -d '{"text":"kebakaran cls kauditan"}'
# key+enabled → 200 observations; tanpa → 503 graceful (lokal tetap jalan)
curl -s -X POST <BASE_URL>/api/semantic/interpret \
  -H "Content-Type: application/json" -d '{"text":"test"}'  # → 422
```

Cek visual: Load Sample → generate → export PNG/PDF/print normal.
Cek network browser (DevTools): TIDAK ADA request ke `generativelanguage.googleapis.com`.
Set `APP_URL` = base URL publik deployment.

## 10. CATATAN GEMINI (tanpa secret)

- **Purpose:** fallback semantic resolution untuk input ambigu — BUKAN chatbot dashboard.
- **Dipanggil HANYA jika** engine lokal punya `unresolved` / confidence < 0.5
  (lihat `interpretWithFallback` di `src/services/semantic/semanticProvider.ts`).
- **TIDAK dipanggil:** untuk rendering, menulis nilai data, atau tiap generate.
- **Model:** `gemini-3.8-flash` (stable, verifikasi 2026-10-13 pada
  `ai.google.dev/gemini-api/docs/models`) — override via `GEMINI_MODEL`
  (`gemini-3.5-flash-lite` = kuota free tier lebih longgar bila perlu).
- **Guard konfigurasi:** timeout 20s/retry 1 (429 & 5xx, backoff), cap input
  20.000 chars, cap output 2.048 tokens, body max 1MB — semua env-overridable.
- **Validation server-side** (`server/gemini.ts`): entity allow-list (site/room/
  equipment), enum type obs, confidence clamp, dan **evidence requirement**:
  `sourceSpan` harus benar-benar substring teks laporan — nilai tanpa evidence
  DIBUANG, bukan dipercaya. Draft AI tetap di-translate oleh parser frontend
  deterministik (satu jalur kebenaran).
- **Bukan chatbot umum:** chat endpoint hanya untuk pertanyaan domain
  operasional; non-domain → 422 scope-guard tanpa menyentuh Gemini.
- **Error sanitized:** log & respons tak pernah memuat key (redaksi `AIza…`).
- **Structure enforcement:** `responseMimeType: application/json` +
  `responseSchema` native SDK `@google/genai@2.24.0`.
- **Pemanggilan ulang:** maksimal 1 retry; handler 429/5xx graceful.
- **Deployment requirement:** isi `GEMINI_API_KEY` via env/secret manager;
  production: set `GEMINI_ENABLED=true` HANYA setelah kebijakan data OK.
