# PRD — TIMBANG: Platform Pencatatan Sisa Makanan MBG per Kelas

Versi 0.1 · 5 Desember 2026 · Penulis: Muhammad Yusuf Arrayyan (Teknik Informatika, Universitas Bengkulu)
Status: draf untuk uji coba tiga sekolah di Kota Bengkulu. Semua angka ambang dan target di bawah adalah asumsi sampai ada data baseline.

## 1. Tujuan dan batasan
- **Masalah:** SPPG hanya mencatat total sisa per kategori pangan dari wadah yang kembali (Peraturan BGN 1/2026 Pasal 6). Tidak ada catatan per kelas dan per hidangan.
- **Tujuan produk:** mengubah catatan sisa menjadi data per kelas, per hidangan, per hari, lalu memicu peninjauan menu dan pengalihan sisa organik.
- **Bukan tujuan:** menilai atau mengawasi anak, membuat peringkat kelas atau sekolah, menggantikan pelaporan resmi SPPG di platform Stop Boros Pangan.
- **Prinsip data:** hanya angka agregat kelas. Tanpa nama, NIK, atau foto anak. Foto hanya untuk layar timbangan (opsional).

## 2. Pengguna dan kebutuhan
| Peran | Kebutuhan utama | Perangkat |
|---|---|---|
| Wali kelas / guru piket | Mencatat berat sisa kelas dalam kurang dari 1 menit | Ponsel, kadang offline |
| Operator SPPG (perencana menu) | Melihat hidangan dan kelas yang melewati ambang, tiap pekan | Laptop dan ponsel |
| Admin sekolah / komite | Melihat kelengkapan catatan, tanpa data per anak | Ponsel |
| DLH | Melihat volume sisa organik yang bisa dialihkan | Laptop |
| Tim peneliti (mahasiswa) | Mengekspor data anonim untuk evaluasi | Laptop |

## 3. Fitur (prioritas)
**P0 (wajib untuk uji coba)**
1. Login per peran (kode sekolah + PIN; tanpa data pribadi anak).
2. Formulir catat: pilih kelas, hari, menu otomatis dari jadwal SPPG, masukkan berat (kg) dengan angka besar; validasi rentang (0–15 kg).
3. Mode offline: simpan lokal, kirim saat terhubung.
4. Rekap mingguan SPPG per hidangan dan per kelas (tabel + grafik batang).
5. Penanda ambang: hidangan dengan sisa >30% porsi (asumsi) pada ≥3 hari/pekan.
6. Catatan tindak lanjut menu (teks pendek, tanggal, siapa).
7. Ekspor CSV anonim.

**P1**
8. Pengingat harian ke wali kelas jika belum mengisi.
9. Pencatat sisa organik yang dialihkan (kompos/maggot) dengan berat dan tujuan.
10. Kalibrasi timbangan mingguan (benda 500 g) dengan penanda lulus/gagal.

**P2**
11. Ringkasan untuk DLH dan BGN; integrasi dengan Stop Boros Pangan bila ada akses resmi.

## 4. Alur utama
Piket menimbang → wali kelas catat (≤60 detik) → data masuk ke SPPG → rekap Jumat → hidangan melewati ambang → perencana menu meninjau → tindak lanjut dicatat → umpan balik ke kelas (angka kelas sendiri saja).

## 5. Aturan data dan privasi
- Data pribadi menurut UU 27/2022 Pasal 1 angka 1 adalah data tentang orang yang teridentifikasi atau dapat diidentifikasi. Skema database tidak punya kolom nama atau ID anak, sehingga tidak ada yang bisa dihubungkan ke individu.
- Kelas dengan murid sangat sedikit tidak ditampilkan terpisah di laporan lintas sekolah (agregasi minimal).
- Sekolah dapat menolak ikut dan keluar kapan saja; data sekolah itu dihapus atas permintaan.
- Tinjauan hukum oleh pihak berwenang diperlukan sebelum skala besar (belum dilakukan).

## 6. Persyaratan non-fungsional
- Berjalan di ponsel Android entry-level dan jaringan lambat; halaman utama < 150 KB.
- Offline-first; sinkronisasi dengan penyelesaian konflik "catatan terakhir menang" disertai log.
- Log audit untuk setiap perubahan angka. Cadangan harian.
- Bahasa Indonesia baku, huruf minimal 16 px, kontras AA.

