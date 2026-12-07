# TIMBANG

TIMBANG mencatat berat sisa Makan Bergizi Gratis (MBG) per tanggal, kelas, dan hidangan. Rekap mingguan membantu operator SPPG meninjau menu. Sekolah dapat memeriksa kelengkapan catatan dan mencatat sisa organik yang disalurkan.

## Jalankan secara lokal

Gunakan Node.js 24.

```sh
npm ci
npm start
```

Buka [localhost:3000](http://localhost:3000). Untuk mencoba, pilih peran dan klik **Isi akun demo**. Data contoh tersimpan terpisah di `data/demo.sqlite`. Peramban perlu sekali berhasil memuat aplikasi dan masuk sebelum pencatatan luring tersedia. Hanya formulir berat sisa yang menyimpan perubahan luring.

| Peran | Alur |
| --- | --- |
| Wali kelas | Catat berat, ambil pembacaan IoT, catat pengalihan dan pemeriksaan timbangan |
| Operator SPPG | Rekap pekan, riwayat, ekspor CSV, dan tindak lanjut menu |
| Admin sekolah | Kelengkapan, pengalihan, dan pemeriksaan timbangan |
| DLH | Ringkasan pengalihan organik |
| Peneliti | Rekap agregat, kelengkapan, dan CSV |

Hari atau kelas ditandai untuk kelengkapan jika semua hidangan terjadwal memiliki catatan. Persentase rekap memakai berat sisa dibagi total berat porsi acuan untuk catatan yang tersedia. Ambang tinjauan adalah lebih dari 30% selama minimal tiga hari per pekan. Rentang pemeriksaan 495–505 gram adalah parameter awal uji coba. Catatan berat disimpan per kelas, tanggal, dan hidangan. Jika dua perangkat mencatat entri yang sama, server menerima waktu perubahan paling baru dan mencatat riwayat perubahan.

## Uji IoT

```sh
npm run simulate -- 1.24 timbangan-kelas-4a
```

Masuk sebagai wali kelas. Pilih tanggal, kelas, dan hidangan. Klik **Ambil dari timbangan**, pilih perangkat, klik **Gunakan berat ini**, lalu periksa nilai sebelum menyimpan.

Firmware atau gateway dapat mengirim `POST /api/iot/readings` melalui HTTPS dengan `Authorization: Bearer <SCALE_TOKEN>`, `Content-Type: application/json`, dan isi berikut.

```json
{"device":"timbangan-kelas-4a","kg":1.24,"stable":true}
```

Perangkat mengurus kalibrasi, tara, dan stabilitas pembacaan. API menerima berat 0–15 kg dan menyimpan pembacaan terbaru per ID perangkat selama dua menit untuk dipilih guru. Pengiriman sensor belum menjadi catatan hidangan. Guru yang menegaskan konteks kelas dan menu. Jika perangkat IoT tidak terhubung, guru dapat memasukkan berat secara manual.

## Deploy ke Render

Gunakan Blueprint `render.yaml`. Konfigurasi memilih paket Starter dengan disk persisten 1 GB untuk SQLite. Render membuat `SESSION_SECRET` dan `SCALE_TOKEN` secara otomatis. Endpoint pemeriksaan layanan adalah `/health`.

Setelah deploy, buka **Shell** untuk layanan `timbang-mbg` dan jalankan `npm run access` untuk melihat kode sekolah dan PIN per peran. Profil bawaan menggunakan kode `BKL01` dan membuat PIN awal unik dari rahasia layanan. Nilai awal stabil selama kode sekolah dan `SESSION_SECRET` tetap sama. Bagikan tiap PIN hanya kepada pihak yang berhak memakai peran tersebut. Token perangkat diperuntukkan bagi perangkat atau gateway pengirim pembacaan.

Untuk mengganti profil dan PIN, tetapkan `SCHOOL_CODE`, `SCHOOL_NAME`, dan variabel PIN yang ingin Anda ganti (`GURU_PIN`, `SPPG_PIN`, `ADMIN_PIN`, `DLH_PIN`, atau `PENELITI_PIN`) di **Environment**. PIN yang diatur sendiri harus berbeda dan berisi 6–12 digit.

Jika deploy berhenti dengan pesan **Konfigurasi TIMBANG belum valid**, log startup mencantumkan nama variabel yang perlu diperbaiki. Pada layanan yang sudah dibuat, buka **Environment**, simpan variabel di layanan `timbang-mbg`, lalu jalankan **Save, rebuild, and deploy**. Isi nilai rahasia langsung di Render.

Deploy ini melayani **satu sekolah per instans**. Untuk pilot sekolah sungguhan, isi variabel lingkungan opsional `SCHOOL_PROFILE` dengan daftar kelas dan lima daftar menu berurutan Senin sampai Jumat. Setiap `portion` adalah berat total porsi hidangan untuk satu kelas, dalam kg. Daftar kosong menandai hari tanpa jadwal. Contoh singkat:

```json
{
  "classes": ["4A", "4B"],
  "menus": [
    [{"name": "Nasi putih", "portion": 5}],
    [{"name": "Ayam bumbu kuning", "portion": 3.5}],
    [],
    [{"name": "Tumis sawi", "portion": 3}],
    [{"name": "Pisang", "portion": 2.5}]
  ]
}
```

Menu berulang setiap pekan. Profil bawaan menyediakan kelas dan menu percontohan. Akun saat ini dibatasi per peran dan sekolah, sehingga PIN wali kelas berlaku untuk seluruh kelas pada sekolah itu. Pengingat harian otomatis, penjadwalan menu per tanggal, penyatuan lintas sekolah, dan integrasi pelaporan resmi BGN memerlukan pengembangan lanjutan. Simpan cadangan basis data di lokasi terpisah sesuai kebijakan pilot. Jangan mengirim nama, NIK, atau foto siswa melalui aplikasi.

## Materi

- [Panduan visual](output/pdf/panduan-visual-timbang.pdf)
- [Video alur kerja dan IoT](output/video/alur-kerja-timbang.mp4)
- [Mockup mobile per layar](output/mockup/mobile)
- [Mockup gabungan untuk esai](output/mockup/timbang-mobile-pc.png)
