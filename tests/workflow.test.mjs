import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('alur IoT, hak peran, dan pengiriman catatan berulang', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'timbang-test-'));
  const env = { ...process.env, DATA_DIR: directory, NODE_ENV: 'test', PORT: '0' };
  for (const key of ['SESSION_SECRET', 'SCALE_TOKEN', 'SCHOOL_CODE', 'SCHOOL_NAME', 'SCHOOL_PROFILE', 'GURU_PIN', 'SPPG_PIN', 'ADMIN_PIN', 'DLH_PIN', 'PENELITI_PIN']) delete env[key];
  const server = spawn(process.execPath, ['server.mjs'], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    const message = await Promise.race([
      once(server.stdout, 'data').then(([data]) => String(data)),
      once(server, 'exit').then(([code]) => { throw Error('Server berhenti: ' + code); })
    ]);
    const port = Number(message.match(/:(\d+)/)?.[1]);
    assert.ok(port);
    const base = 'http://localhost:' + port;
    const request = (path, body, headers = {}) => fetch(base + path, body ? {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    } : { headers });
    const login = async (role, pin) => {
      const response = await request('/api/login', { code: 'BKL01', role, pin });
      assert.equal(response.status, 200);
      return { Cookie: response.headers.get('set-cookie').split(';')[0] };
    };
    assert.equal((await request('/api/state')).status, 401);
    const teacher = await login('guru', '111111');
    const dlh = await login('dlh', '444444');
    const reading = { device: 'scale-4a', kg: 1.24, stable: true };
    assert.equal((await request('/api/iot/readings', reading)).status, 401);
    const token = { Authorization: 'Bearer timbang-local-demo' };
    assert.equal((await request('/api/iot/readings', { ...reading, stable: false }, token)).status, 400);
    assert.equal((await request('/api/iot/readings', reading, token)).status, 202);
    assert.equal((await (await request('/api/iot/latest', null, teacher)).json()).readings[0].kg, 1.24);
    assert.equal((await request('/api/iot/latest', null, dlh)).status, 403);
    const initial = await (await request('/api/state', null, teacher)).json();
    const first = initial.records[0];
    const row = { ...first, kg: 1.24, source: 'iot', id: randomUUID(), edited: Date.now() };
    assert.equal((await request('/api/waste', row, dlh)).status, 403);
    assert.equal((await request('/api/waste', { ...row, kg: 15.01 }, teacher)).status, 400);
    assert.equal((await (await request('/api/waste', row, teacher)).json()).accepted, true);
    assert.equal((await (await request('/api/waste', { ...row, kg: 9 }, teacher)).json()).accepted, true);
    assert.equal((await (await request('/api/waste', { ...row, id: randomUUID(), kg: 7, edited: row.edited - 1 }, teacher)).json()).accepted, false);
    const fresh = await (await request('/api/state', null, teacher)).json();
    assert.equal(fresh.records.find(item => item.date === row.date && item.class === row.class && item.dish === row.dish).kg, 1.24);
    assert.deepEqual((await (await request('/api/state', null, dlh)).json()).records, []);
    assert.equal((await (await request('/api/calibration', { grams: 499 }, teacher)).json()).passed, true);
  } finally {
    if (server.exitCode === null) {
      const exited = once(server, 'exit');
      server.kill();
      await exited;
    }
    await rm(directory, { recursive: true, force: true });
  }
});
