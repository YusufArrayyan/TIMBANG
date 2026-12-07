import { roles, schoolAccess } from '../access.mjs';

if (process.env.NODE_ENV !== 'production' || !(process.env.SESSION_SECRET?.trim().length >= 32)) {
  console.error('Jalankan dari Shell layanan produksi Render yang memiliki SESSION_SECRET.');
  process.exit(1);
}

const { school, pins } = schoolAccess(process.env);
console.log('Kode sekolah: ' + school.code);
console.log('Nama sekolah: ' + school.name);
console.table(Object.entries(roles).map(([role, title]) => ({
  Peran: title,
  'PIN masuk': pins[role]
})));
