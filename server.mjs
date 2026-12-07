import { createServer } from 'node:http';
import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const production = process.env.NODE_ENV === 'production';
const demo = !production && !process.env.SESSION_SECRET;
const roles = { guru: 'Wali kelas', sppg: 'Operator SPPG', admin: 'Admin sekolah', dlh: 'DLH', peneliti: 'Peneliti' };
const pins = Object.fromEntries(Object.keys(roles).map((role, i) => [role, process.env[role.toUpperCase() + '_PIN'] || (demo ? String(111111 * (i + 1)) : '')]));
const school = { code: process.env.SCHOOL_CODE?.trim() || 'BKL01', name: process.env.SCHOOL_NAME?.trim() || 'SD Percontohan Bengkulu' };
const secret = process.env.SESSION_SECRET || randomUUID();
const scaleToken = process.env.SCALE_TOKEN || (demo ? 'timbang-local-demo' : '');
if (!demo) {
  const issues = [];
  const pinGroups = new Map();
  for (const key of ['SCHOOL_CODE', 'SCHOOL_NAME']) {
    if (!process.env[key]?.trim()) issues.push(key + ' belum diisi');
  }
  for (const [key, minimum] of [['SESSION_SECRET', 32], ['SCALE_TOKEN', 24]]) {
    const value = process.env[key];
    if (!value?.trim()) issues.push(key + ' belum diisi');
    else if (value.trim().length < minimum) issues.push(key + ' harus memiliki minimal ' + minimum + ' karakter');
  }
  for (const [role, pin] of Object.entries(pins)) {
    const key = role.toUpperCase() + '_PIN';
    if (!pin.trim()) issues.push(key + ' belum diisi');
    else if (!/^\d{6,12}$/.test(pin)) issues.push(key + ' harus berisi 6–12 digit tanpa spasi');
    else {
      if (!pinGroups.has(pin)) pinGroups.set(pin, []);
      pinGroups.get(pin).push(key);
    }
  }
  for (const keys of pinGroups.values()) {
    if (keys.length > 1) issues.push(keys.join(', ') + ' harus berbeda satu sama lain');
  }
  if (issues.length) {
    console.error('Konfigurasi TIMBANG belum valid. Periksa variabel lingkungan berikut.');
    for (const issue of issues) console.error('- ' + issue);
    process.exit(1);
  }
}

const defaultClasses = ['4A', '4B', '5A', '5B', '6A', '6B'];
const defaultMenus = [
  ['Nasi putih', 'Ayam bumbu kuning', 'Tumis sawi', 'Pisang'],
  ['Nasi putih', 'Telur balado', 'Sayur bening', 'Pepaya'],
  ['Nasi putih', 'Ayam bumbu kuning', 'Tumis sawi', 'Jeruk'],
  ['Nasi putih', 'Ikan kecap', 'Tumis buncis', 'Semangka'],
  ['Nasi putih', 'Ayam bumbu kuning', 'Tumis sawi', 'Pisang']
].map(items => items.map((name, index) => ({ name, portion: [5, 3.5, 3, 2.5][index] })));
const profile = JSON.parse(process.env.SCHOOL_PROFILE || '{}');
const classes = profile.classes ?? defaultClasses;
const menus = profile.menus ?? defaultMenus;
if (!Array.isArray(classes) || !classes.length || classes.length > 40 ||
    classes.some(name => typeof name !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,19}$/u.test(name)) ||
    new Set(classes).size !== classes.length || !Array.isArray(menus) || menus.length !== 5 ||
    menus.some(day => !Array.isArray(day) || day.length > 12 || new Set(day.map(dish => dish?.name)).size !== day.length ||
      day.some(dish => typeof dish?.name !== 'string' || !dish.name.trim() || dish.name.length > 80 ||
        /^[=+@\-\t\r\n]/.test(dish.name) || !Number.isFinite(dish.portion) || dish.portion <= 0 || dish.portion > 1000))) {
  throw Error('SCHOOL_PROFILE harus memuat daftar kelas dan lima daftar menu beserta porsi acuannya.');
}
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', dateStyle: 'short' }).format(new Date());
const shift = (date, days) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
const weekday = date => new Date(date + 'T00:00:00Z').getUTCDay();
const weekStart = date => shift(date, -(weekday(date) + 6) % 7);
const dishFor = (date, name) => menus[weekday(date) - 1]?.find(dish => dish.name === name);
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && shift(value, 0) === value && value <= today();
const weight = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 15;
const clean = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max;
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

