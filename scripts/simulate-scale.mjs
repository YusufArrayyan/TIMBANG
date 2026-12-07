const [kg = '1.24', device = 'timbangan-demo', origin = 'http://localhost:3000'] = process.argv.slice(2);
const url = new URL('/api/iot/readings', origin);
const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
if (url.protocol !== 'https:' && !local) throw Error('Gunakan HTTPS untuk server di luar perangkat lokal.');
const token = process.env.SCALE_TOKEN || (local ? 'timbang-local-demo' : '');
if (!token) throw Error('Tetapkan SCALE_TOKEN untuk server tujuan.');
const response = await fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
  body: JSON.stringify({ device, kg: Number(kg), stable: true }),
  signal: AbortSignal.timeout(10000)
});
const data = await response.json();
if (!response.ok) throw Error(data.error || 'Pembacaan ditolak.');
console.log('Pembacaan ' + kg + ' kg diterima dari ' + device + '.');
