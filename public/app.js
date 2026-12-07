const app = document.querySelector('#app');
const notice = document.querySelector('#notice');
const K = 'timbang.';
const fromStorage = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(K + key)) ?? fallback; } catch { return fallback; }
};
const store = (key, value) => localStorage.setItem(K + key, JSON.stringify(value));
const roles = { guru: 'Wali kelas', sppg: 'Operator SPPG', admin: 'Admin sekolah', dlh: 'DLH', peneliti: 'Peneliti' };
const rolePages = {
  guru: ['catat', 'organik', 'kalibrasi'],
  sppg: ['rekap', 'menu'],
  admin: ['lengkap', 'organik', 'kalibrasi'],
  dlh: ['organik'],
  peneliti: ['rekap', 'lengkap']
};
const pages = {
  catat: ['Catat hari ini', 'Catat', 'scale'],
  rekap: ['Rekap pekan', 'Rekap', 'chart'],
  menu: ['Tindak lanjut menu', 'Menu', 'list'],
  lengkap: ['Kelengkapan catatan', 'Kelengkapan', 'check'],
  organik: ['Pengalihan sisa organik', 'Organik', 'leaf'],
  kalibrasi: ['Kalibrasi timbangan', 'Kalibrasi', 'settings']
};
const paths = {
  scale: '<path d="M4 10h16l2 10H2zM3 5h18l-3 4H6z"/><path d="M10 15h4"/>',
  chart: '<path d="M3 3v18h18M8 16v-4m5 4V8m5 8V5"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  check: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m7 12 3 3 6-6"/>',
  leaf: '<path d="M20 4c0 9-3 15-10 15a5 5 0 0 1-5-5C5 7 12 5 20 4ZM4 21l9-9"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="white"/><circle cx="15" cy="17" r="2" fill="white"/>',
  school: '<path d="m3 10 9-6 9 6v10H3zM9 20v-6h6v6"/>',
  exit: '<path d="M10 4H4v16h6m3-12 4 4-4 4m-5-4h12"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  device: '<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 9h6v6H9zM9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>'
};
const icon = name => '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[name] + '</svg>';
const e = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const logo = '<span class="brand"><img src="/logo.webp" width="150" alt="TIMBANG"></span>';
const dayFmt = new Intl.DateTimeFormat('id-ID', { dateStyle: 'full', timeZone: 'UTC' });
const shortFmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const decimal = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const pretty = date => dayFmt.format(new Date(date + 'T00:00:00Z'));
const short = date => shortFmt.format(new Date(date + 'T00:00:00Z'));
const kg = number => decimal.format(number) + ' kg';
const shift = (date, days) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
const weekday = date => new Date(date + 'T00:00:00Z').getUTCDay();
const monday = date => shift(date, -(weekday(date) + 6) % 7);
const localToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', dateStyle: 'short' }).format(new Date());
const options = (values, selected) => values.map(value => '<option' + (value === selected ? ' selected' : '') + '>' + e(value) + '</option>').join('');
const status = (label, style = '') => '<span class="status ' + style + '">' + e(label) + '</span>';
const network = () => navigator.onLine ? status('Terhubung') : status('Luring', 'offline');
const button = (label, style = 'primary', attrs = '') => '<button class="btn ' + style + '" ' + attrs + '>' + label + '</button>';
const panelTitle = (title, text = '') => '<div class="panel-title"><h2>' + title + '</h2>' + (text ? '<p>' + text + '</p>' : '') + '</div>';
const stat = (label, value, accent = false) => '<div><strong' + (accent ? ' class="accent"' : '') + '>' + e(value) + '</strong><span>' + e(label) + '</span></div>';
const parseKg = value => /^\d+(?:[,.]\d{1,3})?$/.test(value.trim()) ? Number(value.trim().replace(',', '.')) : NaN;
const errorLine = '<p class="message" role="alert"></p>';
let config = { demo: false, roles };
let state;
let view = '';
let week = '';
let flash;
let readingList = [];
let syncing = false;
let signingOut = false;
let draft = { date: localToday(), className: '', dish: '', weight: '', source: 'manual' };

