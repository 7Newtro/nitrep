# Panduan Aktivasi Gemini + OpenRouter di Render (Untuk Pemula)

> Terakhir diperbarui: **2026-12-18**.
> Panduan ini ditulis untuk orang yang belum pernah memakai Render atau API AI.
> Ikuti dari atas ke bawah. Semua langkah dilakukan di browser.
>
> **ATURAN KEAMANAN:** Jangan pernah menulis API key (kunci rahasia) di chat,
> dokumen, log, screenshot, atau file yang di-commit ke GitHub. API key hanya
> diisi di menu **Environment** pada dashboard Render.

---

## 0. Ringkasan: apa yang akan kita lakukan

Kita akan:

1. Mengambil satu kunci rahasia dari Google (untuk Gemini).
2. Mengambil satu kunci rahasia dari OpenRouter.
3. Memasang aplikasi ke Render (layanan hosting).
4. Memasukkan kedua kunci itu ke Render.
5. Mengetes lewat browser bahwa AI sudah menjawab.

Hasil akhirnya:

- **AI Operational Analyst** memakai **Gemini** terlebih dahulu.
- Jika Gemini gagal atau mati, aplikasi otomatis pindah ke **OpenRouter**.
- Jika keduanya mati, aplikasi tetap menjawab dari data laporan tanpa AI
  (jawaban deterministik, tidak mengarang angka).

Waktu yang dibutuhkan: sekitar 20–30 menit untuk pertama kali.

---

## 1. Kamus istilah singkat

| Istilah | Arti sederhana |
|---|---|
| **API key** | Kunci rahasia berbentuk teks panjang. Fungsinya seperti kata sandi untuk memakai layanan AI. Jangan dibagikan. |
| **Environment variable** | Isian nama + nilai di dashboard hosting. Aplikasi membaca nilai ini saat berjalan. |
| **Render** | Layanan hosting yang menjalankan aplikasi kita di internet. |
| **Repository (repo) GitHub** | Tempat menyimpan kode proyek di GitHub. |
| **Deploy** | Proses Render mengambil kode dari GitHub, membangun aplikasi, lalu menjalankannya. |
| **Build command** | Perintah untuk menyiapkan aplikasi sebelum dijalankan. |
| **Start command** | Perintah untuk menyalakan aplikasi. |
| **Health check** | Alamat web yang dicek Render untuk memastikan aplikasi hidup. |
| **Fallback** | Cadangan otomatis. Jika layanan utama gagal, aplikasi memakai layanan berikutnya. |
| **Cold start** | Jeda saat aplikasi Render Free bangun dari tidur. Sekitar 1 menit. |

---

## 2. Prasyarat (siapkan dulu)

