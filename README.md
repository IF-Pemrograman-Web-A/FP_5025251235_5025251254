# FP_502525135_5025251254

Aplikasi web time tracker harian: catat durasi aktivitas dengan Start/Stop, lalu lihat ringkasan waktu per kategori (harian, mingguan, bulanan, tahunan).

Final Project Pemrograman Web A (EF234301), Departemen Teknik Informatika ITS.

> Status: backend (REST API PHP + MySQL) dan frontend (React + Tailwind, desain OnTrack) selesai dan tersambung. Belum dikerjakan: mode offline (A1), automated test (A3), deploy.

## Anggota

| Nama | NRP |
| --- | --- |
| Dhanishara Zaschya | 5025251235 |
| Salsabila | 5025251XXX |

## Stack

PHP 8 native (modular, tanpa framework), MySQL, JWT HS256, React 19 + Tailwind CSS 4 (Vite).

## Struktur

```
timelog/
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
    ├── .env.example       VITE_API_URL
    └── src/
        ├── lib/           api.js (klien REST), format.js (waktu dan durasi)
        ├── context/       Auth, Toast, Category
        ├── components/    Modal, Field, SummaryCard, TodayCard, form dan dialog
        └── pages/         AuthPage, Dashboard, History, Categories, Profile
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

## Database

Tiga tabel: `users`, `categories`, `sessions`. Sesi yang berjalan memiliki `ended_at` dan `duration_seconds` bernilai NULL. Ringkasan dihitung dengan agregasi SQL dari `sessions`, dikelompokkan per kategori dan periode, berdasarkan waktu mulai sesi.

ERD: (akan ditambahkan)

## Pengujian

(akan ditambahkan: koleksi Postman, automated test, hasil Lighthouse)

## Penggunaan AI

(wajib diisi: daftar prompt atau link conversation yang dibagikan)

## Production URL

(akan ditambahkan setelah deploy)