const queueKey = () => 'pending.' + state.user.code + '.' + state.user.role;
const pending = () => state ? fromStorage(queueKey(), []) : [];
const menuFor = date => state.menus[weekday(date) - 1] || [];
function toast(message) {
  notice.textContent = message;
  clearTimeout(flash);
  flash = setTimeout(() => { notice.textContent = ''; }, 6500);
}
async function api(url, body) {
  const response = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  const data = await response.json();
  if (!response.ok) throw Object.assign(Error(data.error), { status: response.status });
  return data;
}
async function refresh() {
  const next = await api('/api/state');
  state = next;
  store('snapshot', state);
}
function currentDate() { return localToday() > state.today ? localToday() : state.today; }
function showLogin() {
  document.title = 'Masuk | TIMBANG';
  app.innerHTML = '<div class="auth"><section class="auth-hero"><span class="auth-mark">' + icon('scale') + '</span><div><h1>Catat sisa makan di sekolah.</h1><p>Data per kelas dan per hidangan membantu sekolah dan SPPG meninjau menu Makan Bergizi Gratis.</p></div></section>' +
    '<main id="content" class="auth-main" tabindex="-1">' + logo + '<h2>Masuk ke TIMBANG</h2><p class="muted">Gunakan kode sekolah dan PIN sesuai peran.</p><form id="login" class="fields">' +
    '<label>Kode sekolah<input name="code" autocomplete="organization" autocapitalize="characters" maxlength="32" required></label>' +
    '<label>Peran<select name="role">' + Object.entries(roles).map(([key, value]) => '<option value="' + key + '">' + value + '</option>').join('') + '</select></label>' +
    '<label>PIN<input name="pin" type="password" inputmode="numeric" autocomplete="current-password" pattern="[0-9]{6,12}" minlength="6" maxlength="12" required></label>' + errorLine +
    button('Masuk') + '</form>' + (config.demo ? '<div class="demo">' + button('Isi akun demo', 'secondary full', 'type="button" id="demo"') + '</div>' : '') + '</main></div>';
  const form = document.querySelector('#login');
  document.querySelector('#demo')?.addEventListener('click', () => {
    form.elements.code.value = 'BKL01';
    form.elements.pin.value = String(111111 * (Object.keys(roles).indexOf(form.elements.role.value) + 1));
    form.querySelector('[type="password"]').focus();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    await submit(form, async () => {
      if (fromStorage('logoutPending', false)) {
        await api('/api/logout', {});
        localStorage.removeItem(K + 'logoutPending');
      }
      await api('/api/login', Object.fromEntries(new FormData(form)));
      await refresh();
      openWorkspace();
      sync();
    });
  });
}
function openWorkspace() {
  const list = rolePages[state.user.role];
  view = list.includes(location.hash.slice(1)) ? location.hash.slice(1) : list[0];
  draft = { date: currentDate(), className: state.classes[0], dish: '', weight: '', source: 'manual' };
  week = monday(currentDate());
  const lastWeek = shift(week, -7);
  if (!state.records.some(record => record.date >= week) && state.records.some(record => record.date >= lastWeek)) week = lastWeek;
  render();
}
function navigation(mobile) {
  return '<nav aria-label="Menu utama" class="nav ' + (mobile ? 'mobile-nav' : '') + '">' + rolePages[state.user.role].map(id =>
    '<button data-page="' + id + '"' + (id === view ? ' aria-current="page"' : '') + '>' + icon(pages[id][2]) + '<span>' + pages[id][mobile ? 1 : 0] + '</span></button>'
  ).join('') + '</nav>';
}
function render() {
  const user = state.user;
  document.title = pages[view][0] + ' | TIMBANG';
  app.innerHTML = '<div class="workspace"><aside class="rail">' + logo +
    '<div class="school">' + icon('school') + '<div><strong>' + e(user.school) + '</strong><small>' + e(user.title) + '</small></div></div><div class="rail-section">Ruang kerja</div>' + navigation(false) +
    '<button class="logout" data-logout>' + icon('exit') + ' Keluar</button></aside><div class="page"><header class="topline"><p>' + icon('calendar') + ' ' + pretty(currentDate()) + '</p>' + network() + '</header>' +
    '<header class="mobile-bar">' + logo + network() + button(icon('exit') + '<span class="sr-only">Keluar</span>', 'secondary', 'data-logout') + '</header>' +
    '<main id="content" class="container" tabindex="-1">' + (!navigator.onLine || pending().length ? '<div class="notice" role="status">' + (!navigator.onLine ? 'Koneksi terputus. ' : '') +
      (pending().length ? pending().length + ' catatan menunggu sinkronisasi.' : state.user.role === 'guru' ? 'Catatan berat bisa disimpan di perangkat.' : 'Perubahan memerlukan koneksi.') + '</div>' : '') +
    ({ catat: recordPage, rekap: reportPage, menu: reviewPage, lengkap: completePage, organik: organicPage, kalibrasi: calibrationPage }[view])() +
    '</main>' + navigation(true) + '</div></div>';
  document.querySelectorAll('[data-page]').forEach(item => item.onclick = () => {
    if (view === item.dataset.page) return;
    location.hash = item.dataset.page;
  });
  document.querySelectorAll('[data-logout]').forEach(item => item.onclick = logout);
  ({ catat: bindRecord, rekap: bindReport, menu: bindReview, lengkap: bindComplete, organik: bindOrganic, kalibrasi: bindCalibration }[view])();
}
const heading = (description, toolbar = '') => '<header class="page-head"><div><h1>' + pages[view][0] + '</h1><p>' + description + '</p></div>' + toolbar + '</header>';
function recordPage() {
  const menu = menuFor(draft.date);
  if (!menu.some(item => item.name === draft.dish)) draft.dish = menu[0]?.name || '';
  const records = new Map(state.records.filter(entry => entry.date === draft.date && entry.class === draft.className).map(entry => [entry.dish, entry]));
  pending().filter(entry => entry.date === draft.date && entry.class === draft.className).forEach(entry => records.set(entry.dish, entry));
  return heading('Timbang sisa makanan, lalu simpan berat per kelas dan hidangan.') +
    '<div class="layout"><section class="panel panel-pad">' + panelTitle('Formulir penimbangan', 'Satu catatan untuk setiap hidangan.') +
    '<form id="record" class="fields"><div class="split"><label>Kelas<select name="className">' + options(state.classes, draft.className) +
    '</select></label><label>Tanggal<input name="date" type="date" value="' + e(draft.date) + '" max="' + currentDate() + '" required></label></div>' +
    '<label>Hidangan<select name="dish"' + (!menu.length ? ' disabled' : '') + '>' + (menu.length ? options(menu.map(item => item.name), draft.dish) : '<option>Tidak ada menu</option>') + '</select></label>' +
    '<label>Berat sisa<div class="weight"><input name="weight" inputmode="decimal" placeholder="0,00" value="' + e(draft.weight) + '" maxlength="7" aria-describedby="weight-help" required><span aria-hidden="true">kg</span></div></label>' +
    '<p class="subtle" id="weight-help">0–15 kg per hidangan. ' + (draft.source === 'iot' ? 'Berat diambil dari timbangan.' : 'Masukkan 0 jika tidak ada sisa.') + '</p>' +
    button(icon('device') + ' Ambil dari timbangan', 'secondary', 'type="button" id="read-scale"') +
    '<div id="scale-result"></div>' + errorLine + button('Simpan catatan', 'primary full', !menu.length ? 'disabled' : '') + '</form></section>' +
    '<div class="stack"><section class="dark-panel">' + icon('school') + '<h2>' + e(state.user.school) + '</h2><p>' + pretty(draft.date) + '</p></section>' +
    '<section class="panel panel-pad">' + panelTitle('Menu kelas ' + e(draft.className), menu.length ? records.size + ' dari ' + menu.length + ' hidangan tercatat' : 'Tidak ada jadwal MBG untuk tanggal ini.') +
    '<ul class="list">' + menu.map(item => { const row = records.get(item.name); return '<li><span>' + e(item.name) + '<small>Porsi acuan ' + kg(item.portion) + '</small></span><b>' + (row ? kg(row.kg) : 'Belum dicatat') + '</b></li>'; }).join('') + '</ul></section></div></div>';
}
function bindRecord() {
  const form = document.querySelector('#record');
  const set = target => { draft[target.name] = target.value; };
  form.onchange = event => {
    const { target } = event;
    if (target.name === 'weight') return;
    if (target.name === 'date' && !target.validity.valid) return;
    set(target);
    draft.weight = '';
    draft.source = 'manual';
    render();
    document.querySelector('#record').elements[target.name].focus();
  };
  form.elements.weight.oninput = event => {
    set(event.target);
    draft.source = 'manual';
  };
  form.querySelector('#read-scale').onclick = async event => {
    const control = event.currentTarget;
    const result = document.querySelector('#scale-result');
    result.innerHTML = '<p class="subtle" role="status">Mencari pembacaan timbangan…</p>';
    control.disabled = true;
    try {
      if (!navigator.onLine) throw Error('Hubungkan perangkat ke internet untuk mengambil berat.');
      readingList = (await api('/api/iot/latest')).readings;
      if (!readingList.length) throw Error('Belum ada pembacaan stabil dalam dua menit terakhir. Coba timbang lagi.');
      result.innerHTML = '<label>Pilih pembacaan<select id="reading">' + readingList.map((reading, i) => '<option value="' + i + '">' + e(reading.device) + ' · ' + kg(reading.kg) + '</option>').join('') + '</select></label>' +
        button('Gunakan berat ini', 'secondary full', 'type="button" id="apply-reading"');
      result.querySelector('#apply-reading').onclick = () => {
        draft.weight = String(readingList[Number(result.querySelector('#reading').value)].kg).replace('.', ',');
        draft.source = 'iot';
        render();
        document.querySelector('#record').elements.weight.focus({ preventScroll: true });
      };
    } catch (error) {
      result.innerHTML = '<p class="message" role="alert">' + e(error.message) + '</p>';
    } finally { control.disabled = false; }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    await submit(form, async () => {
      const weight = parseKg(form.elements.weight.value);
      if (!Number.isFinite(weight) || weight > 15) throw Error('Masukkan berat antara 0 dan 15 kg.');
      const row = { id: crypto.randomUUID(), date: draft.date, class: draft.className, dish: draft.dish, kg: weight, edited: Date.now(), source: draft.source };
      store(queueKey(), [...pending(), row]);
      draft.weight = '';
      draft.source = 'manual';
      render();
      toast('Catatan tersimpan di perangkat.');
      await sync();
    });
  };
}
async function submit(form, action) {
  const error = form.querySelector('.message');
  const control = form.querySelector('button:not([type]), button[type="submit"]');
  error.textContent = '';
  control.disabled = true;
  try { await action(); } catch (failure) {
    error.textContent = failure.status ? failure.message : (!navigator.onLine ? 'Koneksi terputus. Coba lagi saat terhubung.' : failure.message || 'Terjadi gangguan. Coba lagi.');
  } finally { control.disabled = false; }
}
async function sync() {
  if (syncing || signingOut || !navigator.onLine || !state || !pending().length) return;
  syncing = true;
  let sent = 0;
  let conflicts = 0;
  try {
    while (!signingOut && state && pending().length) {
      const [row] = pending();
      const result = await api('/api/waste', row);
      if (result.accepted) {
        const portion = menuFor(row.date).find(item => item.name === row.dish)?.portion;
        state.records = state.records.filter(entry => entry.date !== row.date || entry.class !== row.class || entry.dish !== row.dish);
        state.records.push({ date: row.date, class: row.class, dish: row.dish, kg: row.kg, source: row.source, portion });
        store('snapshot', state);
        sent++;
      } else conflicts++;
      store(queueKey(), pending().filter(item => item.id !== row.id));
    }
    if (!signingOut && state) await refresh();
    if (!signingOut && state && view === 'catat') render();
    if (conflicts) toast('Catatan yang lebih baru sudah tersimpan di server.');
    else if (sent) toast(sent + ' catatan berhasil dikirim.');
  } catch (error) {
    toast(error.status === 401 ? 'Sesi berakhir. Masuk lagi dengan peran yang sama untuk mengirim catatan.' : 'Sinkronisasi tertunda. Catatan tetap tersimpan di perangkat.');
  } finally { syncing = false; }
}
async function logout() {
  if (syncing) { toast('Tunggu sinkronisasi selesai sebelum keluar.'); return; }
  if (pending().length && !confirm('Masih ada catatan di perangkat. Keluar sekarang dan kirim setelah masuk lagi dengan peran yang sama?')) return;
  signingOut = true;
  try { await api('/api/logout', {}); }
  catch { store('logoutPending', true); }
  finally {
    localStorage.removeItem(K + 'snapshot');
    state = undefined;
    history.replaceState(null, '', '/');
    showLogin();
    signingOut = false;
  }
}
function period() {
  const weeks = Array.from(new Set([monday(currentDate()), shift(monday(currentDate()), -7), ...state.records.map(row => monday(row.date))])).sort().reverse();
  return '<label class="period">Pekan<select id="period">' + weeks.map(value => '<option value="' + value + '"' + (value === week ? ' selected' : '') + '>' + short(value) + ' – ' + short(shift(value, 4)) + '</option>').join('') + '</select></label>';
}
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
const rate = rows => rows.length ? sum(rows, 'kg') / sum(rows, 'portion') : 0;
const weekRows = () => state.records.filter(row => row.date >= week && row.date <= shift(week, 4));
const names = rows => Array.from(new Set(rows.map(row => row.dish))).sort((a, b) => a.localeCompare(b, 'id'));
const percentage = rows => Math.round(rate(rows) * 100) + '%';
function flagged(rows) {
  return names(rows).filter(dish => Array.from(new Set(rows.filter(row => row.dish === dish).map(row => row.date)))
    .filter(date => rate(rows.filter(row => row.date === date && row.dish === dish)) > .3).length >= 3);
}
function reportPage() {
  const rows = weekRows();
  const dishes = names(rows);
  const flags = flagged(rows);
  const chart = dishes.map(dish => ({ dish, total: sum(rows.filter(row => row.dish === dish), 'kg') })).sort((a, b) => b.total - a.total);
  const max = Math.max(1, ...chart.map(item => item.total));
  const tools = '<div class="actions">' + period() + button(icon('download') + ' Ekspor CSV', 'secondary', 'id="export"' + (!rows.length ? ' disabled' : '')) + '</div>';
  return heading('Lihat pola sisa per hidangan dan kelas untuk meninjau menu.', tools) +
    '<div class="stats">' + stat('Total sisa', kg(sum(rows, 'kg')), true) + stat('Data penimbangan', rows.length + ' catatan') + stat('Perlu ditinjau', flags.length + ' hidangan') + '</div>' +
    '<div class="stack"><section class="panel panel-pad">' + panelTitle('Sisa per hidangan dan kelas', 'Pilih persentase untuk melihat catatan harian. Tanda ! berarti sisa di atas 30% dari berat porsi acuan.') +
    (dishes.length ? '<div class="table-scroll" tabindex="0" aria-label="Tabel bisa digeser"><table class="matrix"><thead><tr><th scope="col">Hidangan</th>' +
      state.classes.map(name => '<th scope="col">' + e(name) + '</th>').join('') + '</tr></thead><tbody>' + dishes.map(dish => '<tr><th scope="row">' +
      e(dish) + '</th>' + state.classes.map(name => {
        const cell = rows.filter(row => row.class === name && row.dish === dish);
        const hot = rate(cell) > .3;
        return '<td>' + (cell.length ? '<button class="cell' + (hot ? ' hot' : '') + '" data-class="' + e(name) + '" data-dish="' + e(dish) + '" aria-label="' + e(dish + ', kelas ' + name + ', ' + percentage(cell) + (hot ? ', di atas ambang' : '')) + '">' +
          percentage(cell) + (hot ? ' !' : '') + '</button>' : '—') + '</td>';
      }).join('') + '</tr>').join('') + '</tbody></table></div>' : '<p class="muted">Belum ada catatan pada pekan ini.</p>') +
    '</section><div class="layout"><section class="panel panel-pad">' + panelTitle('Berat sisa per hidangan') + (chart.length ? chart.map(item =>
      '<div class="bar-row"><span>' + e(item.dish) + '</span><meter min="0" max="' + max + '" value="' + item.total + '" aria-label="' + e(item.dish) + '"></meter><b>' + kg(item.total) + '</b></div>').join('') : '<p class="muted">Grafik muncul setelah ada catatan.</p>') +
    '</section><section class="dark-panel">' + icon('list') + '<h2>Prioritas tinjauan</h2><p>Hidangan ditandai jika sisa agregat melebihi 30% dari porsi acuan selama minimal tiga hari dalam satu pekan.</p>' +
    (flags.length ? '<ul>' + flags.map(dish => '<li>' + e(dish) + '</li>').join('') + '</ul>' : '') + '</section></div></div><dialog id="history"></dialog>';
}
function bindPeriod() {
  const control = document.querySelector('#period');
  if (control) control.onchange = event => { week = event.target.value; render(); document.querySelector('#period').focus(); };
}
function bindReport() {
  bindPeriod();
  document.querySelectorAll('[data-dish]').forEach(cell => cell.onclick = () => {
    const { dish, class: className } = cell.dataset;
    const dialog = document.querySelector('#history');
    dialog.innerHTML = '<h2 id="history-heading">' + e(dish + ' · ' + className) + '</h2><ul class="list">' +
      weekRows().filter(row => row.dish === dish && row.class === className).map(row => '<li><span>' + short(row.date) + '<small>' +
      (row.source === 'iot' ? 'Timbangan IoT' : 'Catat manual') + '</small></span><b>' + kg(row.kg) + '</b></li>').join('') +
      '</ul><form method="dialog">' + button('Tutup') + '</form>';
    dialog.setAttribute('aria-labelledby', 'history-heading');
    dialog.showModal();
  });
  document.querySelector('#export').onclick = () => {
    const rows = [['tanggal', 'kelas', 'hidangan', 'berat_kg', 'porsi_acuan_kg', 'sumber'], ...weekRows().map(row => [row.date, row.class, row.dish, row.kg, row.portion, row.source])];
    const csv = rows.map(row => row.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: 'timbang-' + week + '.csv' });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
}
function reviewPage() {
  const flags = flagged(weekRows());
  const dishes = Array.from(new Set(state.menus.flat().map(dish => dish.name))).sort((a, b) => a.localeCompare(b, 'id'));
  return heading('Simpan hasil peninjauan agar tindak lanjut dapat dilacak.', period()) +
    '<div class="layout"><section class="panel panel-pad">' + panelTitle('Catat tindak lanjut') +
    '<form id="review" class="fields"><label>Hidangan<select name="dish">' + options(dishes, flags[0]) + '</select></label><label>Status<select name="status">' +
    options(['Ditinjau', 'Direvisi', 'Ditunda']) + '</select></label><label>Catatan<textarea name="note" maxlength="300" placeholder="Contoh: Uji potongan sayur yang lebih kecil." required></textarea></label>' + errorLine + button('Simpan tindak lanjut') +
    '</form></section><div class="stack"><section class="dark-panel">' + icon('list') + '<h2>Perlu ditinjau pada pekan ini</h2>' +
    (flags.length ? '<ul>' + flags.map(dish => '<li>' + e(dish) + '</li>').join('') + '</ul>' : '<p>Belum ada hidangan yang melewati ambang mingguan.</p>') +
    '</section><section class="panel panel-pad">' + panelTitle('Riwayat tindak lanjut') + (state.reviews.length ? '<ul class="list">' +
    state.reviews.map(row => '<li><span><strong>' + e(row.dish) + '</strong><small>' + short(row.date) + ' · ' + e(roles[row.role]) + '</small><p>' + e(row.note) + '</p></span>' + status(row.status) + '</li>').join('') +
    '</ul>' : '<p class="muted">Tindak lanjut yang disimpan akan muncul di sini.</p>') + '</section></div></div>';
}
function bindReview() {
  bindPeriod();
  bindSave('review', '/api/reviews', b => b, 'Tindak lanjut disimpan.');
}
function completePage() {
  const rows = weekRows();
  const scheduled = Array.from({ length: 5 }, (_, index) => shift(week, index)).filter(date => date <= currentDate() && menuFor(date).length > 0);
  const required = scheduled.reduce((count, date) => count + menuFor(date).length, 0);
  const details = state.classes.map(className => {
    const days = scheduled.filter(date => rows.filter(row => row.date === date && row.class === className).length === menuFor(date).length).length;
    return { className, days };
  });
  const possible = scheduled.length * state.classes.length;
  const done = sum(details, 'days');
  return heading('Pantau hari yang semua hidangannya sudah tercatat.', period()) +
    '<div class="stats">' + stat('Hari kelas lengkap', possible ? Math.round(done / possible * 100) + '%' : '—', true) + stat('Hari terjadwal', scheduled.length + ' hari') +
    stat('Catatan hidangan', rows.length + ' / ' + required * state.classes.length) + '</div>' +
    '<section class="panel panel-pad">' + panelTitle('Kelengkapan per kelas') + '<ul class="list">' +
    details.map(item => '<li><strong>Kelas ' + e(item.className) + '</strong><progress max="' + Math.max(1, scheduled.length) + '" value="' + item.days + '" aria-label="Hari lengkap kelas ' + e(item.className) +
      '"></progress><b>' + item.days + ' / ' + scheduled.length + ' hari</b></li>').join('') + '</ul></section>';
}
function bindComplete() { bindPeriod(); }
function organicPage() {
  const editable = state.user.role !== 'dlh';
  const form = '<section class="panel panel-pad">' + panelTitle('Catat pengalihan') +
    '<form id="organic" class="fields"><div class="split"><label>Tanggal<input name="date" type="date" value="' + currentDate() + '" max="' + currentDate() +
    '" required></label><label>Berat (kg)<input name="kg" inputmode="decimal" placeholder="Contoh: 2,50" required></label></div><label>Metode<select name="method"><option>Kompos</option><option>Maggot</option></select></label>' +
    '<label>Tujuan<input name="destination" placeholder="Contoh: Kebun sekolah" maxlength="80" required></label>' + errorLine + button('Simpan pengalihan') + '</form></section>';
  return heading('Lacak berat sisa organik yang disalurkan dan lokasi pengolahannya.') +
    '<div class="stats">' + stat('Total dialihkan', kg(sum(state.diversion, 'kg')), true) + stat('Penyaluran', state.diversion.length + ' catatan') + '</div>' +
    '<div class="' + (editable ? 'layout' : 'stack') + '">' + (editable ? form : '') + '<section class="panel panel-pad">' + panelTitle('Riwayat pengalihan') +
    (state.diversion.length ? '<ul class="list">' + state.diversion.map(row => '<li><span><strong>' + e(row.destination) + '</strong><small>' + short(row.date) + ' · ' + e(row.method) + '</small></span><b>' + kg(row.kg) + '</b></li>').join('') +
      '</ul>' : '<p class="muted">Belum ada pengalihan yang tercatat.</p>') + '</section></div>';
}
function bindOrganic() {
  bindSave('organic', '/api/diversion', b => ({ ...b, kg: parseKg(b.kg) }), 'Pengalihan disimpan.');
}
function calibrationPage() {
  const latest = state.calibration[0];
  const thisWeek = latest?.date >= monday(currentDate());
  return heading('Periksa pembacaan timbangan setiap pekan dengan beban acuan 500 gram.') +
    '<div class="layout"><section class="panel panel-pad">' + panelTitle('Pemeriksaan 500 gram', 'Nolkan timbangan, letakkan beban acuan, lalu tunggu angka stabil.') +
    '<form id="calibration" class="fields"><label>Berat terbaca (gram)<input name="grams" inputmode="decimal" placeholder="Contoh: 500" required></label><p class="subtle">Rentang lulus uji: 495–505 gram.</p>' +
    errorLine + button('Simpan hasil pemeriksaan') + '</form></section><div class="stack"><section class="dark-panel">' + icon('scale') + '<h2>Status pekan ini</h2><p>' +
    (thisWeek ? (latest.passed ? 'Lulus pemeriksaan.' : 'Di luar toleransi. Periksa timbangan dan ulangi pengujian.') : 'Belum ada pemeriksaan pekan ini.') + '</p></section>' +
    '<section class="panel panel-pad">' + panelTitle('Riwayat pemeriksaan') + (state.calibration.length ? '<ul class="list">' + state.calibration.map(row => '<li><span>' + short(row.date) + '<small>' + decimal.format(row.grams) + ' gram</small></span>' +
    status(row.passed ? 'Lulus' : 'Tidak lulus', row.passed ? '' : 'alert') + '</li>').join('') + '</ul>' : '<p class="muted">Belum ada hasil pemeriksaan.</p>') + '</section></div></div>';
}
function bindCalibration() {
  bindSave('calibration', '/api/calibration', b => ({ grams: parseKg(b.grams) }), result => result.passed ? 'Lulus. Hasil pemeriksaan disimpan.' : 'Di luar rentang lulus. Hasil pemeriksaan disimpan.');
}
function bindSave(id, url, transform, message) {
  const form = document.querySelector('#' + id);
  if (form) form.onsubmit = async event => {
    event.preventDefault();
    await submit(form, async () => {
      const result = await api(url, transform(Object.fromEntries(new FormData(form))));
      await refresh();
      render();
      toast(typeof message === 'function' ? message(result) : message);
    });
  };
}
window.addEventListener('hashchange', () => {
  if (!state) return;
  const requested = location.hash.slice(1);
  if (!rolePages[state.user.role].includes(requested) || requested === view) return;
  view = requested;
  render();
  document.querySelector('#content').focus();
  window.scrollTo(0, 0);
});
window.addEventListener('offline', () => { if (state) render(); });
window.addEventListener('online', async () => {
  if (fromStorage('logoutPending', false)) {
    try { await api('/api/logout', {}); localStorage.removeItem(K + 'logoutPending'); } catch { return; }
  }
  if (state) { render(); await sync(); }
  else {
    try { config = await api('/api/config'); showLogin(); } catch { /* Retry on the next connection. */ }
  }
});
async function init() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  try {
    config = await api('/api/config');
    if (fromStorage('logoutPending', false)) {
      await api('/api/logout', {});
      localStorage.removeItem(K + 'logoutPending');
      showLogin();
      return;
    }
    await refresh();
  } catch (error) {
    if (error.status === 401) {
      localStorage.removeItem(K + 'snapshot');
      showLogin();
      return;
    }
    state = fromStorage('snapshot', null);
  }
  if (state) { openWorkspace(); sync(); }
  else { showLogin(); if (!navigator.onLine) toast('Hubungkan internet untuk masuk pertama kali.'); }
}
init();
