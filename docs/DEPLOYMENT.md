# Appendix D: Production Deployment & OAuth2 Guide

Panduan ini menjelaskan konfigurasi environment, autentikasi OAuth2 (Google & GitHub), isolasi data multi-user, dan spesifikasi server untuk menjalankan SVARA AI di lingkungan production.

---

## 1. Spesifikasi Server Minimum (VPS / Cloud VM)

Production live aktif di **[https://svara-ai.web.id](https://svara-ai.web.id)** menggunakan stack `docker-compose.vps.yml` + `Caddyfile` (HTTPS Let's Encrypt otomatis). Karena `svara-ml` memuat 3 model ONNX v4 INT8 (`~559 MB` di disk, `~1.09 GiB` Peak RSS pasca-inferensi), spesifikasi VPS yang disarankan:

| Level | CPU | RAM | Storage | OS & Runtime |
|---|---|---|---|---|
| **Minimal (Aman)** | 2 vCPU | **2 GB RAM + 2–4 GB Swap** | 20 GB SSD | Ubuntu 24.04 LTS + Docker Compose v2 (tanpa panel berat) |
| **Rekomendasi** | 2–4 vCPU | **4 GB RAM** | 25–40 GB SSD | Ubuntu 24.04 LTS + Docker Compose v2 + Caddy (HTTPS) |

> **Catatan:** Deployment satu server (`docker compose up -d`) menyajikan frontend React dan Go API dari satu domain yang sama (*same-origin*), sehingga cookie sesi OAuth2 dan streaming SSE berjalan tanpa kendala CORS atau blokir third-party cookie.

---

## 2. Konfigurasi Environment (`.env`)

Salin [`.env.example`](../.env.example) menjadi `.env` di root proyek:

```bash
cp .env.example .env
```

| Variabel | Default Lokal | Nilai Production | Fungsi |
|---|---|---|---|
| `DOMAIN` | *(kosong)* | `svara-ai.web.id` | Domain publik untuk HTTPS otomatis Caddy dan `PUBLIC_BASE_URL`. |
| `AUTH_REQUIRED` | `false` | `true` | Mengaktifkan autentikasi wajib pada `/api/v1/sessions/*` dan `/api/v1/executive` serta isolasi sesi per `user_id`. |
| `MAX_CONCURRENT_ML_JOBS` | `1` | `1` | Antrean konkuren job ML untuk mencegah lonjakan RAM pada VPS 2 GiB. |
| `MAX_UPLOAD_MB` | `25` | `15` | Batas keras ukuran unggahan CSV/XLSX (`http.MaxBytesReader`). |
| `PUBLIC_BASE_URL` | `http://localhost:8080` | `https://svara.domainkamu.com` | Base URL publik backend untuk `redirect_uri` OAuth2. |
| `FRONTEND_BASE_URL` | *(kosong)* | *(kosong jika 1 domain, atau URL Vercel)* | Tujuan redirect setelah login OAuth jika frontend di-host terpisah. |
| `ALLOWED_ORIGINS` | *(kosong)* | `https://svara.vercel.app` | Daftar origin CORS dipisahkan koma (kosongkan jika 1 domain). |
| `COOKIE_SECURE` | otomatis dari `PUBLIC_BASE_URL` | `true` | Memaksa flag `Secure` pada cookie `svara_session`. |
| `GOOGLE_CLIENT_ID` / `SECRET` | *(kosong)* | Kredensial Google Cloud Console | OAuth2 Google. |
| `GITHUB_CLIENT_ID` / `SECRET` | *(kosong)* | Kredensial GitHub OAuth App | OAuth2 GitHub. |

---

## 3. Setup Callback URL OAuth2

Saat `AUTH_REQUIRED=true`, daftarkan callback URL berikut pada masing-masing provider:

- **Google Cloud Console** (*APIs & Services -> Credentials -> OAuth 2.0 Client ID*):
  ```text
  https://<PUBLIC_BASE_URL>/api/v1/auth/callback/google
  ```
- **GitHub Developer Settings** (*Settings -> Developer settings -> OAuth Apps*):
  ```text
  https://<PUBLIC_BASE_URL>/api/v1/auth/callback/github
  ```

Setelah mengisi `.env`, restart container `svara-app`:
```bash
docker compose up -d --no-deps svara-app
```

---

## 4. Keamanan Produksi & Isolasi Multi-User

- **OAuth2 & Sesi:** Token sesi autentikasi disimpan dalam bentuk hash **SHA-256** di tabel SQLite `auth_sessions` dan dikirim melalui cookie `HttpOnly` + `Secure` + `SameSite=Lax` (`svara_session`) dengan proteksi CSRF state *constant-time* (`svara_oauth_state`).
- **Isolasi Data:** Setiap sesi analisis menyimpan kolom `user_id` pemiliknya. Pengguna yang login hanya dapat membaca, mengubah, mengekspor, atau menghapus sesi miliknya sendiri; akses lintas pengguna mengembalikan `404 Not Found`.
- **Hardening API & Edge:** Strict CORS (tanpa wildcard ber-kredensial), `http.MaxBytesReader` + batas body Caddy `20MB`, per-IP rate limiting pada endpoint auth & ML, antrean job ML (`MAX_CONCURRENT_ML_JOBS=1`), proteksi CSV Formula Injection, sanitasi Open Redirect & header filename, serta header keamanan penuh (`HSTS`, `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `COOP`).
- **Deploy Produksi Satu Perintah:**
  ```bash
  docker compose -f docker-compose.vps.yml up -d --build
  ```
