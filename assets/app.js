const KAT = { nasi_kotak: 'Nasi kotak', prasmanan: 'Prasmanan', kue: 'Kue' };
const STAT = { baru: 'Baru', dimasak: 'Dimasak', dikirim: 'Dikirim', batal: 'Batal' };
const SELANJUTNYA = { baru: ['dimasak', 'Mulai masak'], dimasak: ['dikirim', 'Tandai dikirim'] };
const chip = (a) => a.map((x) => `<span class="chip">${esc(x)}</span>`).join('');
let menus = [], disebut = [], menuEdit = null;
const tglPendek = (iso) => { const d = new Date(iso + 'T00:00'); return { h: d.getDate(), b: d.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' }), w: d.toLocaleDateString('id-ID', { weekday: 'long' }) }; };

/* ---------- Dapur ---------- */
muat.dapur = async () => {
  const { data } = await api('GET', '/pesanan/dapur');
  $('#daftar-dapur').innerHTML = data.length ? data.map((p) => {
    const t = tglPendek(p.tanggal_acara);
    const sisa = p.hari_lagi < 0 ? ['lewat', `Lewat ${-p.hari_lagi} hari`] : p.hari_lagi === 0 ? ['dekat', 'Hari ini'] : p.hari_lagi === 1 ? ['dekat', 'Besok'] : ['', `${p.hari_lagi} hari lagi`];
    const [nxt, label] = SELANJUTNYA[p.status];
    return `<li data-id="${p.id}">
      <div class="tgl"><b>${t.h}</b><span>${t.b}</span><em class="${sisa[0]}">${sisa[1]}</em></div>
      <div>
        <div class="judul">${esc(p.menu_nama)} · ${p.porsi} porsi <span class="lencana netral">${STAT[p.status]}</span></div>
        <div class="meta">${esc(t.w)} · ${esc(p.nama_pemesan)} · ${esc(p.hp_pemesan)}</div>
        <div class="meta">Antar ke: ${esc(p.alamat_antar)}</div>
        ${p.alergen.length ? `<div style="margin-top:.25rem">Mengandung: ${chip(p.alergen)}</div>` : ''}
        <div class="aksi" style="margin-top:.5rem"><button class="btn kecil" data-ke="${nxt}">${label}</button><button class="btn bahaya kecil" data-ke="batal">Batalkan</button></div>
      </div></li>`;
  }).join('') : '<li class="kosong">Tidak ada pesanan yang perlu dikerjakan.</li>';
};
$('#daftar-dapur').addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-ke]'); if (!b) return;
  if (b.dataset.ke === 'batal' && !confirm('Batalkan pesanan ini? Data tetap tersimpan di riwayat.')) return;
  try { await api('PATCH', `/pesanan/${b.closest('li').dataset.id}/status`, { status: b.dataset.ke }); await muat.dapur(); }
  catch (e) { toast(pesanGalat(e), 'galat'); muat.dapur(); }
});

/* ---------- Pesanan baru + AI ---------- */
const daftarMenuAktif = () => menus.filter((m) => m.aktif);
function isiPilihanMenu(pilih) {
  const sel = $('#menu');
  sel.innerHTML = '<option value="">Pilih menu…</option>' + daftarMenuAktif().map((m) => {
    const bentrok = m.alergen.filter((a) => disebut.includes(a));
    return `<option value="${m.id}">${esc(m.nama)} (${rupiah(m.harga_porsi)})${m.alergen.length ? ' · ' + m.alergen.join(', ') : ''}${bentrok.length ? ' ⚠ ' + bentrok.join(', ') : ''}</option>`;
  }).join('');
  if (pilih) sel.value = String(pilih);
  perbarui();
}
function perbarui() {
  const m = menus.find((x) => String(x.id) === $('#menu').value); const n = +$('#porsi').value;
  $('#total').textContent = m && n > 0 ? `Perkiraan total: ${rupiah(m.harga_porsi * n)}` : '';
  const bentrok = m ? m.alergen.filter((a) => disebut.includes(a)) : [];
  $('#peringatan-alergi').hidden = !bentrok.length;
  $('#peringatan-alergi').textContent = bentrok.length ? `Peringatan: menu ini mengandung ${bentrok.join(', ')}, yang disebut pelanggan.` : '';
}
muat.pesanan = async () => {
  $('#tgl').min = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const { data } = await api('GET', '/menu?aktif=1'); menus = data; isiPilihanMenu($('#menu').value);
};
$('#menu').addEventListener('change', perbarui); $('#porsi').addEventListener('input', perbarui);
$('#btn-ai').addEventListener('click', async () => {
  const cerita = $('#cerita').value.trim(); const btn = $('#btn-ai'); const info = $('#ai-info');
  if (cerita.length < 5) { toast('Tulis cerita acara terlebih dahulu.', 'galat'); return; }
  btn.disabled = true; btn.textContent = 'Mencari saran…'; info.hidden = true; $('#saran').innerHTML = '';
  try {
    const { data } = await api('POST', '/ai/saran-menu', { cerita });
    disebut = data.alergen_disebut || []; isiPilihanMenu($('#menu').value);
    info.hidden = false; info.className = data.ai_ok ? 'info' : 'info gagal';
    info.textContent = (disebut.length ? `Alergi terdeteksi: ${disebut.join(', ')}. ` : '') + data.pesan;
    if (data.ai_ok) {
      $('#saran').innerHTML = data.saran.map((s) => `<article><div><strong>${esc(s.menu.nama)}</strong> · ${rupiah(s.menu.harga_porsi)}<br><span class="petunjuk">${esc(s.alasan)}</span>
        ${s.menu.alergen.length ? '<br>' + chip(s.menu.alergen) : ''}</div><button class="btn sekunder kecil" type="button" data-pilih="${s.menu.id}">Pilih</button></article>`).join('');
    }
  } catch (e) { toast(pesanGalat(e), 'galat'); }
  finally { btn.disabled = false; btn.textContent = 'Sarankan menu dengan AI'; }
});
$('#saran').addEventListener('click', (ev) => { const b = ev.target.closest('[data-pilih]'); if (b) { $('#menu').value = b.dataset.pilih; perbarui(); $('#porsi').focus(); } });
$('#f-pesanan').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const m = menus.find((x) => String(x.id) === $('#menu').value);
  const bentrok = m ? m.alergen.filter((a) => disebut.includes(a)) : [];
  if (bentrok.length && !confirm(`Menu ini mengandung ${bentrok.join(', ')}, yang disebut pelanggan. Tetap simpan?`)) return;
  try {
    await api('POST', '/pesanan', { nama_pemesan: $('#nama').value, hp_pemesan: $('#hp').value, tanggal_acara: $('#tgl').value,
      menu_id: +$('#menu').value, porsi: +$('#porsi').value, alamat_antar: $('#alamat').value, cerita: $('#cerita').value.trim() || undefined });
    toast('Pesanan tersimpan.'); ev.target.reset(); disebut = []; $('#saran').innerHTML = ''; $('#ai-info').hidden = true; bukaTab('dapur');
  } catch (e) { toast(pesanGalat(e), 'galat'); }
});

