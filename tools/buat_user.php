<?php
// Pemakaian: php tools/buat_user.php <username> "<Nama Lengkap>"
// Kata sandi dibaca dari prompt (atau variabel lingkungan KATA_SANDI), tidak disimpan di berkas apa pun.
require __DIR__ . '/../lib/core.php';
if (PHP_SAPI !== 'cli') { exit("Hanya untuk CLI.\n"); }
[$_, $u, $nama] = $argv + [null, null, null];
if (!$u || !$nama) exit("Pemakaian: php tools/buat_user.php <username> \"<Nama Lengkap>\"\n");
$p = getenv('KATA_SANDI') ?: (function () { echo 'Kata sandi: '; return trim((string)fgets(STDIN)); })();
if ($m = kata_sandi_lemah($p, $u)) exit("Ditolak: $m\n");
$st = db()->prepare('INSERT INTO pengguna (username, nama, password_hash) VALUES (?,?,?)
                     ON DUPLICATE KEY UPDATE nama = VALUES(nama), password_hash = VALUES(password_hash)');
$st->execute([$u, $nama, password_hash($p, PASSWORD_DEFAULT)]);
echo "Pengguna '$u' tersimpan.\n";
