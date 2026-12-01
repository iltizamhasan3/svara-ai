# SVARA AI — Design Specification (`docs/DESIGN.md`)

> **Sumber Referensi:** Figma `SVARA AI – Hi-Fi Prototype` (File Key: `EZNoOaRf2fX5peE1fjOOuz`, Page `0:1`)  
> **Target Implementasi:** SVARA AI v3 — Local Web App (Bun + React + Vite + Tailwind CSS + Go API + Python ONNX ML)  
> **Catatan Scope v3:**
> - **Tanpa Auth / Login / Register / Profil** (`01`, `02`, `08` di-skip karena aplikasi berjalan lokal di perangkat pengguna).
> - **LLM Di-freeze:** Blok *"Ringkasan AI (Opsional)"* pada `06 Dashboard` dan `10 Dashboard Executive` disembunyikan / dinonaktifkan sementara.
> - **Alur Human-in-the-Loop Baru:** Menambahkan layar **`05b Review Aspek`** di antara Deteksi Aspek dan Analisis Sentimen IndoBERT agar pengguna dapat memverifikasi, mengganti nama, menggabungkan (*merge*), menghapus, atau menambah aspek sebelum analisis utama berjalan.

---

## 1. Design Tokens

### 1.1 Color Palette

| Kategori | Token CSS | Hex | Penggunaan |
|---|---|---|---|
| **Brand Primary** | `--color-primary` | `#2F5BEA` | Tombol utama, active tab indicator, link aktif, progress bar |
| **Brand Hover / Dark** | `--color-primary-hover` | `#2347B8` | Hover tombol utama, teks pill info/accent |
| **Brand Soft Surface** | `--color-primary-soft` | `#EEF3FE` | Background banner/chip terpilih, highlight baris |
| **Brand Pill Bg** | `--color-primary-pill` | `#E4ECFD` | Background pill status *Diproses* & keyword chip |
| **Brand Soft Border** | `--color-primary-border` | `#C9D7FA` | Border kartu highlight / chip aktif |
| **Canvas Background** | `--color-bg` | `#F7F8FA` | Latar belakang utama halaman |
| **Surface / Card** | `--color-surface` | `#FFFFFF` | Kartu, TopBar, modal, tabel |
| **Border Subtle** | `--color-border` | `#E3E7ED` | Garis tepi kartu, divider TopBar, baris tabel |
| **Border Input** | `--color-border-strong` | `#CBD2DC` | Border input, select, tombol sekunder |
| **Text Primary** | `--color-text-primary` | `#1B2430` | Judul halaman, angka KPI, teks utama |
| **Text Secondary** | `--color-text-secondary` | `#4B5563` | Subjudul, isi ulasan, label form |
| **Text Muted** | `--color-text-muted` | `#5B6573` | Metadata, header tabel, label netral |
| **Text Placeholder** | `--color-text-subtle` | `#8A94A3` | Placeholder input, helper text, timestamp |
| **Sentiment Positive** | `--color-pos` | `#1F7A4D` | Bar chart positif, angka persentase positif |
| **Sentiment Positive Text** | `--color-pos-text` | `#14633B` | Teks badge positif / status *Selesai* |
| **Sentiment Positive Bg** | `--color-pos-bg` | `#E3F4EA` | Background badge positif / status *Selesai* |
| **Sentiment Negative** | `--color-neg` | `#B3361F` | Bar chart negatif, angka persentase negatif |
| **Sentiment Negative Text** | `--color-neg-text` | `#9A2B16` | Teks badge negatif / status *Gagal* |
| **Sentiment Negative Bg** | `--color-neg-bg` | `#FBE7E3` | Background badge negatif / status *Gagal* |
| **Sentiment Neutral** | `--color-neu` | `#5B6573` | Bar chart netral, teks badge netral |
| **Sentiment Neutral Bg** | `--color-neu-bg` | `#EEF0F3` | Background badge netral / status *Menunggu* |

