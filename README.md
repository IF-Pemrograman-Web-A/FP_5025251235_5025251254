# FP_502525135_5025251254

Aplikasi web time tracker harian: catat durasi aktivitas dengan Start/Stop, lalu lihat ringkasan waktu per kategori (harian, mingguan, bulanan, tahunan).

Final Project Pemrograman Web A (EF234301), Departemen Teknik Informatika ITS.

> Status: backend (REST API PHP + MySQL) dan frontend (React + Tailwind, desain OnTrack) selesai dan tersambung. Belum dikerjakan: mode offline (A1), automated test (A3), deploy.

## Anggota

| Nama | NRP |
| --- | --- |
| Dhanishara Zaschya | 5025251235 |
| Salsabila | 5025251254 |

## Stack

PHP 8 native (modular, tanpa framework), MySQL, JWT HS256, React 19 + Tailwind CSS 4 (Vite).

## Struktur
 
```
Ontrack/
├── backend/
│   ├── index.php          front controller
│   ├── routes.php         daftar endpoint
│   ├── .env.example       salin menjadi .env
│   └── src/
│       ├── Core/          Router, Request, Response, Database, Jwt, Validator, Env
│       ├── Middleware/    Auth (Bearer token)
│       ├── Controllers/   Auth, Category, Session, Summary
│       └── Models/        User, Category, Session (query PDO)
├── database/
│   ├── schema.sql         struktur tabel
│   └── seed.sql           data contoh (117 sesi, 5 kategori)
└── frontend/              Vite + React + Tailwind
    ├── index.html
    ├── vite.config.js     konfigurasi Vite, PWA (manifest + service worker), dan Vitest
    ├── .env.example       VITE_API_URL
    ├── public/icons/      ikon PWA (192, 512, maskable, apple-touch)
    └── src/
        ├── lib/           api.js (klien REST + cache offline), idb.js (IndexedDB),
        │                  sync.js (sinkronisasi antrean), install.js (tombol pasang), format.js
        ├── context/       Auth, Toast, Category, Offline
        ├── components/    Modal, Field, SummaryCard, TodayCard, OfflineBanner, OnlineChip,
        │                  InstallButton, form dan dialog
        ├── pages/         AuthPage, Dashboard, History, Categories, Profile
        └── test/          setup.js (IndexedDB palsu untuk test)
```

## Menjalankan backend (Laragon)

1. Buat database `timelog`, lalu import `database/schema.sql` dan `database/seed.sql` (phpMyAdmin atau `mysql`).
2. Salin `backend/.env.example` menjadi `backend/.env`, isi `DB_*` dan ganti `JWT_SECRET` dengan string acak panjang.
3. Taruh folder proyek di `C:\laragon\www\`. API aktif di `http://localhost/timelog/backend/` (route dihitung relatif terhadap folder `index.php`, jadi jika folder `backend` di-deploy sebagai `/api`, endpoint menjadi `/api/auth/login`).
4. Pastikan `mod_rewrite` aktif (default di Laragon).

Akun demo: `demo@timelog.test` / `password123`

## Menjalankan frontend

Butuh Node.js 18+.

```bash
cd frontend
cp .env.example .env      # sesuaikan VITE_API_URL dengan alamat backend
npm install
npm run dev               # http://localhost:5173
npm run build             # hasil di frontend/dist (upload ke hosting)
```

Pastikan `CORS_ORIGIN` di `backend/.env` mengizinkan alamat frontend (`*` untuk development).

## Fitur Offline dan PWA (A1)
 
Fitur offline hanya aktif pada hasil build (`npm run build`), bukan pada `npm run dev`, dan membutuhkan HTTPS atau `localhost`.
 
