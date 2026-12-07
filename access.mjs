import { createHmac } from 'node:crypto';

export const roles = { guru: 'Wali kelas', sppg: 'Operator SPPG', admin: 'Admin sekolah', dlh: 'DLH', peneliti: 'Peneliti' };

export function schoolAccess(env, demo = false) {
  const school = {
    code: env.SCHOOL_CODE?.trim() || 'BKL01',
    name: env.SCHOOL_NAME?.trim() || 'SD Percontohan Bengkulu'
  };
  const pins = Object.fromEntries(Object.keys(roles).map((role, i) => [
    role, env[role.toUpperCase() + '_PIN'] || (demo ? String(111111 * (i + 1)) : '')
  ]));
  if (!demo && env.SESSION_SECRET?.trim().length >= 32) {
    const occupied = new Set(Object.values(pins).filter(Boolean));
    for (const role of Object.keys(pins)) {
      if (pins[role]) continue;
      // Separate PIN derivation from session signing. The scope stays stable across restarts.
      let attempt = 0;
      let pin;
      do {
        const digest = createHmac('sha256', env.SESSION_SECRET)
          .update(JSON.stringify(['timbang-role-pin-v1', school.code.toUpperCase(), role, attempt++]))
          .digest();
        pin = String(digest.readBigUInt64BE() % 1000000000000n).padStart(12, '0');
      } while (occupied.has(pin));
      pins[role] = pin;
      occupied.add(pin);
    }
  }
  return { school, pins };
}