### 1.2 Typography

- **Font Family:** `'Arimo', 'Inter', system-ui, -apple-system, sans-serif`
- **Weights:** `400` (Regular) untuk body/label/tabel, `700` (Bold) untuk heading, KPI, tombol, dan brand wordmark.

| Role | Ukuran | Weight | Warna Default | Contoh |
|---|---|---|---|---|
| **KPI Display / Metric** | `28px` | Bold (`700`) | `#1B2430` | `1.240`, `45%`, `8.420` |
| **Page Title (H1)** | `24px` | Bold (`700`) | `#1B2430` | `Beranda`, `Analisis Baru`, `Ulasan Aplikasi Oktober` |
| **Section / Card Title (H2)** | `18px` | Bold (`700`) | `#1B2430` | `Sentimen per aspek`, `Riwayat Analisis` |
| **Brand Wordmark** | `17px` | Bold (`700`) | `#1B2430` | `SVARA AI` |
| **Subheading / Modal Title** | `16px` | Bold (`700`) | `#1B2430` | `Pratinjau data`, `Detail feedback` |
| **Lead / Emphasized Body** | `15px` | Regular/Bold | `#1B2430` / `#4B5563` | Subjudul halaman, nama aspek |
| **Body Default / Input / Button** | `14px` | Regular/Bold | `#1B2430` / `#4B5563` | Isi tabel, label form, teks tombol |
| **Compact Body / Meta** | `13px` | Regular | `#5B6573` | `1.240 feedback · 26 Nov 2026` |
| **Caption / Badge / Table Header** | `12px` | Regular/Bold | `#5B6573` / `#8A94A3` | Pill status, badge sentimen, helper text |

### 1.3 Radii, Elevation & Layout Grid

- **Canvas Frame Desktop:** `1280px` referensi, konten terpusat dengan **container `max-w-[1160px]`** (`px-6` / margin kiri-kanan `60px` pada layar 1280px).
- **TopBar:** Tinggi tetap `61px`, background `#FFFFFF`, border bawah `1px solid #E3E7ED`.
- **Border Radius:**
  - `12px` — Card utama, Modal, Dropzone
  - `10px` — Sub-card, Progress bar track (`5px`–`10px`), Banner status
  - `8px` — Tombol (`h-[44px]`), Input (`h-[44px]`), Select (`h-[44px]`), Tab switcher
  - `9999px` (pill) — Status pill (`Diproses`, `Selesai`, `Gagal`), Sentiment badge, Keyword chip
- **Elevation:** Desain *flat & clean* berbasis border (`1px solid #E3E7ED`) tanpa shadow berat; shadow ringan hanya digunakan pada dropdown dan modal overlay.

---

## 2. Core Components

1. **TopBar (`61px`)**
   - Kiri: Wordmark **SVARA AI** (`17px Bold`) diikuti link navigasi horizontal:
     - `Beranda` (`/`)
     - `Analisis Baru` (`/analyses/new`)
     - `Riwayat` (`/history`)
     - `Dashboard Executive` (`/executive`)
   - Indikator link aktif: teks `#2F5BEA` + garis bawah `2px solid #2F5BEA`.
   - Kanan (adaptasi lokal): Badge status engine lokal (misal dot hijau `ML Engine Siap · IndoBERT ONNX`) menggantikan dropdown `Nama Pengguna ▾`.
2. **Buttons (`h-[44px]`, `rounded-[8px]`, `text-[14px] font-bold`, `px-4`)**
   - **Primary:** `bg-[#2F5BEA] text-white hover:bg-[#2347B8]`
   - **Secondary / Outline:** `bg-white text-[#1B2430] border border-[#CBD2DC] hover:bg-[#F7F8FA]`
   - **Ghost / Subtle:** `text-[#4B5563] hover:bg-[#EEF0F3]`
   - **Danger (Modal / Batal):** `bg-[#B3361F] text-white hover:bg-[#9A2B16]`