- **Bisa di-install:** `manifest.webmanifest` dan ikon aplikasi, dengan tombol **Pasang aplikasi** di Dashboard (muncul bila browser menawarkan instalasi).
- **Tetap terbuka saat offline:** service worker (Workbox) menyimpan app shell, font, dan gambar.
- **IndexedDB** (`src/lib/idb.js`) memiliki tiga penyimpanan:
  - `cache`: salinan respons GET terakhir (kategori, riwayat, ringkasan, profil) untuk ditampilkan saat offline;
  - `outbox`: sesi yang dibuat saat offline, menunggu dikirim;
  - `meta`: timer yang dimulai saat offline.
- **Timer offline:** Start dan Stop tetap bisa dipakai tanpa internet; timer yang berjalan pulih setelah refresh. Sesi manual juga bisa ditambah saat offline.
- **Sinkronisasi otomatis** (`src/lib/sync.js`, `src/context/OfflineContext.jsx`):
  - berjalan saat kembali online, saat tab dibuka lagi, dan tiap 20 detik selama masih ada antrean;
  - idempoten lewat `client_uuid`, sehingga pengiriman ulang tidak menggandakan sesi;
  - timer milik server yang dihentikan saat offline dikirim sebagai sesi lengkap, lalu sesi aktif lamanya dihapus;
  - sesi yang ditolak server (mis. kategorinya sudah dihapus) ditandai beserta alasannya di Riwayat dan dapat dibuang.
- **Tampilan:** banner status offline, chip Online/Offline dengan jumlah antrean, dan penanda "Menunggu sinkron" di Riwayat dan "Sesi hari ini".
- **Keamanan data:** antrean dipisah per akun, dan cache dihapus saat logout.
 
Keterbatasan: login dan kunjungan pertama butuh internet; menambah, mengubah, dan menghapus kategori serta mengubah dan menghapus sesi yang sudah ada di server butuh koneksi; ringkasan saat offline belum menghitung sesi yang masih mengantre; sinkronisasi berjalan saat aplikasi terbuka.
 
Cara mencoba:
 
1. `npm run build && npm run preview`, buka `http://localhost:4173`, lalu login saat online dan tunggu beberapa detik.
2. Buka DevTools, tab **Network**, centang **Offline**, lalu refresh. Aplikasi tetap terbuka.
3. Jalankan Start dan Stop, lalu matikan mode Offline. Sesi terkirim otomatis dan muncul di Riwayat.

## Endpoint

Semua endpoint selain register dan login memakai header `Authorization: Bearer <token>`. Data selalu dibatasi ke akun yang login.

| Method | Path | Keterangan |
| --- | --- | --- |
| POST | `/auth/register` | Daftar (name, email, password min. 8) |
| POST | `/auth/login` | Masuk, mengembalikan `token` dan `user` |
| GET | `/auth/me` | Profil yang login |
| PUT | `/auth/me` | Ubah nama; `email` dan `password` (min. 8) opsional, kosong = tidak berubah |
| POST | `/auth/avatar` | Unggah foto profil (`multipart`, field `avatar`; JPG/PNG/WebP, maks. 2 MB) |
| DELETE | `/auth/avatar` | Hapus foto profil |
| GET | `/categories` | Daftar kategori + jumlah sesi dan total detik |
| POST | `/categories` | Tambah (name, color `#RRGGBB`) |
| PUT | `/categories/{id}` | Ubah |
| DELETE | `/categories/{id}` | Hapus; 409 jika masih ada sesi, `?force=1` ikut menghapus sesinya |
| GET | `/sessions/active` | Sesi yang sedang berjalan (`data: null` jika tidak ada) |
| POST | `/sessions/start` | Mulai timer (`category_id`); 409 jika sudah ada yang berjalan |
| POST | `/sessions/stop` | Hentikan timer; `description` opsional |
| GET | `/sessions` | Riwayat; filter `category_id`, `from`, `to` (YYYY-MM-DD), `page`, `per_page` |
| POST | `/sessions` | Tambah manual / sinkron offline (`category_id`, `started_at`, `ended_at`, `description?`, `client_uuid?`) |
| PUT | `/sessions/{id}` | Ubah kategori, deskripsi, atau waktu |
| DELETE | `/sessions/{id}` | Hapus |
| GET | `/summary` | `?period=day\|week\|month\|year&date=YYYY-MM-DD`: total, per kategori, deret waktu untuk grafik, dan total periode sebelumnya |

