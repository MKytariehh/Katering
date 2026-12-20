-- Kasus 5: Katering
CREATE DATABASE IF NOT EXISTS katering CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE katering;

CREATE TABLE pengguna (            -- staf katering saja; pelanggan tidak punya akun
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(40) NOT NULL UNIQUE,
  nama VARCHAR(80) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  dibuat_pada DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE menu (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(100) NOT NULL UNIQUE,
  kategori ENUM('nasi_kotak','prasmanan','kue') NOT NULL,
  harga_porsi INT UNSIGNED NOT NULL,
  alergen SET('kacang','udang','telur','susu') NOT NULL DEFAULT '',
  aktif TINYINT(1) NOT NULL DEFAULT 1,        -- menu tidak dihapus, hanya dinonaktifkan
  dibuat_pada DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE pesanan (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama_pemesan VARCHAR(100) NOT NULL,
  hp_pemesan VARCHAR(15) NOT NULL,            -- ternormalisasi: 08xxxxxxxx
  tanggal_acara DATE NOT NULL,
  menu_id INT UNSIGNED NOT NULL,
  porsi INT UNSIGNED NOT NULL,
  harga_porsi INT UNSIGNED NOT NULL,          -- salinan harga saat dipesan
  alamat_antar TEXT NOT NULL,
  cerita_acara TEXT NULL,                     -- teks yang dipakai untuk saran AI (opsional)
  status ENUM('baru','dimasak','dikirim','batal') NOT NULL DEFAULT 'baru',
  dibuat_oleh INT UNSIGNED NOT NULL,
  dibuat_pada DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diubah_pada DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_pes_menu FOREIGN KEY (menu_id) REFERENCES menu(id) ON DELETE RESTRICT,
  CONSTRAINT fk_pes_user FOREIGN KEY (dibuat_oleh) REFERENCES pengguna(id) ON DELETE RESTRICT,
  INDEX idx_dapur (status, tanggal_acara),
  INDEX idx_hp (hp_pemesan)
) ENGINE=InnoDB;

DELIMITER $$
CREATE TRIGGER menu_cegah_hapus BEFORE DELETE ON menu FOR EACH ROW
BEGIN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Menu tidak boleh dihapus. Nonaktifkan saja.'; END$$
CREATE TRIGGER pesanan_cegah_hapus BEFORE DELETE ON pesanan FOR EACH ROW
BEGIN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Pesanan tidak boleh dihapus. Tandai batal.'; END$$
DELIMITER ;

INSERT INTO menu (nama, kategori, harga_porsi, alergen, aktif) VALUES
 ('Nasi Kotak Ayam Bakar','nasi_kotak',28000,'',1),
 ('Nasi Kotak Rendang','nasi_kotak',35000,'',1),
 ('Nasi Kotak Udang Saus Padang','nasi_kotak',38000,'udang',1),
 ('Prasmanan Gado-gado','prasmanan',30000,'kacang',1),
 ('Prasmanan Soto Betawi','prasmanan',32000,'susu',1),
 ('Prasmanan Semur Daging','prasmanan',34000,'telur',1),
 ('Kue Lapis Legit','kue',15000,'telur,susu',1),
 ('Kue Nastar','kue',9000,'telur,susu',1),
 ('Nasi Kotak Ikan Goreng (lama)','nasi_kotak',25000,'',0);