3. **Cards (`bg-white border border-[#E3E7ED] rounded-[12px] p-5`)**
   - **KPI Card:** Tinggi ~`88px`, label `13px #5B6573` di atas, angka `28px Bold #1B2430` (atau warna semantik) di bawah.
4. **Status & Sentiment Pills (`rounded-full px-2.5 py-0.5 text-[12px] font-bold`)**
   - `Selesai` / `Positif`: `bg-[#E3F4EA] text-[#14633B]`
   - `Diproses` / `Review Aspek`: `bg-[#E4ECFD] text-[#2347B8]`
   - `Gagal` / `Negatif`: `bg-[#FBE7E3] text-[#9A2B16]`
   - `Menunggu` / `Netral`: `bg-[#EEF0F3] text-[#5B6573]`
5. **Interactive Keyword Chips**
   - Default: `bg-[#EEF3FE] text-[#2347B8] border border-[#C9D7FA] rounded-full px-3 py-1 text-[13px]`
   - Active/Selected: `bg-[#2F5BEA] text-white border-[#2F5BEA]`
6. **Stacked Horizontal Sentiment Bar**
   - Segmen proporsional: Positif (`#1F7A4D`) + Netral (`#8A94A3` / `#CBD2DC`) + Negatif (`#B3361F`), dengan legenda `■ Positif  ■ Netral  ■ Negatif`.

---

## 3. Screen-by-Screen Specifications

### 3.1 `03` Beranda & Riwayat (`/`) — Figma Node `2:50` & `27:2`

**Tujuan:** Ringkasan aktivitas lokal dan akses cepat ke analisis baru maupun sesi tersimpan di SQLite.

```text
+----------------------------------------------------------------------+
| SVARA AI   [Beranda]  Analisis Baru  Riwayat  Dashboard Executive    |
+----------------------------------------------------------------------+
| Beranda                                           [+ Analisis Baru]  |
| Ringkasan aktivitas dan riwayat analisis Anda.                       |
|                                                                      |
| +--------------------+  +--------------------+  +------------------+ |
| | Total sesi analisis|  | Total feedback     |  | Sedang berjalan  | |
| | 12                 |  | 8.420              |  | 1                | |
| +--------------------+  +--------------------+  +------------------+ |
|                                                                      |
| +------------------------------------------------------------------+ |
| | Ulasan Aplikasi Oktober   (Diproses)                             | |
| | Tahap: Deteksi aspek / Sentimen · 58%          [Lihat Proses]    | |
| | [====================-----------]                                | |
| +------------------------------------------------------------------+ |
|                                                                      |
| +------------------------------------------------------------------+ |
| | Riwayat Analisis          [Cari analisis] [Semua status ▾]       | |
| |------------------------------------------------------------------| |
| | Nama                     | Tanggal     | Feedback | Status | Aksi| |
| | Ulasan Aplikasi Oktober  | 26 Nov 2026 | 1.240    | Dipros | Buka| |
| | Survei Layanan Akademik  | 18 Nov 2026 | 860      | Seles. | Buka| |
| | Feedback Restoran XYZ    | 12 Nov 2026 | 320      | Review | Buka| |
| +------------------------------------------------------------------+ |
+----------------------------------------------------------------------+
```

- **Interaksi:**
  - Klik `+ Analisis Baru` → `/analyses/new`.
  - Banner proses aktif hanya muncul jika ada sesi berstatus `discovering`, `review_aspects`, atau `analyzing`.
  - Menu baris (`⋯`, Figma `7:2`): *Buka*, *Ganti nama analisis* (modal `5:189`), *Ekspor CSV*, *Hapus analisis* (modal `5:198`).
  - Halaman `/history` (`09 Riwayat`, Figma `27:2`) menampilkan tabel riwayat penuh dengan pagination dan filter domain/status.

---

### 3.2 `04` Analisis Baru (`/analyses/new`) — Figma Node `3:2`, `28:2`, `28:83`