## 7. Arahan UI/UX
**Rasa visual:** bersih, hangat, serius tetapi ramah sekolah. Hindari tampilan "dasbor biru generik" dan gradasi ungu khas buatan AI.
- **Palet:** hijau daun tua `#1F6F5C` (aksi utama), kuning `#FFD966` (penanda dan header tabel, sejalan dengan tabel esai), krem `#FAF7F0` (latar), arang `#222222` (teks), merah bata `#B4472F` (hanya untuk peringatan ambang).
- **Tipografi:** satu keluarga sans humanis (mis. Inter atau Source Sans 3) untuk antarmuka; angka berat memakai angka tabular besar (32–48 px).
- **Prinsip:** satu tugas per layar; target sentuh ≥48 px; angka dahulu, grafik kemudian; kosong-sekali: tidak ada ilustrasi dekoratif.
- **Layar kunci:**
  1. *Catat hari ini* (wali kelas): kartu kelas, menu hari ini, kolom berat besar dengan papan angka, tombol "Simpan" lebar penuh, status offline/terkirim.
  2. *Rekap pekan* (SPPG): matriks hidangan × kelas dengan sel berwarna; ambang ditandai garis merah bata; klik sel untuk riwayat.
  3. *Tindak lanjut menu*: daftar hidangan bertanda, kolom catatan, status (ditinjau/direvisi/ditunda).
  4. *Kelengkapan* (sekolah): persentase hari terisi, tanpa daftar siswa.
  5. *Sisa organik dialihkan* (DLH/sekolah): berat dan tujuan.
- **Keadaan khusus:** kosong ("Belum ada catatan pekan ini"), galat input (pesan di bawah kolom, bahasa sederhana), offline (pita kuning di atas).
- **Aksesibilitas:** label teks pada semua ikon, dukungan pembaca layar, tidak bergantung pada warna saja.

## 8. Metrik keberhasilan (asumsi, uji coba 3 bulan)
| Metrik | Target | Cara ukur |
|---|---|---|
| Kelengkapan catatan | ≥80% hari makan | Jumlah catatan / hari makan |
| Penurunan sisa rata-rata kelas | ≥10% dari baseline 4 minggu | Rata-rata kg per kelas per hari |
| Waktu catat | ≤60 detik | Log waktu layar |
| Hidangan ditinjau setelah lewat ambang | ≥1 per SPPG | Catatan tindak lanjut |

## 9. Risiko dan mitigasi
| Risiko | Mitigasi |
|---|---|
| Timbangan tidak akurat | Kalibrasi mingguan, penanda lulus/gagal |
| Beban guru | Formulir ≤60 detik, piket siswa bergilir |
| Data dipakai sebagai peringkat | Tidak ada peringkat di UI; akses per peran |
| Sinyal buruk | Offline-first |
| Penolakan sekolah/SPPG | Uji coba sukarela, penjelasan manfaat data menu |

## 10. Rencana rilis
| Bulan | Kegiatan |
|---|---|
| 1 | Izin SPPG dan sekolah, prototipe formulir catat (bisa awalnya formulir daring biasa), pelatihan piket |
| 2 | Baseline 4 minggu tanpa intervensi |
| 3–5 | Platform berjalan di 3 sekolah, rekap mingguan, revisi menu |
| 6 | Evaluasi dan laporan |
| 7–12 | Perluasan bertahap bila hasil baik |

## 11. Pertanyaan terbuka
- Apakah SPPG di Kota Bengkulu bersedia memberi jadwal menu dalam format digital?
- Siapa pemilik data dan penyimpan server (SPPG, sekolah, atau perguruan tinggi)? Perlu kesepakatan tertulis.
- Apakah BGN menyediakan antarmuka resmi untuk Stop Boros Pangan sehingga data bisa dikirim otomatis?
- Nama platform: "TIMBANG" dipakai untuk produk dan esai. Jika yang dimaksud "Jeda" adalah nama lain di desain Canva Anda, beri tahu nama pengganti yang diinginkan.
