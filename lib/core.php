<?php
declare(strict_types=1);
date_default_timezone_set('Asia/Jakarta');

/* ---------- Konfigurasi (config.local.php, tidak ikut dikumpulkan) ---------- */
function cfg(string $k, $default = null) {
    static $c = null;
    if ($c === null) { $f = __DIR__ . '/../config.local.php'; $c = is_file($f) ? (require $f) : []; }
    return $c[$k] ?? (getenv(strtoupper($k)) ?: $default);
}

/* ---------- Basis data ---------- */
function db(): PDO {
    static $p = null;
    if ($p === null) {
        $p = new PDO(
            'mysql:host=' . cfg('db_host', '127.0.0.1') . ';dbname=' . cfg('db_name') . ';charset=utf8mb4',
            cfg('db_user', 'root'), cfg('db_pass', ''),
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
             PDO::ATTR_EMULATE_PREPARES => false,
             PDO::MYSQL_ATTR_INIT_COMMAND => "SET time_zone = '" . date('P') . "'"]
        );
    }
    return $p;
}

/* ---------- Respons & galat ---------- */
class HttpError extends Exception {
    public function __construct(public int $status, string $msg, public array $detail = []) { parent::__construct($msg); }
}
function gagal(int $status, string $pesan, array $detail = []): never { throw new HttpError($status, $pesan, $detail); }
function out($data, int $status = 200): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['data' => $data], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function body(): array {
    $raw = file_get_contents('php://input');
    if ($raw === '' || $raw === false) return [];
    $j = json_decode($raw, true);
    if (!is_array($j)) gagal(400, 'Isi permintaan harus berupa JSON yang valid.');
    return $j;
}

/* ---------- Router ---------- */
// $routes: [metode, pola, fungsi, perlu_login]. Pola: /hewan/{id}
function run(array $routes, string $sessionName): void {
    set_exception_handler(function (Throwable $e) {
        if ($e instanceof HttpError) {
            http_response_code($e->status);
            header('Content-Type: application/json; charset=utf-8');
            echo json_encode(['pesan' => $e->getMessage(), 'detail' => (object)$e->detail], JSON_UNESCAPED_UNICODE);
            return;
        }
        error_log('[API] ' . get_class($e) . ': ' . $e->getMessage());
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['pesan' => 'Terjadi kesalahan di server. Coba lagi.', 'detail' => (object)[]], JSON_UNESCAPED_UNICODE);
    });
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: no-store');

    session_name($sessionName);
    session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS'])]);
    session_start();

    $metode = $_SERVER['REQUEST_METHOD'];
    // Perlindungan CSRF dasar: permintaan yang mengubah data wajib JSON (tidak bisa dikirim form lintas situs).
    if ($metode !== 'GET' && stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) {
        gagal(415, 'Content-Type harus application/json.');
    }
    $uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/';
    $base = rtrim(dirname($_SERVER['SCRIPT_NAME']), '/');
    $path = '/' . trim(preg_replace('#^' . preg_quote($base, '#') . '(/index\.php)?#', '', $uri), '/');

    $adaPath = false;
    foreach ($routes as [$m, $pola, $fn, $login]) {
        $re = '#^' . preg_replace('#\{(\w+)\}#', '(?P<$1>[0-9]+)', $pola) . '$#';
        if (!preg_match($re, $path, $mm)) continue;
        $adaPath = true;
        if ($m !== $metode) continue;
        if ($login) perlu_login();
        $params = array_filter($mm, 'is_string', ARRAY_FILTER_USE_KEY);
        $fn(array_map('intval', $params));
        return;
    }
    gagal($adaPath ? 405 : 404, $adaPath ? 'Metode tidak diizinkan.' : 'Endpoint tidak ditemukan.');
}