**Tujuan:** Unggah dataset CSV/XLSX (atau pilih Demo Preset lintas domain), lihat pratinjau, dan petakan kolom feedback.

- **Stepper (diperluas untuk v3):** `1 Unggah` → `2 Pratinjau & Kolom` → `3 Review Aspek` → `4 Hasil`
- **Elemen Utama:**
  1. **Input Nama Analisis (wajib):** `h-[44px]`, contoh *"Ulasan Aplikasi Oktober"*.
  2. **Area Upload (Dropzone CSV/XLSX) + Quick Demo Presets (v3):**
     - Drag-and-drop atau tombol pilih file (`.csv`, `.xlsx`).
     - Strip **Demo Presets** di bawah dropzone: 1-klik memuat contoh data lintas domain (*IGAR Aplikasi*, *HoASA Hotel*, *Restoran*, *Taman Kota*) untuk demo cepat.
     - Setelah file dipilih, berubah menjadi ringkasan file (`ulasan_okt.csv · 1.240 baris · 3 kolom · CSV valid`) + tombol `Ganti file`.
  3. **Tabel Pratinjau Data:** Menampilkan 5–10 baris pertama dari file yang diunggah.
  4. **Pemetaan Kolom:**
     - `Kolom teks feedback (wajib)` — dropdown dengan auto-detect kolom teks terpanjang.
     - `Kolom tanggal (opsional)` — helper text: *"Tanpa kolom tanggal, grafik tren tidak ditampilkan."*
  5. **Action Footer:** `Batal` (secondary) & `Deteksi Aspek →` (primary, menggantikan langsung *Mulai Analisis* agar masuk ke tahap deteksi aspek dulu).
- **Validasi / Error Overlays (Figma `5:216`, `5:224`, `5:233`):** Format file tidak didukung, file kosong, atau kolom terpilih bukan teks.

---

### 3.3 `05` Processing (`/analyses/:id/processing`) — Figma Node `3:69`

**Tujuan:** Menampilkan progres real-time via **Server-Sent Events (SSE)** untuk tahap **Deteksi Aspek** (Stage 2) maupun tahap **Analisis Sentimen IndoBERT** (Stage 4).

- **Header:** Nama analisis + subjudul *"Analisis sedang berjalan. Progres diperbarui secara real-time."*
- **Progress Card:**
  - Persentase besar (`58%`) + progress bar horizontal (`#2F5BEA` di atas `#E4ECFD`).
  - **Daftar Checklist Tahap (disesuaikan alur v3):**
    1. `Preprocessing & Segmentasi Klausa` (`Selesai` / `Diproses`)
    2. `Penemuan Aspek & Kata Kunci (Domain-Agnostic)` (`Diproses` → otomatis mengarahkan ke `05b Review Aspek`)
    3. `Review Aspek oleh Pengguna` (`Menunggu` / `Selesai`)
    4. `Analisis Sentimen IndoBERT per Aspek` (`Menunggu` / `Diproses`)
    5. `Agregasi Dashboard & Top Issues` (`Menunggu` / `Selesai`)
- **Preview Klaster Aspek:** Menampilkan chip klaster aspek secara live segera setelah ditemukan.
- **Footer Actions:** `Batalkan Analisis` (modal konfirmasi `5:259`) & `Kembali ke Beranda`.

---

### 3.4 `05b` Review Aspek — Human-in-the-Loop (`/analyses/:id/review-aspects`) *(Penambahan v3, Selaras Figma)*

**Tujuan:** Checkpoint interaktif inti SVARA AI v3 — memastikan topik/aspek hasil deteksi AI sesuai dengan domain dataset (restoran, taman kota, aplikasi, hotel, dll.) sebelum masuk ke IndoBERT Sentiment Analysis.

