# Imperial Hardcore | Java Edition — Modular Architecture (GitHub + Vercel + PostgreSQL)

Website pendaftaran, cek status seleksi, live server status, dan Panel Pengurus (`#admin`) **Imperial Hardcore | Java Edition** dengan arsitektur modular terpisah antara struktur HTML, stylesheet CSS, modul ES JavaScript, aset statis, dan Vercel Serverless Functions + PostgreSQL.

## Struktur Folder

```text
imperial-hardcore-vercel/
├── public/                              # Output directory untuk Vercel (static frontend)
│   ├── index.html                       # Struktur HTML utama, metadata, link CSS & JS module
│   ├── css/
│   │   ├── variables.css                # CSS variables (warna, font, easing)
│   │   ├── style.css                    # Gaya dasar halaman, grid, tipografi, footer
│   │   ├── components.css               # Navbar, tombol, card, live status, form 3-langkah, rules, FAQ
│   │   ├── animations.css               # Scroll reveal, ripple tombol, pulse indicator, transisi
│   │   ├── admin.css                    # Gaya khusus Panel Pengurus (#admin), stat cards, server bar
│   │   └── responsive.css               # Breakpoint mobile/tablet, hover desktop, reduced-motion
│   ├── js/
│   │   ├── main.js                      # Entry point yang menginisialisasi seluruh modul
│   │   ├── config.js                    # Konfigurasi default server & teks rules awal
│   │   ├── utils.js                     # Helper bersama ($, esc, clone, copyText, konstanta)
│   │   ├── services/
│   │   │   └── api.js                   # Komunikasi terpusat ke endpoint /api/*
│   │   └── modules/
│   │       ├── navigation.js            # Render info server, pengumuman, komunitas, & mobile nav
│   │       ├── server-status.js         # Polling live status server & daftar pemain online
│   │       ├── animations.js            # IntersectionObserver scroll reveal & ripple tombol
│   │       ├── registration.js          # Form 3 langkah, validasi, draft localStorage, POST /api/register
│   │       ├── member-card.js           # Pembaruan pratinjau kartu member secara langsung
│   │       ├── rules.js                 # Parser & pencarian rules server
│   │       ├── faq.js                   # Interaksi accordion FAQ
│   │       ├── status.js                # Cek status pendaftaran publik (/api/status)
│   │       └── admin.js                 # Login, sesi, dashboard statistik, Inbox CRUD, CSV, & pengaturan
│   └── assets/
│       └── logos/
│           └── imperial-hardcore-logo.jpg  # Logo resmi Imperial Hardcore
├── api/                                 # Vercel Serverless Functions
│   ├── _lib/
│   │   ├── auth.js                      # Cookie sesi HttpOnly HMAC-SHA256 & verifikasi password
│   │   ├── db.js                        # Pool PostgreSQL (pg) & inisialisasi skema
│   │   ├── discord.js                   # Pengiriman notifikasi embed ke Discord Webhook
│   │   └── minecraft.js                 # Query live status Minecraft Java (TCP ping + mcstatus.io fallback + cache 20s)
│   ├── register.js                      # POST /api/register
│   ├── status.js                        # GET /api/status?kode=IH-XXXXXX
│   ├── server-status.js                 # GET /api/server-status
│   ├── config.js                        # GET /api/config
│   └── admin/
│       ├── login.js                     # POST /api/admin/login
│       ├── logout.js                    # POST /api/admin/logout
│       ├── session.js                   # GET /api/admin/session
│       ├── submissions.js               # GET, PATCH, DELETE /api/admin/submissions
│       └── config.js                    # GET, PUT /api/admin/config
├── db/
│   └── schema.sql                       # Skema tabel PostgreSQL (registrations & site_config)
├── scripts/
│   ├── build.mjs                        # Validasi build production & sintaks seluruh modul
│   └── test-e2e.mjs                     # Pengujian E2E aset modular, live status, API, auth, & persistensi
├── server.mjs                           # Server pengembangan lokal (static + API routes)
├── package.json
├── vercel.json
├── .env.example
├── .gitignore
└── README.md
```

## Menjalankan Secara Lokal

```bash
npm install
cp .env.example .env   # isi DATABASE_URL, ADMIN_PASSWORD, AUTH_SECRET
npm run build          # validasi seluruh file, CSS, ES Modules, dan API routes
npm test               # jalankan pengujian aset modular & skenario E2E
npm run dev            # jalankan server lokal di http://127.0.0.1:3000
```

## Deployment ke GitHub & Vercel

1. **Siapkan PostgreSQL**: Buat database di **Neon** atau **Vercel Postgres**, salin `DATABASE_URL`.
2. **Push ke GitHub**: Upload seluruh isi folder proyek ke repository GitHub (`main`).
3. **Deploy di Vercel**: Import repository di Vercel Dashboard (`vercel.json` otomatis mengatur `npm run build` dan `public` sebagai Output Directory), lalu isi **Environment Variables**:
   - Wajib: `DATABASE_URL`, `ADMIN_PASSWORD`, `AUTH_SECRET` (minimal 32 karakter acak)
   - Opsional: `DISCORD_WEBHOOK_URL` (notifikasi hasil seleksi), `MINECRAFT_SERVER_IP`, `MINECRAFT_SERVER_PORT` (override target live server status)