const dataDir = resolve(process.env.DATA_DIR || 'data');
await mkdir(dataDir, { recursive: true });
const db = new DatabaseSync(resolve(dataDir, demo ? 'demo.sqlite' : 'timbang.sqlite'));
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS waste(
    date TEXT, class TEXT, dish TEXT, kg REAL, portion REAL, source TEXT,
    edited INTEGER, PRIMARY KEY(date,class,dish)
  );
  CREATE TABLE IF NOT EXISTS audit(
    id TEXT PRIMARY KEY, date TEXT, class TEXT, dish TEXT, kg REAL, previous REAL,
    source TEXT, edited INTEGER, role TEXT, accepted INTEGER
  );
  CREATE TABLE IF NOT EXISTS reviews(
    id TEXT PRIMARY KEY, date TEXT, dish TEXT, status TEXT, note TEXT, role TEXT
  );
  CREATE TABLE IF NOT EXISTS diversion(
    id TEXT PRIMARY KEY, date TEXT, kg REAL, destination TEXT, method TEXT
  );
  CREATE TABLE IF NOT EXISTS calibration(
    id TEXT PRIMARY KEY, date TEXT, grams REAL, passed INTEGER
  );
  CREATE TABLE IF NOT EXISTS readings(
    device TEXT PRIMARY KEY, kg REAL, seen INTEGER
  );
  CREATE TABLE IF NOT EXISTS login_attempts(
    address TEXT PRIMARY KEY, count INTEGER, until INTEGER
  );