```text
+----------------------------------------------------------------------+
| Review Aspek Terdeteksi                     [+ Tambah Aspek Manual]  |
| Pilih, ubah nama, atau gabungkan aspek sebelum analisis sentimen.    |
|                                                                      |
| Terpilih: 4 dari 5 aspek · 1.240 klausa     [Gabungkan Terpilih (2)] |
|                                                                      |
| +-------------------------------+  +-------------------------------+ |
| | [✓] Kebersihan & Fasilitas ✎  |  | [✓] Pelayanan & Staf        ✎ | |
| | 312 klausa terdeteksi         |  | 248 klausa terdeteksi         | |
| | [toilet] [bersih] [sampah]    |  | [ramah] [lama] [antri]        | |
| | Contoh ulasan:                |  | Contoh ulasan:                | |
| | "Taman bagus tapi toilet..."  |  | "Pelayanan kasir cukup cepat" | |
| +-------------------------------+  +-------------------------------+ |
|                                                                      |
| +-------------------------------+  +-------------------------------+ |
| | [✓] Parkir & Akses         ✎  |  | [ ] Noise / Lainnya         ✎ | |
| | 184 klausa terdeteksi         |  | 42 klausa terdeteksi          | |
| | [parkir] [mahal] [macet]      |  | [ok] [mantap] [good]          | |
| +-------------------------------+  +-------------------------------+ |
|                                                                      |
| [← Kembali]                 [Konfirmasi & Jalankan IndoBERT (4) →]   |
+----------------------------------------------------------------------+
```

- **Aksi Pengguna pada Kartu Aspek:**
  - **Centang / Hapus centang:** Menyertakan atau mengecualikan aspek dari analisis utama.
  - **Edit Inline (`✎`):** Mengubah nama aspek dan menambah/menghapus kata kunci representatif (dipakai engine untuk *semantic assignment*).
  - **Merge (Gabungkan):** Pilih ≥2 aspek lalu klik `Gabungkan` untuk melebur jadi 1 aspek baru.
  - **Tambah Aspek Manual:** Modal sederhana (Nama Aspek + Kata Kunci deskriptif) agar pengguna bisa menambahkan aspek domain spesifik yang mungkin belum terklaster.
- **Konfirmasi:** Klik `Konfirmasi & Jalankan IndoBERT` → `PUT /api/v1/sessions/{id}/aspects` lalu `POST /api/v1/sessions/{id}/analyze` → masuk ke `05 Processing` (fase IndoBERT) → otomatis ke `06 Dashboard`.

---

### 3.5 `06` Dashboard per Analisis (`/analyses/:id`) — Figma Node `24:2`, `24:363`, `24:400`, `24:527`

**Tujuan:** Ringkasan visual sentimen keseluruhan dan breakdown sentimen per aspek hasil IndoBERT.

- **Header:** Nama analisis, metadata (`1.240 feedback · 26 Nov 2026`), tab switcher (`[Dashboard]` | `Eksplorasi Aspek`), tombol `ⓘ Tentang analisis ini` (modal metadata model ONNX & versi), dan tombol **`Ekspor CSV / XLSX`**.
- **Filter Bar:** `Tanggal: Semua periode ▾` (jika ada kolom tanggal) & `Sentimen: Semua ▾`.
- **KPI Row (4 Kartu):**
  1. `Total feedback` (`1.240`, warna `#1B2430`)
  2. `Positif` (`38%`, warna `#1F7A4D`)
  3. `Netral` (`17%`, warna `#5B6573`)
  4. `Negatif` (`45%`, warna `#B3361F`)
- **Main Visualization — Sentimen per Aspek:**
  - Stacked horizontal bar chart untuk setiap aspek yang dikonfirmasi di Stage 3 (menampilkan nama aspek, jumlah klausa, dan proporsi Positif/Netral/Negatif).
  - Klik salah satu baris aspek langsung menavigasi ke `07 Eksplorasi Aspek` untuk aspek tersebut.
- **Panel Isu Negatif Teratas (Top Negative Issues):**
  - Daftar kata kunci negatif dominan + kutipan keluhan dengan confidence tertinggi per aspek.