/* ---------- Menu ---------- */
muat.menu = async () => {
  const { data } = await api('GET', '/menu'); menus = data;
  $('#tabel-menu').innerHTML = data.map((m) => `<tr class="${m.aktif ? '' : 'nonaktif'}">
    <td>${esc(m.nama)} ${m.aktif ? '' : '<span class="lencana netral">Nonaktif</span>'}</td><td>${KAT[m.kategori]}</td><td>${rupiah(m.harga_porsi)}</td>
    <td>${m.alergen.length ? chip(m.alergen) : '<span class="petunjuk">tidak ada</span>'}</td>
    <td style="white-space:nowrap"><button class="btn sekunder kecil" data-ubah="${m.id}">Ubah</button>
      <button class="btn ${m.aktif ? 'bahaya' : 'sekunder'} kecil" data-aktif="${m.id}" data-ke="${m.aktif ? 0 : 1}">${m.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button></td></tr>`).join('');
};
function formMenu(m) {
  menuEdit = m ? m.id : null; $('#j-menu').textContent = m ? 'Ubah menu' : 'Tambah menu';
  $('#m-nama').value = m?.nama ?? ''; $('#m-kat').value = m?.kategori ?? 'nasi_kotak'; $('#m-harga').value = m?.harga_porsi ?? '';
  $$('.cek-alergen input').forEach((c) => { c.checked = !!m?.alergen.includes(c.value); });
  $('#f-menu').hidden = false; $('#m-nama').focus();
}
$('#btn-menu-baru').addEventListener('click', () => formMenu(null));
$('#batal-menu').addEventListener('click', () => { $('#f-menu').hidden = true; });
$('#tabel-menu').addEventListener('click', async (ev) => {
  const u = ev.target.closest('[data-ubah]'), a = ev.target.closest('[data-aktif]');
  if (u) formMenu(menus.find((m) => m.id === +u.dataset.ubah));
  if (a) { try { await api('PATCH', `/menu/${a.dataset.aktif}/aktif`, { aktif: a.dataset.ke === '1' }); toast(a.dataset.ke === '1' ? 'Menu diaktifkan.' : 'Menu dinonaktifkan.'); muat.menu(); } catch (e) { toast(pesanGalat(e), 'galat'); } }
});
$('#f-menu').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const isi = { nama: $('#m-nama').value, kategori: $('#m-kat').value, harga_porsi: +$('#m-harga').value, alergen: $$('.cek-alergen input:checked').map((c) => c.value) };
  try { menuEdit ? await api('PUT', '/menu/' + menuEdit, isi) : await api('POST', '/menu', isi); toast('Menu tersimpan.'); $('#f-menu').hidden = true; muat.menu(); }
  catch (e) { toast(pesanGalat(e), 'galat'); }
});

/* ---------- Riwayat pelanggan ---------- */
$('#f-riwayat').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  try {
    const { data } = await api('GET', '/pelanggan/riwayat?hp=' + encodeURIComponent($('#r-hp').value));
    $('#tabel-riwayat').hidden = !data.pesanan.length; $('#kosong-riwayat').hidden = !!data.pesanan.length;
    $('#isi-riwayat').innerHTML = data.pesanan.map((p) => `<tr><td>${new Date(p.tanggal_acara + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</td>
      <td>${esc(p.menu_nama)}</td><td>${p.porsi}</td><td>${p.status === 'batal' ? 'Batal' : p.status === 'dikirim' ? 'Jadi (dikirim)' : STAT[p.status] + ' (belum selesai)'}</td></tr>`).join('');
  } catch (e) { toast(pesanGalat(e), 'galat'); }
});

mulai(() => bukaTab('dapur'));