/* ---------- Login ---------- */
function perlu_login(): array {
    if (empty($_SESSION['uid'])) gagal(401, 'Silakan masuk terlebih dahulu.');
    return ['id' => $_SESSION['uid'], 'nama' => $_SESSION['nama'], 'username' => $_SESSION['username']];
}
function aksi_login(): never {
    $d = body();
    $u = trim((string)($d['username'] ?? ''));
    $p = (string)($d['password'] ?? '');
    if ($u === '' || $p === '') gagal(422, 'Isi nama pengguna dan kata sandi.');
    // Batasi percobaan: 5 gagal berturut-turut -> tunggu 5 menit.
    $g = $_SESSION['gagal'] ?? ['n' => 0, 't' => 0];
    if ($g['n'] >= 5 && time() - $g['t'] < 300) gagal(429, 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.');
    $st = db()->prepare('SELECT id, username, nama, password_hash FROM pengguna WHERE username = ?');
    $st->execute([$u]);
    $row = $st->fetch();
    $hash = $row['password_hash'] ?? '$2y$10$usesomesillystringforsaltOwXz8eJ1mQ3o8mY0m4mXnG1k5x5uS'; // waktu tetap
    if (!password_verify($p, $hash) || !$row) {
        $_SESSION['gagal'] = ['n' => $g['n'] + 1, 't' => time()];
        gagal(401, 'Nama pengguna atau kata sandi salah.');
    }
    session_regenerate_id(true);
    $_SESSION = ['uid' => (int)$row['id'], 'nama' => $row['nama'], 'username' => $row['username']];
    out(['id' => (int)$row['id'], 'nama' => $row['nama'], 'username' => $row['username']]);
}
function aksi_logout(): never {
    $_SESSION = [];
    session_destroy();
    out(['keluar' => true]);
}
function aksi_me(): never { out(perlu_login()); }

// Kata sandi lemah (mis. "klinik123", "rendang", "semur") ditolak.
function kata_sandi_lemah(string $p, string $username = ''): ?string {
    if (mb_strlen($p) < 8) return 'Kata sandi minimal 8 karakter.';
    if (!preg_match('/[A-Za-z]/', $p) || !preg_match('/[0-9]/', $p)) return 'Kata sandi harus memuat huruf dan angka.';
    $lc = strtolower($p);
    foreach (['klinik123', 'katering123', 'password', 'rendang', 'semur', '12345678', 'qwerty', 'admin123', 'wifi'] as $b) {
        if (str_contains($lc, $b)) return "Kata sandi terlalu mudah ditebak (mengandung \"$b\").";
    }
    if ($username !== '' && str_contains($lc, strtolower($username))) return 'Kata sandi tidak boleh memuat nama pengguna.';
    return null;
}

/* ---------- Validasi ---------- */
function v_str(array $d, string $k, int $min, int $max, array &$err, bool $wajib = true): ?string {
    $v = $d[$k] ?? null;
    if ($v === null || $v === '') { if ($wajib) $err[$k] = 'Wajib diisi.'; return null; }
    if (!is_string($v)) { $err[$k] = 'Harus berupa teks.'; return null; }
    $v = trim(preg_replace('/\s+/u', ' ', $v) ?? '');
    if ($k === 'keluhan' || $k === 'cerita' || $k === 'alamat_antar') $v = trim((string)$d[$k]); // boleh multi-baris
    $n = mb_strlen($v);
    if ($n < $min || $n > $max) { $err[$k] = "Panjang {$min}–{$max} karakter."; return null; }
    return $v;
}
function v_enum(array $d, string $k, array $opsi, array &$err, bool $wajib = true): ?string {
    $v = $d[$k] ?? null;
    if ($v === null || $v === '') { if ($wajib) $err[$k] = 'Wajib dipilih.'; return null; }
    if (!is_string($v) || !in_array($v, $opsi, true)) { $err[$k] = 'Pilihan tidak valid.'; return null; }
    return $v;
}
function v_int(array $d, string $k, int $min, int $max, array &$err): ?int {
    $v = $d[$k] ?? null;
    if (!is_int($v) && !(is_string($v) && preg_match('/^\d+$/', $v))) { $err[$k] = 'Harus berupa angka bulat.'; return null; }
    $v = (int)$v;
    if ($v < $min || $v > $max) { $err[$k] = "Harus antara {$min} dan {$max}."; return null; }
    return $v;
}
function norm_hp(string $s): ?string {          // 0812..., +62812..., 62812... -> 0812...
    $x = preg_replace('/\D/', '', $s) ?? '';
    if (str_starts_with($x, '62')) $x = '0' . substr($x, 2);
    return preg_match('/^0\d{8,13}$/', $x) ? $x : null;
}
function v_hp(array $d, string $k, array &$err): ?string {
    $v = $d[$k] ?? '';
    $h = is_string($v) ? norm_hp($v) : null;
    if ($h === null) $err[$k] = 'Nomor HP tidak valid (contoh 081234567890).';
    return $h;
}
function cek(array $err): void { if ($err) gagal(422, 'Data belum valid. Periksa isian yang ditandai.', $err); }

/* ---------- AI via OmniRoute (hanya di server; key tidak pernah ke browser) ---------- */
function ai_chat(array $messages, int $timeout = 20): string {
    $key = cfg('ai_key'); $model = cfg('ai_model');
    if (!$key || !$model) throw new RuntimeException('AI belum dikonfigurasi.');
    $ch = curl_init(cfg('ai_url', 'https://omni.ib-center.com/v1/chat/completions'));
    curl_setopt_array($ch, [
        CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => $timeout,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $key],
        CURLOPT_POSTFIELDS => json_encode(['model' => $model, 'messages' => $messages, 'temperature' => 0.2, 'max_tokens' => 500]),
    ]);
    $res = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    if ($res === false) throw new RuntimeException('AI tidak terjangkau/lambat: ' . $err);
    if ($code !== 200) throw new RuntimeException("AI membalas HTTP $code");
    $j = json_decode($res, true);
    $t = $j['choices'][0]['message']['content'] ?? null;
    if (!is_string($t) || $t === '') throw new RuntimeException('Balasan AI kosong.');
    return $t;
}
function ai_json(string $teks): array {
    $teks = preg_replace('#<think>.*?</think>#s', '', $teks) ?? $teks;
    if (!preg_match('/\{.*\}/s', $teks, $m)) throw new RuntimeException('Balasan AI bukan JSON.');
    $j = json_decode($m[0], true);
    if (!is_array($j)) throw new RuntimeException('JSON AI tidak valid.');
    return $j;
}
