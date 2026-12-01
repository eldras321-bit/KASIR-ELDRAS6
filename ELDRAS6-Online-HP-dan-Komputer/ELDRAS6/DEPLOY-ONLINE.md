# Deploy ELDRAS6 agar bisa dipakai dari HP dan komputer

## Cara yang disarankan: Render + Persistent Disk

Aplikasi ini adalah aplikasi web dengan server Node.js dan file database JSON. Agar transaksi tidak hilang saat server restart/deploy, hosting wajib memakai persistent disk dan hanya menjalankan satu instance. `render.yaml` sudah disiapkan untuk konfigurasi tersebut.

### 1. Siapkan GitHub
1. Buat akun GitHub bila belum punya.
2. Buat repository baru bernama `eldras6-kasir` (Private disarankan).
3. Ekstrak ZIP, lalu unggah seluruh isi folder proyek ke repository tersebut.

### 2. Deploy ke Render
1. Buat akun di https://render.com.
2. Pilih **New + → Blueprint**.
3. Hubungkan repository GitHub `eldras6-kasir`.
4. Render membaca `render.yaml`. Saat diminta, isi `ELDRAS6_INITIAL_PIN` dengan PIN awal 4 digit pilihan sendiri (jangan gunakan 6601).
5. Buat service. Paket `starter` dan persistent disk berbayar diperlukan untuk penyimpanan yang persisten.
6. Tunggu status **Live**. URL akan berbentuk `https://eldras6-kasir.onrender.com` (nama aktual dapat berbeda).

### 3. Akses dari HP dan komputer
Buka URL HTTPS yang diberikan Render di Chrome pada laptop dan HP Android. Keduanya mengakses database online yang sama. Di Android, gunakan menu Chrome → **Tambahkan ke layar utama** untuk akses seperti aplikasi.

### 4. Penting untuk operasional
- Gunakan satu instance server. Jangan menaikkan jumlah instance karena sesi login dan database aplikasi saat ini memakai memori/file lokal.
- Jangan hapus persistent disk. Buat backup rutin folder `data/` melalui fitur backup/akses disk hosting.
- PIN akses adalah PIN bersama, bukan akun terpisah per pegawai. Berikan hanya kepada petugas yang dipercaya.
- PIN awal yang dipilih saat deployment dapat diganti lagi dari menu Pengaturan & PIN.
- Integrasi WhatsApp otomatis memerlukan gateway WhatsApp milik pengguna. Tanpa gateway, aplikasi menyiapkan pesan untuk dibuka/dikirim melalui WhatsApp.
- Jangan masukkan data pelanggan sungguhan sebelum URL HTTPS aktif, PIN diganti, dan uji transaksi serta backup berhasil.

## Menjalankan lokal
Di Windows, klik `MULAI-ELDRAS6.bat`. Untuk penggunaan lokal dibutuhkan Node.js 22 LTS.