- [ ] Akun GitHub yang bisa membuka repo proyek ini.
- [ ] Akun Render (daftar gratis di https://render.com, bisa pakai akun GitHub).
- [ ] Akun Google untuk mengambil kunci Gemini.
- [ ] Akun OpenRouter (daftar di https://openrouter.ai).
- [ ] Kode terbaru proyek sudah **di-commit dan di-push** ke GitHub.
  Render selalu mengambil kode dari GitHub. Perubahan yang belum di-commit
  tidak akan ikut ter-deploy.
- [ ] File `.env` dan folder `data/` **tidak** ikut ke GitHub (sudah di-ignore).

> **Penting:** repo boleh private. Render tetap bisa membaca repo private
> selama akun GitHub Anda diberi izin saat menghubungkan repo.

---

## 3. Bagian A — Ambil API key Gemini (Google)

1. Buka https://aistudio.google.com/app/apikey dan login dengan akun Google.
2. Klik **Create API key** (atau **Get API key**).
3. Pilih project Google Cloud jika diminta, lalu klik **Create API key in
   existing project** atau **Create API key in new project**.
4. Salin kunci yang muncul (biasanya diawali `AIza...`).
5. Simpan sementara di tempat aman (misalnya aplikasi catatan terkunci).
   Jangan kirim ke chat, jangan tempel ke dokumen proyek.
6. Catatan penting:
   - **Free tier Gemini dapat memakai data yang dikirim untuk training.**
     Aktifkan hanya jika perusahaan sudah mengizinkan data dikirim ke Google.
   - Jika kunci bocor, segera hapus/buat ulang di halaman yang sama.
   - Kuota gratis ada batasnya. Jika habis, Gemini gagal dan OpenRouter akan
     dipakai sebagai cadangan.

---

## 4. Bagian B — Ambil API key OpenRouter

1. Buka https://openrouter.ai dan login/daftar.
2. Buka https://openrouter.ai/keys.
3. Klik **Create Key**, beri nama bebas (misalnya `nitrep-render`), lalu klik
   **Create**.
4. Salin kunci yang muncul (biasanya diawali `sk-or-...`). Kunci hanya
   ditampilkan sekali. Simpan di tempat aman.
5. Buka https://openrouter.ai/credits dan pastikan ada saldo/kredit.
   - Tanpa kredit, OpenRouter bisa membalas error **HTTP 402** (kredit habis).
   - Model gratis tertentu tetap tersedia, tetapi batasnya berubah-ubah.
6. Catatan:
   - Aplikasi ini membaca kunci OpenRouter dari variabel bernama
     **`OPENAI_API_KEY`** (nama lama di kode). Isi nilainya dengan kunci
     OpenRouter, bukan kunci OpenAI.

---

## 5. Bagian C — Buat Web Service di Render

1. Buka https://dashboard.render.com dan login.
2. Klik tombol **New +** di kanan atas → pilih **Web Service**.
3. Pilih **Git Provider** (GitHub), lalu cari dan pilih repo proyek ini.
   Jika repo belum muncul, klik **Configure account** dan beri Render izin
   membaca repo tersebut.
4. Isi form berikut:

   | Kolom | Isi |
   |---|---|
   | **Name** | Nama bebas, misalnya `nitrep-app` |
   | **Region** | Pilih yang paling dekat, misalnya Singapore |
   | **Branch** | `main` (sesuai branch yang dipakai repo) |
   | **Root Directory** | Kosongkan (kode ada di root repo) |
   | **Runtime / Language** | Node |
   | **Build Command** | `npm ci --include=dev && npm run build` |
   | **Start Command** | `NODE_ENV=production npm start` |
   | **Instance Type** | Free (untuk uji coba) |

   Penjelasan singkat:
   - `npm ci --include=dev && npm run build` memasang semua kebutuhan dan
     membangun tampilan aplikasi. Jangan pakai `--omit=dev`, karena alat build
     dan server ada di bagian dev.
   - `NODE_ENV=production npm start` menyalakan server dalam mode produksi.
5. Sebelum klik Create, buka bagian **Advanced** (atau **Settings**) dan isi:
   - **Health Check Path:** `/api/health`
6. Klik **Create Web Service** (atau **Deploy Web Service**).
7. Render mulai membangun aplikasi. Tunggu sampai status **Live** (hijau).
   Build pertama biasanya 2–5 menit.

> Jangan menyalakan **Auto-Deploy** jika belum siap. Untuk uji coba, biarkan
> saja sesuai default; setiap push ke branch akan memicu deploy baru.

---

## 6. Bagian D — Isi Environment Variables di Render

Ini bagian paling penting. Semua kunci rahasia dimasukkan di sini.

1. Di halaman service Render, buka menu **Environment**.
2. Klik **Add Environment Variable** untuk setiap baris di bawah.
3. Isi **Key** dan **Value**, lalu klik **Save Changes**.
4. Render otomatis melakukan deploy ulang setelah disimpan.

### 6.1 Wajib (semua mode)

| Key | Value | Keterangan |
|---|---|---|
| `NODE_VERSION` | `22` | Mengunci Node ke versi 22 (versi yang dipakai untuk mengetes proyek). Render default memakai Node 24. |
| `APP_URL` | `https://nama-service.onrender.com` | Alamat publik service Anda. Lihat di bagian atas halaman service. |

`PORT` tidak perlu diisi. Render mengisinya otomatis.

### 6.2 Gemini (isi untuk mengaktifkan Gemini)

| Key | Value | Keterangan |
|---|---|---|
| `GEMINI_API_KEY` | *(kunci dari Bagian A)* | **Rahasia.** Tempel tanpa spasi/baris baru di awal atau akhir. |
| `GEMINI_ENABLED` | `true` | Izin mengirim data ke Google. Isi `true` hanya setelah kebijakan data disetujui. |
| `GEMINI_MODEL` | `gemini-3.8-flash` | Boleh dikosongkan. Ini default kode. |

Variabel opsional (boleh dilewati):

| Key | Value | Keterangan |
|---|---|---|
| `GEMINI_TIMEOUT_MS` | `60000` | Batas waktu satu panggilan (60–120 detik). |
| `GEMINI_MAX_OUTPUT_TOKENS` | `2048` | Batas panjang jawaban. Chat memakai batas lebih kecil (maks 1024). |
| `GEMINI_MAX_RETRIES` | `1` | Coba ulang sekali jika gangguan server sementara. |

### 6.3 OpenRouter (isi untuk mengaktifkan OpenRouter / cadangan)

| Key | Value | Keterangan |
|---|---|---|
| `OPENAI_API_KEY` | *(kunci dari Bagian B)* | **Rahasia.** Nama variabel lama; isinya kunci OpenRouter. |
| `OPENAI_BASE_URL` | `https://openrouter.ai` | Alamat host OpenRouter. |
| `OPENROUTER_ENABLED` | `true` | Izin mengirim data ke OpenRouter. |
| `OPENROUTER_MODEL` | `openrouter/auto` | Boleh diganti model cepat non-reasoning yang tersedia di akun Anda. |

Variabel opsional (boleh dilewati):

| Key | Value | Keterangan |
|---|---|---|
| `OPENROUTER_TIMEOUT_MS` | `60000` | Batas waktu satu panggilan. |
| `OPENROUTER_MAX_OUTPUT_TOKENS` | `1024` | Batas panjang jawaban chat. |
| `OPENROUTER_MAX_RETRIES` | `1` | Coba ulang sekali jika gangguan sementara. |

### 6.4 JANGAN diisi sekarang

| Key | Alasan |
|---|---|
| `TURNSTILE_SECRET_KEY` | Jika diisi tanpa widget di tampilan, semua permintaan AI bisa ditolak (403). Ini backlog keamanan SEC-003. |
| `GEMINI_API_KEY` di file `.env` yang di-commit | Jangan pernah commit `.env`. Kunci hanya di Render. |

### 6.5 Pilih mode

| Mode | `GEMINI_ENABLED` | `OPENROUTER_ENABLED` | Perilaku |
|---|---|---|---|
| **A — Gemini utama, OpenRouter cadangan (disarankan)** | `true` | `true` | Coba Gemini dulu; jika gagal pindah ke OpenRouter; jika gagal juga, jawaban deterministik. |
| **B — OpenRouter utama, Gemini cadangan** | `false` | `true` | Coba OpenRouter dulu; Gemini tidak dipanggil sampai `GEMINI_ENABLED` diubah ke `true`. |
| **C — Gemini saja** | `true` | `false` | Gemini saja; jika gagal, langsung jawaban deterministik. |
| **D — OpenRouter saja** | `false` | `true` | OpenRouter saja; jika gagal, jawaban deterministik. |

> Jika ingin Mode B, isi `GEMINI_ENABLED=false`. Kunci Gemini boleh tetap
> disimpan di Render agar nanti tinggal diubah ke `true`.

---

## 7. Bagian E — Deploy dan cek log

1. Setelah **Save Changes**, buka tab **Events** atau **Deploys**.
2. Tunggu deploy selesai dengan status **Live**.
3. Buka tab **Logs** dan lihat beberapa baris terakhir. Aplikasi sehat jika
   muncul pesan server mendengarkan port (biasanya `Server berjalan di port ...`).
4. Buka alamat service di browser:
   `https://nama-service.onrender.com`
   Aplikasi harus tampil. Jika halaman putih, tunggu 1 menit lalu muat ulang
   (cold start pada paket Free).

---

## 8. Bagian F — Tes tanpa aplikasi tambahan (cukup browser)

### 8.1 Cek kesehatan server

Buka di tab browser baru:

```
https://nama-service.onrender.com/api/health
```

Anda akan melihat teks JSON. Periksa:

- `"status": "OK"` → server hidup.
- `"geminiConfigured": true` → kunci Gemini dan flag `GEMINI_ENABLED` terbaca.
- `"openrouterConfigured": true` → kunci OpenRouter dan flag `OPENROUTER_ENABLED` terbaca.
- `"rivalIdentity": "RIVAL.AI"` → identitas aplikasi benar.

Jika `geminiConfigured` bernilai `false` padahal sudah diisi: lihat Bagian 9
(Troubleshooting).

### 8.2 Tes lewat tampilan aplikasi

1. Buka aplikasi, muat data contoh (Load Sample) atau data sintetis.
2. Buka menu **AI Operational Analyst**.
3. Ajukan pertanyaan operasional, misalnya:
   `Apakah suhu ruang MMR 27 derajat sesuai panduan ASHRAE?`
4. Target: balasan natural, bukan error.
5. Ajukan pertanyaan lanjutan, misalnya: `Kenapa itu?`
   Target: balasan mengerti konteks pertanyaan sebelumnya.
6. Tanyakan `Siapa yang membuat kamu?`
   Target: jawaban menyebut **RIVAL.AI**.
7. Ajukan pertanyaan di luar topik, misalnya `Siapa presiden pertama?`
   Target: ditolak (scope guard), bukan dijawab AI.

> Gunakan data sintetis (bukan laporan asli perusahaan) sampai kebijakan data
> disetujui.

### 8.3 Tes dengan curl (opsional, untuk pengguna teknis)

Ganti `<BASE_URL>` dengan alamat service Anda.

```bash
# 1. Scope guard: harus 422
curl -s -o /dev/null -w "%{http_code}\n" -X POST <BASE_URL>/api/gemini/chat \
  -H "Content-Type: application/json" -d '{"question":"test"}'

# 2. Identitas: harus menyebut RIVAL.AI
curl -s -X POST <BASE_URL>/api/gemini/chat \
  -H "Content-Type: application/json" -d '{"question":"siapa yang membuat kamu?"}'

# 3. Chat dengan data sintetis: harus 200 dan isAiGenerated:true
curl -s -X POST <BASE_URL>/api/gemini/chat \
  -H "Content-Type: application/json" \
  -d '{"question":"Apakah suhu ruang MMR 27 derajat sesuai panduan ASHRAE?","reportSummary":{"siteCondition":[{"locationGroup":"CLS KAUDITAN","roomName":"R. MMR","temperatureC":27,"status":"NORMAL"}]}}'

# 4. Pertanyaan lanjutan dengan riwayat
curl -s -X POST <BASE_URL>/api/gemini/chat \
  -H "Content-Type: application/json" \
  -d '{"question":"Kenapa itu?","history":[{"role":"user","content":"Apakah suhu ruang MMR 27 derajat sesuai ASHRAE?"},{"role":"assistant","content":"Suhu 27 derajat masih dalam rentang panduan."}],"reportSummary":{"siteCondition":[{"locationGroup":"CLS KAUDITAN","roomName":"R. MMR","temperatureC":27,"status":"NORMAL"}]}}'

# 5. Mapping dashboard lintas provider: harus 200 dan berisi fields[]
curl -s -X POST <BASE_URL>/api/gemini/analyze \
  -H "Content-Type: application/json" \
  -d '{"task":"dashboard_mapping","question":"CLS Kauditan MMR suhu 27 derajat, kelembapan 60%."}'
```

### 8.4 Tes fallback (opsional)

1. Buka **Environment** di Render.
2. Ubah `GEMINI_ENABLED` menjadi `false`, lalu **Save Changes**. Tunggu redeploy.
3. Ulangi tes chat di Bagian 8.2.
   - Jika OpenRouter aktif dan ada kredit, jawaban tetap natural
     (`isAiGenerated:true`).
   - Jika OpenRouter juga dimatikan, jawaban berubah menjadi ringkasan
     deterministik (`isAiGenerated:false`).
4. Kembalikan `GEMINI_ENABLED` menjadi `true` setelah tes selesai.

---

## 9. Troubleshooting (masalah umum)

| Gejala | Kemungkinan penyebab | Solusi |
|---|---|---|
| Halaman lama sekali terbuka | Render Free sedang tidur (cold start) | Tunggu sekitar 1 menit, muat ulang. Ini normal. |
| `geminiConfigured: false` | Kunci salah tempel, ada spasi/baris baru, atau `GEMINI_ENABLED` bukan `true` | Buka Environment, hapus dan tempel ulang kunci tanpa spasi, pastikan flag `true`, simpan. |
| `openrouterConfigured: false` | Kunci OpenRouter belum diisi di `OPENAI_API_KEY`, atau `OPENROUTER_ENABLED` bukan `true` | Periksa nama variabel dan nilainya. |
| Balasan AI error 402 | Kredit OpenRouter habis | Isi kredit di https://openrouter.ai/credits atau ganti model gratis. |
| Semua endpoint AI 403 | `TURNSTILE_SECRET_KEY` terisi padahal widget belum ada | Kosongkan/hapus variabel itu, simpan, redeploy. |
| Build gagal `ERESOLVE` | File `.npmrc` tidak ikut ter-commit | Pastikan `.npmrc` ada di repo dan berisi `legacy-peer-deps=true`. |
| Build gagal `vite: not found` | Build memakai `--omit=dev` | Pakai build command `npm ci --include=dev && npm run build`. |
| Build gagal karena versi Node | Render memakai Node 24 | Tambahkan `NODE_VERSION=22`. |
| Chat menjawab lambat | Model `openrouter/auto` memilih model reasoning yang lambat | Di akun OpenRouter, pilih model non-reasoning cepat, lalu set `OPENROUTER_MODEL`. |
| Jawaban AI terasa tidak nyambung | Pertanyaan lanjutan tanpa konteks operasional | Pastikan bertanya dalam satu sesi dan memuat data laporan. Scope guard menolak pertanyaan non-operasional. |
| Logout saat idle lalu data hilang | Filesystem Render Free bersifat sementara | Lihat Bagian 10 tentang keterbatasan data. |

---

## 10. Keterbatasan Render Free yang perlu diketahui

Menurut dokumentasi Render (dicek 2026-12-18):

- **Tidur otomatis:** service Free berhenti setelah 15 menit tanpa traffic dan
  bangun lagi saat ada permintaan (sekitar 1 menit). Permintaan pertama bisa
  terasa lambat; ini bukan bug aplikasi.
- **Penyimpanan sementara:** file yang dibuat aplikasi hilang setiap redeploy,
  restart, atau saat service tidur. Proyek ini menyimpan data runtime di folder
  `data/`:
  - `knowledge_examples.json`
  - `knowledge_retention.json`
  - `ai_contributions.json`
  - `reports.json`
  - `error_logs.json`
  - `attachments/`
  
  Di Render Free, data ini **tidak persisten**.
- **Untuk data yang tetap tersimpan:** perlu paket berbayar dengan persistent
  disk (di-mount ke folder `data/`) atau database eksternal. Kode saat ini
  memakai folder `data/` relatif terhadap root proyek dan belum punya variabel
  `DATA_DIR`. Putuskan ini sebelum memakai knowledge/report store di produksi.
- **Batas gratis:** 750 jam instance per bulan per workspace. Satu service 24/7
  sekitar 720 jam, jadi masih cukup.

---

## 11. Cara mematikan AI atau mengembalikan versi lama

- **Matikan AI sebentar (tanpa ubah kode):** di Environment Render, set
  `GEMINI_ENABLED=false` dan `OPENROUTER_ENABLED=false`, lalu simpan. Aplikasi
  kembali ke jawaban deterministik dari data laporan.
- **Kembalikan deploy sebelumnya:** buka **Deploys**, pilih deploy sehat
  terakhir, klik **Rollback**.
- **Hapus kunci yang bocor:** buat kunci baru di Google AI Studio / OpenRouter,
  ganti di Environment, lalu hapus kunci lama di penyedia.

---

## 12. Biaya dan keamanan

- Kunci hanya dibaca oleh server. Browser tidak pernah menerima kunci.
- Respons chat, analisis, mapping, dan report tidak menampilkan nama model atau
  provider.
- Rate limit per-IP tetap aktif:
  - `RATE_LIMIT_PER_MIN=60` (semua endpoint AI)
  - `AI_RATE_LIMIT_PER_MIN=20` (per endpoint AI)
- Biaya Gemini mengikuti kuota/akun Google Anda. Biaya OpenRouter mengikuti
  kredit dan model yang dipilih.
- `OPENROUTER_MODEL=openrouter/auto` dapat memilih model reasoning yang lambat
  dan mahal. Jika respons lambat, pilih model non-reasoning cepat.
- Pastikan kredit OpenRouter cukup. Error 402 akan jatuh ke jawaban
  deterministik jika Gemini juga mati.
- Fallback otomatis hanya terjadi saat provider **tidak tersedia atau gagal**
  (error, timeout, kuota). Penilaian "jawaban kurang tepat" belum otomatis.

---

## 13. Referensi teknis: alur AI setelah perbaikan

Urutan yang dipakai `/api/gemini/chat` (dipakai AI Operational Analyst di UI):

1. **Gemini** — aktif jika `GEMINI_API_KEY` ada **dan** `GEMINI_ENABLED=true`.
2. **OpenRouter** — fallback otomatis jika Gemini mati atau gagal.
   Aktif jika `OPENAI_API_KEY` ada **dan** `OPENROUTER_ENABLED=true`.
3. **Deterministik ter-grounding** — jawaban dari `reportSummary` sesi tanpa AI.
   Tidak pernah mengarang angka.

Catatan:

- Jika kedua provider aktif, Gemini menjadi utama dan OpenRouter cadangan.
- Riwayat 8 percakapan terakhir dikirim UI ke server, sehingga pertanyaan
  lanjutan seperti "kenapa?", "jelaskan", atau "yang tadi" ikut dipahami.
  Scope guard tetap menolak pertanyaan non-operasional bila riwayat tidak punya
  konteks operasional.
- Dashboard mapping (`/api/gemini/analyze` dan `/api/openrouter/analyze`, task
  `dashboard_mapping`) juga memakai fallback lintas provider: coba provider yang
  diminta, lalu provider lain yang aktif.
- Model/provider names tidak dikembalikan di respons `/api/report/generate`.
- Data runtime disimpan sebagai file JSON di folder `data/` (flat JSON), bukan
  database.

File terkait di kode:

- `server/gemini.ts` — panggilan Gemini dan prompt chat natural.
- `server/openrouter.ts` — panggilan OpenRouter dan mapping dashboard.
- `server.ts` — endpoint chat/analyze dengan fallback lintas provider.
- `src/components/AiAssistantDrawer.tsx` — UI chat yang mengirim riwayat.
- `.env.example` — contoh semua variabel (tanpa nilai rahasia).
