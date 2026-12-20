# Kasus 5: Katering

## A. Daftar kebutuhan (hasil keputusan akhir percakapan)

### Dibuat
| Kode | Kebutuhan |
|---|---|
| K1 | Daftar menu: nama, kategori (nasi kotak, prasmanan, kue), harga per porsi, bahan penyebab alergi (kacang, udang, telur, susu). |
| K2 | Menu **tidak dihapus**, hanya **dinonaktifkan** (keputusan akhir; "hapus saja" dibatalkan). Menu nonaktif tidak bisa dipesan, tetapi pesanan lama tetap terbaca. |
| K3 | Pesanan: nama pemesan, nomor HP, tanggal acara, menu, jumlah porsi, alamat antar. |
| K4 | Status pesanan: baru, dimasak, dikirim, batal. |
| K5 | Daftar kerja dapur **diurutkan menurut tanggal acara terdekat** (keputusan akhir; bukan urutan pesanan masuk). Pesanan dikirim atau batal tidak ditampilkan. |
| K6 | AI membaca cerita acara pelanggan dan menyarankan menu. **Hanya menu aktif**, dan **menu yang mengandung alergen yang disebut tidak boleh disarankan**. Petugas tetap bisa mengganti pilihan. |
| K7 | Jika AI gagal: tampil pesan, pesanan tetap bisa dicatat, menu dipilih manual. |
| K8 | Riwayat pelanggan berdasarkan nomor HP: tanggal, menu, jadi atau batal. |
| K9 | Hanya staf yang bisa masuk (nama pengguna + kata sandi). Pelanggan tidak punya akses. Kata sandi lemah (mis. `rendang`, `semur`) ditolak. |

### Tidak dibuat
- Hapus menu: diganti nonaktifkan (K2).
- Urutan dapur menurut waktu pesanan masuk: diganti tanggal acara (K5).
- Posting otomatis foto masakan ke Instagram: dibatalkan.
- Perhitungan gaji karyawan: dihitung manual, bukan bagian aplikasi.
- Akses pelanggan.

### Non-fungsional
Validasi di server; prepared statement; kata sandi di-hash; API key AI hanya di server; trigger database mencegah hapus menu/pesanan; harga disalin ke pesanan sehingga perubahan harga menu tidak mengubah pesanan lama. Deteksi alergen dilakukan juga lewat kata kunci di server (kacang, udang, telur, susu), sehingga tetap bekerja walau AI gagal. Pemeriksaan alergi oleh petugas tetap wajib (ada pengingat di layar).

## B. Daftar endpoint
Dasar alamat: `/api`. Sukses: `{"data": ...}`; galat: `{"pesan": "...", "detail": {...}}`. Permintaan POST/PUT/PATCH wajib `Content-Type: application/json`. Kecuali login, semua butuh sesi login.

| Metode | Alamat | Fungsi |
|---|---|---|
| POST | `/login` | Masuk |
| POST | `/logout` | Keluar |
| GET | `/me` | Pengguna yang sedang masuk |
| GET | `/menu?aktif=1` | Daftar menu (tanpa `aktif=1`: semua, termasuk nonaktif) |
| POST | `/menu` | Tambah menu |
| PUT | `/menu/{id}` | Ubah menu |
| PATCH | `/menu/{id}/aktif` | Aktifkan atau nonaktifkan menu |
| POST | `/ai/saran-menu` | AI: saran menu dari cerita acara |
| POST | `/pesanan` | Catat pesanan |
| GET | `/pesanan/dapur` | Daftar kerja dapur (baru/dimasak, tanggal acara terdekat dulu) |
| PATCH | `/pesanan/{id}/status` | Ubah status pesanan |
| GET | `/pelanggan/riwayat?hp=` | Riwayat pesanan berdasarkan nomor HP |

### Contoh
**POST /menu**
```json
{"nama":"Kue Bolu","kategori":"kue","harga_porsi":12000,"alergen":["telur"]}
→ 201 {"data":{"id":10,"nama":"Kue Bolu","kategori":"kue","harga_porsi":12000,"alergen":["telur"],"aktif":true}}
→ 409 {"pesan":"Nama menu sudah ada.","detail":{"nama":"Sudah dipakai."}}
→ 422 {"pesan":"Data belum valid. ...","detail":{"alergen":"Pilihan alergen: kacang, udang, telur, susu."}}
```
**PATCH /menu/10/aktif**
```json
{"aktif":false} → 200 {"data":{"id":10,"aktif":false, "...":"..."}}
```
**POST /ai/saran-menu**
```json
{"cerita":"Kak, acara arisan ibu-ibu 20 orang. Ada yang alergi udang. Enaknya menu apa ya?"}
→ {"data":{"ai_ok":true,"alergen_disebut":["udang"],
     "saran":[{"menu":{"id":4,"nama":"Prasmanan Gado-gado","kategori":"prasmanan","harga_porsi":30000,"alergen":["kacang"],"aktif":true},"alasan":"..."}],
     "pesan":"Saran dari AI. Petugas tetap wajib memeriksa alergi sebelum menyimpan pesanan."}}
→ (AI gagal) {"data":{"ai_ok":false,"alergen_disebut":["udang"],"pesan":"AI sedang tidak bisa dipakai. Pilih menu sendiri; pesanan tetap bisa dicatat."}}
```
Pemeriksaan keluaran AI di server: menu yang dikirim ke AI sudah difilter (aktif dan bebas alergen yang disebut); saran dari AI hanya diterima bila `menu_id`-nya ada di daftar layak tersebut, maksimal 3, tanpa duplikat. Alergen tambahan yang dilaporkan AI ikut menyaring saran.

**POST /pesanan**
```json
{"nama_pemesan":"Bu Rani","hp_pemesan":"+62 812-9999-0000","tanggal_acara":"2027-02-20","menu_id":1,"porsi":20,
 "alamat_antar":"Jl. Melati No. 5, Bandar Lampung","cerita":"arisan, alergi udang"}
→ 201 {"data":{"id":1,"hp_pemesan":"081299990000","status":"baru","harga_porsi":28000, "...":"..."}}
→ 409 {"pesan":"Menu ini sudah dinonaktifkan dan tidak bisa dipesan.","detail":{"menu_id":"Menu nonaktif."}}
→ 422 {"detail":{"tanggal_acara":"Tanggal acara tidak boleh di masa lalu."}}
```
**GET /pesanan/dapur**
```json
→ {"data":[{"id":2,"tanggal_acara":"2027-01-05","menu_nama":"Nasi Kotak Rendang","porsi":20,"status":"baru","alergen":[],"hari_lagi":16, "...":"..."},
           {"id":1,"tanggal_acara":"2027-02-20", "...":"..."}]}
```
**PATCH /pesanan/2/status**
```json
{"status":"dimasak"} → 200
{"status":"dikirim"} (dari baru) → 409 {"pesan":"Status tidak bisa berubah dari baru ke dikirim.","detail":{}}
```
Alur: baru → dimasak → dikirim; baru/dimasak → batal.

**GET /pelanggan/riwayat?hp=0812-9999-0000**
```json
→ {"data":{"hp":"081299990000","pesanan":[{"id":1,"tanggal_acara":"2027-02-20","menu_nama":"Nasi Kotak Ayam Bakar","porsi":20,"status":"baru"},
                                           {"id":3,"tanggal_acara":"2027-01-25","menu_nama":"Prasmanan Gado-gado","porsi":20,"status":"batal"}]}}
```
