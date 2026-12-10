# Setup Infrastruktur MCP & Linter — Telin NIT Dashboard

Semua komponen di bawah ini **100% gratis dan open-source** (lisensi MIT/Apache-2.0) dan berstandar enterprise.

## 1. MCP (Model Context Protocol)

Konfigurasi tersedia di `.mcp.json` (root proyek). Muat dengan MCP client apa pun
(Claude Desktop, MCP Inspector, dsb.). Semua server berjalan via `npx` — tanpa instalasi global.

| Server | Paket | Fungsi | Skop |
|---|---|---|---|
| Filesystem | `@modelcontextprotocol/server-filesystem` | Akses baca/tulis file lokal | Dikunci ke root proyek (least privilege) |
| Git | `@modelcontextprotocol/server-git` | Operasi version control (status, diff, log, commit) | Repo proyek |
| Puppeteer | `@modelcontextprotocol/server-puppeteer` | Riset web & otomasi browser | Memakai Chrome yang sudah terinstal (tanpa unduhan Chromium) |

Catatan:
- `PUPPETEER_EXECUTABLE_PATH=chrome` + `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true` memakai
  Chrome lokal yang sudah ada sehingga tidak ada unduhan biner tambahan.
- Untuk verifikasi cepat tanpa client eksternal:
  `npx -y @modelcontextprotocol/inspector` lalu pilih server dari `.mcp.json`.

## 2. Linter / Code Analyzer

- **oxlint** (v1.86, MIT, Rust) — linter utama yang aktif sekarang:
  ```bash
  npm run lint:ox     # oxlint src server.ts tests
  ```
  Hasil verifikasi: 41 file, 96 rules, 0 error (32 warning) dalam ~46 ms.
- **tsc --noEmit** (`npm run lint`) — tetap menjadi gate tipe menggunakan TypeScript 7 native.
- **eslint.config.js** — flat config ESLint 9 + typescript-eslint sudah disiapkan,
  namun **belum bisa dijalankan** karena proyek memakai TypeScript 7.0 (native preview)
  sementara typescript-eslint memerlukan API programatik yang baru stabil di TS 7.1
  (lihat typescript-eslint issue #10940). Konfigurasi akan aktif otomatis begitu
  dependensi terpenuhi: `npx eslint .`

## 3. Lingkungan Terverifikasi

- Node.js v22.23.1 / npm 11.18.0
- Direktori proyek **bukan** repository Git (`git rev-parse` gagal) — server MCP Git akan
  aktif penuh setelah `git init` dilakukan.
- MCP Filesystem & Puppeteer: siap dijalankan via `.mcp.json`.
