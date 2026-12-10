# Assets Folder

## Logo Telin (Requirement #9)

Letakkan file **PNG logo Telin asli** (yang Anda lampirkan) di:

```
src/assets/telin-logo.png
```

- Nama file harus persis `telin-logo.png`.
- Gunakan versi transparan agar tampil bersih di semua theme (light/dark).
- Component `TelinLogo` meng-import file ini secara statis, sehingga otomatis
  di-bundle Vite dan ikut muncul pada export PNG/HTML/WhatsApp.
- Jika file belum ada, build akan gagal pada tahap import — inilah pengingat
  agar logo substitusi/generatif tidak pernah dipakai.
- Alternatif cepat tanpa rebuild: upload logo kustom lewat panel
  **Pengaturan Dashboard → Logo** (tersimpan di localStorage dan dipakai
  langsung oleh header dashboard & seluruh jalur export).

## Custom Background (Requirement #12)

Operator dapat upload background kustom via panel **Pengaturan Dashboard →
Background**. File disimpan sebagai dataURL di localStorage, dengan kontrol
opacity agar teks tetap terbaca.