- **Catatan LLM:** Blok *Ringkasan AI (Opsional)* dari Figma **tidak ditampilkan** di v3 (LLM di-freeze).

---

### 3.6 `07` Eksplorasi Aspek (`/analyses/:id/aspects`) — Figma Node `25:2`, `25:155`, `28:315`

**Tujuan:** Drill-down mendalam per aspek untuk memverifikasi akurasi klasifikasi dan membaca feedback asli.

- **Layout 2 Kolom (Sidebar Kiri `240px` + Konten Kanan):**
  - **Sidebar Kiri (`Aspek`):** Daftar aspek terpilih dengan jumlah klausa; aspek aktif di-highlight `#EEF3FE` + teks `#2F5BEA`.
  - **Konten Kanan:**
    1. **Kata Kunci Teratas:** Chip kata kunci (`otp`, `login`, `gagal`, dll.) — klik chip langsung memfilter tabel ulasan di bawah.
    2. **Row Ringkasan Aspek (2 Kartu):**
       - **Distribusi Sentimen Aspek** (donut/bar + total klausa aspek).
       - **Tren Keluhan** (line/bar chart mingguan jika kolom tanggal tersedia; jika tidak, tampilkan **Distribusi Confidence IndoBERT**).
    3. **Tabel Feedback Asli:**
       - Toolbar: `Cari kata kunci`, dropdown `Semua sentimen ▾`, `Urutkan: Tanggal / Confidence ▾`.
       - Kolom: Baris sumber, Teks klausa/feedback asli, Badge Sentimen, Skor Confidence (`94%`), Aksi `Detail`.
       - Klik baris membuka **Modal `Detail feedback` (Figma `28:315`)** berisi teks utuh, pecahan klausa, probabilitas 3 kelas (`positive`, `neutral`, `negative`), dan skor kemiripan aspek.

---

### 3.7 `10` Dashboard Executive (`/executive`) — Figma Node `27:179`

**Tujuan:** Membandingkan performa sentimen lintas seluruh sesi analisis (misal membandingkan hasil domain Aplikasi IGAR vs Hotel HoASA vs Restoran dalam satu tampilan saat demo dosen).

- **Header:** `Dashboard Executive` + ringkasan (`Ringkasan seluruh sesi analisis · 12 sesi`) + filter periode.
- **KPI Row (4 Kartu):** `Sesi selesai`, `Total feedback`, `Rata-rata negatif`, `Aspek paling dikeluhkan`.
- **Chart 1 — Sentimen per Sesi:** Stacked horizontal bar chart membandingkan distribusi Positif/Netral/Negatif antar sesi analisis.
- **Chart 2 — Tren / Perbandingan Lintas Sesi:** Visualisasi perkembangan rasio sentimen antar sesi.
- *(Blok "Ringkasan AI lintas sesi" dari Figma disembunyikan karena LLM di-freeze.)*

---

## 4. Modals & States Summary

| Overlay / State | Referensi Figma | Deskripsi Singkat |
|---|---|---|
| **Detail Feedback** | `28:315` | Teks utuh, klausa terdeteksi, aspek, probabilitas 3 kelas IndoBERT |
| **Tentang Analisis Ini** | `5:276` | Nama file, jumlah baris valid/kosong, model embedding & IndoBERT ONNX yang dipakai |
| **Ganti Nama Analisis** | `5:189` | Input rename sesi tersimpan di SQLite |
| **Hapus Analisis** | `5:198` | Konfirmasi destruktif sebelum menghapus sesi & prediksinya |
| **Batalkan Analisis** | `5:259` | Konfirmasi membatalkan job yang sedang berjalan |
| **Filter Tanpa Data** | `24:363` / `25:262` | Empty state ramah dengan tombol *"Reset Filter"* |
| **Error Format / Proses** | `5:216` / `5:267` | Pesan error jelas + tombol aksi *"Pilih File Lain"* atau *"Coba Lagi"* |
