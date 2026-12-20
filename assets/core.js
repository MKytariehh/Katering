const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const API = 'api';
const muat = {};   // fungsi pemuat data per tab
let sesudahMasuk = () => {};

async function api(metode, path, body) {
  const opsi = { method: metode, credentials: 'same-origin', headers: {} };
  if (metode !== 'GET') { opsi.headers['Content-Type'] = 'application/json'; opsi.body = JSON.stringify(body ?? {}); }
  let r, j = null;
  try { r = await fetch(API + path, opsi); } catch { throw new Error('Tidak bisa menghubungi server. Periksa koneksi.'); }
  try { j = await r.json(); } catch { /* bukan JSON */ }
  if (r.status === 401 && path !== '/login') { tampilLogin(); throw new Error(j?.pesan || 'Silakan masuk.'); }
  if (!r.ok) { const e = new Error(j?.pesan || 'Terjadi kesalahan.'); e.detail = j?.detail || {}; throw e; }
  return j;
}
function pesanGalat(e) {
  const d = Object.entries(e.detail || {}).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join('; ');
  return d ? `${e.message} (${d})` : e.message;
}
function toast(pesan, jenis = 'info') {
  const t = $('#toast'); t.textContent = pesan; t.dataset.jenis = jenis; t.hidden = false;
  clearTimeout(toast.id); toast.id = setTimeout(() => { t.hidden = true; }, 5000);
}
const rupiah = (n) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);

function tampilLogin() { $('#app').hidden = true; $('#masuk').hidden = false; $('#u').focus(); }
function selesaiMasuk(user) {
  $('#masuk').hidden = true; $('#app').hidden = false; $('#nama-user').textContent = user.nama;
  sesudahMasuk();
}
function bukaTab(nama) {
  $$('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === nama)));
  $$('[id^=tab-]').forEach((s) => { s.hidden = s.id !== 'tab-' + nama; });
  muat[nama]?.();
}
async function mulai(fnSesudahMasuk) {
  sesudahMasuk = fnSesudahMasuk;
  $$('[data-tab]').forEach((b) => b.addEventListener('click', () => bukaTab(b.dataset.tab)));
  $('#f-masuk').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    $('#galat-masuk').textContent = '';
    try { const { data } = await api('POST', '/login', { username: $('#u').value.trim(), password: $('#p').value }); $('#p').value = ''; selesaiMasuk(data); }
    catch (e) { $('#galat-masuk').textContent = e.message; }
  });
  $('#keluar').addEventListener('click', async () => { try { await api('POST', '/logout'); } catch {} tampilLogin(); });
  try { const { data } = await api('GET', '/me'); selesaiMasuk(data); } catch { tampilLogin(); }
}