`);
const q = sql => db.prepare(sql);
if (demo && !process.env.SCHOOL_PROFILE && !q('SELECT 1 FROM waste LIMIT 1').get()) {
  const monday = shift(weekStart(today()), -7);
  const insert = q('INSERT INTO waste VALUES(?,?,?,?,?,?,?)');
  for (const [day, dishes] of menus.entries()) {
    for (const [group, className] of classes.entries()) {
      if (day === 3 && group > 3) continue;
      for (const [i, dish] of dishes.entries()) {
        const rate = dish.name === 'Tumis sawi' ? .36 + group * .016 : .08 + ((day * 3 + group + i) % 7) * .021;
        insert.run(shift(monday, day), className, dish.name, Math.round(dish.portion * rate * 100) / 100, dish.portion, 'manual', 1);
      }
    }
  }
}
if (demo && !process.env.SCHOOL_PROFILE) {
  const friday = shift(weekStart(today()), -3);
  q('INSERT OR IGNORE INTO reviews VALUES(?,?,?,?,?,?)').run('demo-review', friday, 'Tumis sawi', 'Ditinjau', 'Uji potongan sawi yang lebih kecil pada jadwal berikutnya.', 'sppg');
  q('INSERT OR IGNORE INTO diversion VALUES(?,?,?,?,?)').run('demo-diversion', friday, 8.4, 'Kebun sekolah', 'Kompos');
}

const json = (res, code, value) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
};
const fail = (res, code, error) => json(res, code, { error });
async function readBody(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) throw Error('Gunakan format JSON.');
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 16000) throw Error('Data terlalu besar.');
  }
  let value;
  try { value = JSON.parse(raw); } catch { throw Error('Format data tidak valid.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Format data tidak valid.');
  return value;
}
const sign = value => createHmac('sha256', secret).update(value).digest('base64url');
function session(req) {
  const cookie = req.headers.cookie?.match(/(?:^|; )timbang=([^;]+)/)?.[1];
  if (!cookie) return null;
  const [value, signature] = cookie.split('.');
  if (!signature || !safeEqual(signature, sign(value))) return null;
  const [role, expires] = value.split(':');
  return Object.hasOwn(roles, role) && Number(expires) > Date.now() ? role : null;
}
const cookieOptions = `Path=/; HttpOnly; SameSite=Lax${production ? '; Secure' : ''}`;
const user = role => ({ role, title: roles[role], school: school.name, code: school.code });
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.json': 'application/json' };
const assets = new Set(['/index.html', '/style.css', '/app.js', '/sw.js', '/logo.webp', '/manifest.json', '/icon.webp']);

async function handle(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');
  const method = req.method;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  if (method === 'GET' && pathname === '/health') return json(res, 200, { ok: true });
  if (method === 'GET' && pathname === '/api/config') return json(res, 200, { demo, roles });
  if (method === 'POST' && pathname === '/api/login') {
    const body = await readBody(req);
    const ip = production ? (req.headers['x-forwarded-for']?.split(',').at(-1)?.trim() || req.socket.remoteAddress) : req.socket.remoteAddress;
    const now = Date.now();
    q('DELETE FROM login_attempts WHERE until <= ?').run(now);
    const attempt = q('SELECT count FROM login_attempts WHERE address = ?').get(ip);
    if (attempt?.count >= 12) return fail(res, 429, 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.');
    if (!Object.hasOwn(pins, body.role) || !safeEqual(body.pin, pins[body.role]) || !safeEqual(String(body.code).trim().toUpperCase(), school.code.toUpperCase())) {
      q('INSERT INTO login_attempts VALUES(?,1,?) ON CONFLICT(address) DO UPDATE SET count=count+1').run(ip, now + 900000);
      return fail(res, 401, 'Periksa kembali kode sekolah, peran, dan PIN.');
    }
    q('DELETE FROM login_attempts WHERE address = ?').run(ip);
    const value = `${body.role}:${now + 43200000}`;
    res.setHeader('Set-Cookie', `timbang=${value}.${sign(value)}; Max-Age=43200; ${cookieOptions}`);
    return json(res, 200, user(body.role));
  }
  if (method === 'POST' && pathname === '/api/logout') {
    res.setHeader('Set-Cookie', `timbang=; Max-Age=0; ${cookieOptions}`);
    return json(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/iot/readings') {
    if (!safeEqual(req.headers.authorization, 'Bearer ' + scaleToken)) return fail(res, 401, 'Token perangkat tidak sah.');
    const body = await readBody(req);
    if (typeof body.device !== 'string' || !/^[a-zA-Z0-9_-]{1,40}$/.test(body.device) || !weight(body.kg) || body.stable !== true) {
      return fail(res, 400, 'Kirim ID perangkat dan berat stabil antara 0 dan 15 kg.');
    }
    q('INSERT INTO readings VALUES(?,?,?) ON CONFLICT(device) DO UPDATE SET kg=excluded.kg, seen=excluded.seen').run(body.device, body.kg, Date.now());
    return json(res, 202, { ok: true });
  }
  if (pathname.startsWith('/api/')) {
    const role = session(req);
    if (!role) return fail(res, 401, 'Silakan masuk kembali.');
    if (method === 'GET' && pathname === '/api/state') {
      const records = ['guru', 'sppg', 'admin', 'peneliti'].includes(role) ? q('SELECT date,class,dish,kg,portion,source FROM waste ORDER BY date,class,dish').all() : [];
      return json(res, 200, {
        user: user(role), today: today(), classes, menus, records,
        reviews: role === 'sppg' ? q('SELECT * FROM reviews ORDER BY date DESC, rowid DESC').all() : [],
        diversion: ['guru', 'admin', 'dlh'].includes(role) ? q('SELECT * FROM diversion ORDER BY date DESC, rowid DESC').all() : [],
        calibration: ['guru', 'admin'].includes(role) ? q('SELECT * FROM calibration ORDER BY date DESC, rowid DESC').all() : []
      });
    }
    if (method === 'GET' && pathname === '/api/iot/latest' && role === 'guru') {
      return json(res, 200, { readings: q('SELECT device,kg,seen FROM readings WHERE seen >= ? ORDER BY seen DESC').all(Date.now() - 120000) });
    }
    if (method === 'POST' && pathname === '/api/waste' && role === 'guru') {
      const body = await readBody(req);
      const dish = validDate(body.date) && dishFor(body.date, body.dish);
      if (!dish || !classes.includes(body.class) || !weight(body.kg) || !['manual', 'iot'].includes(body.source) ||
          typeof body.id !== 'string' || !/^[a-f\d-]{36}$/i.test(body.id) ||
          !Number.isSafeInteger(body.edited) || body.edited < 1 || body.edited > Date.now() + 300000) {
        return fail(res, 400, 'Periksa tanggal, kelas, hidangan, dan berat (0–15 kg).');
      }
      const prior = q('SELECT accepted FROM audit WHERE id=?').get(body.id);
      if (prior) return json(res, 200, { ok: true, accepted: Boolean(prior.accepted) });
      const old = q('SELECT kg,edited FROM waste WHERE date=? AND class=? AND dish=?').get(body.date, body.class, body.dish);
      const accepted = !old || old.edited <= body.edited;
      db.exec('BEGIN');
      try {
        if (accepted) q(`INSERT INTO waste VALUES(?,?,?,?,?,?,?) ON CONFLICT(date,class,dish) DO UPDATE SET
          kg=excluded.kg, portion=excluded.portion, source=excluded.source, edited=excluded.edited`).run(
          body.date, body.class, body.dish, body.kg, dish.portion, body.source, body.edited);
        q('INSERT INTO audit VALUES(?,?,?,?,?,?,?,?,?,?)').run(body.id, body.date, body.class, body.dish, body.kg, old?.kg ?? null, body.source, body.edited, role, Number(accepted));
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return json(res, 200, { ok: true, accepted });
    }
    if (method === 'POST' && pathname === '/api/reviews' && role === 'sppg') {
      const b = await readBody(req);
      if (!menus.flat().some(d => d.name === b.dish) || !['Ditinjau', 'Direvisi', 'Ditunda'].includes(b.status) || !clean(b.note, 300)) {
        return fail(res, 400, 'Lengkapi hidangan, status, dan catatan maksimal 300 karakter.');
      }
      q('INSERT INTO reviews VALUES(?,?,?,?,?,?)').run(randomUUID(), today(), b.dish, b.status, b.note.trim(), role);
      return json(res, 201, { ok: true });
    }
    if (method === 'POST' && pathname === '/api/diversion' && ['guru', 'admin'].includes(role)) {
      const b = await readBody(req);
      if (!validDate(b.date) || typeof b.kg !== 'number' || !(b.kg > 0 && b.kg <= 1000) ||
          !['Kompos', 'Maggot'].includes(b.method) || !clean(b.destination, 80)) return fail(res, 400, 'Lengkapi tanggal, berat, metode, dan tujuan.');
      q('INSERT INTO diversion VALUES(?,?,?,?,?)').run(randomUUID(), b.date, b.kg, b.destination.trim(), b.method);
      return json(res, 201, { ok: true });
    }
    if (method === 'POST' && pathname === '/api/calibration' && ['guru', 'admin'].includes(role)) {
      const b = await readBody(req);
      if (typeof b.grams !== 'number' || !(b.grams >= 0 && b.grams <= 15000)) return fail(res, 400, 'Masukkan berat dalam gram (0–15.000).');
      const passed = b.grams >= 495 && b.grams <= 505;
      q('INSERT INTO calibration VALUES(?,?,?,?)').run(randomUUID(), today(), b.grams, Number(passed));
      return json(res, 201, { ok: true, passed });
    }
    return fail(res, 403, 'Aksi ini tidak tersedia untuk peran Anda.');
  }
  const file = pathname === '/' ? '/index.html' : pathname;
  if (method !== 'GET' || !assets.has(file)) return fail(res, 404, 'Halaman tidak ditemukan.');
  try {
    const bytes = await readFile(new URL('./public' + file, import.meta.url));
    const type = mime[extname(file)];
    res.writeHead(200, { 'Content-Type': type.startsWith('image/') ? type : type + '; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(bytes);
  } catch (error) {
    if (error.code === 'ENOENT') return fail(res, 404, 'Berkas tidak ditemukan.');
    throw error;
  }
}

const server = createServer((req, res) => handle(req, res).catch(error => {
  if (res.headersSent || res.destroyed) return;
  const validation = ['Gunakan format JSON.', 'Data terlalu besar.', 'Format data tidak valid.'].includes(error.message);
  if (!validation) console.error(error);
  fail(res, validation ? 400 : 500, validation ? error.message : 'Terjadi gangguan. Coba lagi.');
}));
server.listen(Number(process.env.PORT || 3000), '0.0.0.0', () => {
  console.log('TIMBANG siap di port :' + server.address().port + '.');
});