Alur pop up deskripsi: `POST /sessions/stop` mengembalikan sesi yang selesai, lalu frontend menampilkan pop up dan mengirim `PUT /sessions/{id}` bila pengguna mengisi deskripsi.

`client_uuid` membuat `POST /sessions` idempoten, sehingga sinkronisasi data offline (IndexedDB) tidak menggandakan sesi.

Format error: `{"error": {"message": "...", "fields": {"email": "..."}}}` dengan status 400/401/404/405/409/422/500.

## Riwayat perubahan terbaru
 
- **Responsif (R3):** navigasi dua baris di layar kecil tanpa bullet, pilihan kategori berupa chip, padding dan tinggi halaman menyesuaikan layar (`dvh`), modal tidak terpotong, dan tidak ada scroll horizontal.
- **Offline/PWA (A1):** manifest, ikon, service worker, IndexedDB, dan sinkronisasi otomatis (lihat bagian Fitur Offline dan PWA).
- **Perbaikan bug:** pesan error di "Sesi hari ini" kini hilang setelah request berikutnya berhasil; tombol "Pasang aplikasi" tidak lagi terlewat karena event instalasi browser ditangkap sejak aplikasi dimulai.
- **Pengujian (A3):** 26 automated test.
- **Dependensi baru (devDependencies):** `vite-plugin-pwa`, `vitest`, `fake-indexeddb`, `jsdom`, `@testing-library/react`, `@testing-library/dom`.

## Database

## Database
 
Tiga tabel: `users`, `categories`, `sessions`. Sesi yang berjalan memiliki `ended_at` dan `duration_seconds` bernilai NULL. Ringkasan dihitung dengan agregasi SQL dari `sessions`, dikelompokkan per kategori dan periode, berdasarkan waktu mulai sesi.
 
ERD:
 
```mermaid
erDiagram
    users ||--o{ categories : "memiliki (ON DELETE CASCADE)"
    users ||--o{ sessions : "mencatat (ON DELETE CASCADE)"
    categories ||--o{ sessions : "dipakai (ON DELETE RESTRICT)"
 
    users {
        int id PK
        varchar name
        varchar email UK
        varchar password_hash
        varchar avatar_path
        timestamp created_at
    }
    categories {
        int id PK
        int user_id FK
        varchar name "unik per user"
        char color
        timestamp created_at
    }
    sessions {
        int id PK
        int user_id FK
        int category_id FK
        varchar description
        datetime started_at
        datetime ended_at "NULL = sedang berjalan"
        int duration_seconds
        char client_uuid UK "unik per user, kunci idempotensi sinkronisasi"
        timestamp created_at
    }
```

ERD: (akan ditambahkan)

## Pengujian
 
26 automated test (Vitest), dijalankan dengan `cd frontend && npm install && npm test`:
 
| Berkas | Jumlah | Cakupan |
| --- | --- | --- |
| `src/lib/offline.test.js` | 19 | antrean IndexedDB (filter per akun, urutan, penahanan), cache GET saat offline, pengiriman sinkronisasi, idempotensi, penanganan error 5xx dan 422, alur penggantian sesi aktif |
| `src/dashboard-offline.test.jsx` | 7 | alur antarmuka: Start/Stop offline, isi deskripsi, sinkronisasi saat online, pemulihan timer setelah refresh, riwayat dengan sesi menunggu, tambah sesi manual offline |
 
Belum ada: koleksi Postman, hasil Lighthouse (performa dan aksesibilitas), dan hasil uji fungsional manual. (akan ditambahkan)

## Penggunaan AI

(wajib diisi: daftar prompt atau link conversation yang dibagikan)

## Production URL

(akan ditambahkan setelah deploy)
