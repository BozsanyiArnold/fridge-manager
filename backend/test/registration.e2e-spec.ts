import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { configureHttp } from '../src/http.js';
import { EventEmitter } from 'node:events';
import { verify } from 'argon2';
import request from 'supertest';
import { vi } from 'vitest';
import { AppModule } from '../src/app.module.js';

const db = new PGlite();
const endpoint = '/api/auth/registration';
const credentials = {
  email: ' Alex@Example.com ',
  password: ' My long test phrase1! ',
};

// Use the production SQL, but replace the transport so no test can reach Neon.
vi.mock('pg', () => ({
  Pool: class extends EventEmitter {
    constructor() {
      super();
      emitIdleError = () =>
        this.emit('error', new Error('private connection details'));
    }
    async query(sql: string, values: string[]) {
      const result = await db.query(sql, values);
      return { rowCount: result.affectedRows, rows: result.rows };
    }
    async end() {
      return;
    }
  },
}));

let emitIdleError: () => void;
let app: NestExpressApplication;
beforeAll(async () => {
  vi.stubEnv('DATABASE_URL', 'postgres://test.invalid/test');
  vi.stubEnv('APP_ORIGIN', 'https://app.example.org');
  await db.exec(
    readFileSync(new URL('../../db/002_users.sql', import.meta.url), 'utf8'),
  );
}, 20000);

beforeEach(async () => {
  vi.stubEnv('JWT_SECRET', randomBytes(48).toString('hex'));
  await db.exec('DELETE FROM app_user');
  app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: false,
    abortOnError: false,
  });
  vi.stubEnv('TRUSTED_PROXIES', 'loopback');
  configureHttp(app);
  await app.init();
});

afterEach(async () => {
  // Keep the shared database alive until the last test.
  await app.close();
});

afterAll(async () => {
  await db.close();
  vi.unstubAllEnvs();
});

function register(body: object) {
  return request(app.getHttpServer()).post(endpoint).send(body);
}

it('creates one account and its exact units across competing requests', async () => {
  const responses = await Promise.all([
    register(credentials).set('Origin', 'https://app.example.org'),
    register({ ...credentials, email: 'alex@example.com' }),
  ]);
  expect(responses.map((r) => r.status).sort((a, b) => a - b)).toEqual([
    201, 409,
  ]);
  for (const response of responses) {
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(response.text).not.toContain(credentials.password);
    expect(response.text).not.toContain('password_hash');
  }
  const { rows } = await db.query<{ email: string; password_hash: string }>(
    'SELECT * FROM app_user',
  );
  expect(rows).toHaveLength(1);
  expect(rows[0].email).toBe('alex@example.com');
  expect(rows[0].password_hash).toMatch(/^\$argon2id\$/);
  expect(await verify(rows[0].password_hash, credentials.password)).toBe(true);
  const metrics = await db.query<{ label: string }>(
    'SELECT label FROM metric JOIN app_user ON owner_id = app_user.id',
  );
  expect(metrics.rows.map((row) => row.label).sort()).toEqual([
    'L',
    'g',
    'kg',
    'mL',
    'pieces',
  ]);
  expect((await db.query('SELECT id FROM user_session')).rows).toHaveLength(0);
});

it.each([
  { email: 'invalid' },
  { email: 'alex@localhost' },
  { email: 'alex..smith@example.com' },
  { email: 'alex@example-.com' },
  { password: 'lowercase only 1!' },
  { password: 'UPPERCASE ONLY 1!' },
  { password: 'No digits at all!' },
  { password: 'Only letters and 123' },
  { password: 'Aa1!' + '😀'.repeat(10) },
  { password: 'Aa1!' + 'x'.repeat(125) },
  { password: null },
  { admin: true },
])('rejects invalid input %j before writing', async (invalid) => {
  await register({ ...credentials, ...invalid }).expect(400);
  expect((await db.query('SELECT id FROM app_user')).rows).toHaveLength(0);
});

it('allows the default local frontend when APP_ORIGIN is unset', async () => {
  vi.stubEnv('APP_ORIGIN', undefined);
  try {
    await register(credentials)
      .set('Origin', 'http://localhost:5173')
      .expect(201);
  } finally {
    vi.stubEnv('APP_ORIGIN', 'https://app.example.org');
  }
});

it('blocks cross-origin submissions', async () => {
  await register(credentials)
    .set('Origin', 'https://other.example.org')
    .expect(403);
  expect((await db.query('SELECT id FROM app_user')).rows).toHaveLength(0);
});

it('throttles repeated attempts from the same client', async () => {
  for (let n = 0; n < 10; n++) await register({}).expect(400);
  await register(credentials).expect(429);
});

it('returns 503 when database configuration is missing', async () => {
  vi.stubEnv('DATABASE_URL', undefined);
  try {
    await register(credentials).expect(503);
  } finally {
    vi.stubEnv('DATABASE_URL', 'postgres://test.invalid/test');
  }
});

it('rolls back the account when a unit fails and allows retry', async () => {
  await db.exec(
    "ALTER TABLE metric ADD CONSTRAINT reject_kg CHECK (label <> 'kg')",
  );
  const response = await register(credentials).expect(503);
  expect(response.text).not.toContain('reject_kg');
  expect((await db.query('SELECT id FROM app_user')).rows).toHaveLength(0);
  await db.exec('ALTER TABLE metric DROP CONSTRAINT reject_kg');
  await register(credentials).expect(201);
});

it('rejects oversized JSON before creating an account', async () => {
  await request(app.getHttpServer())
    .post(endpoint)
    .type('json')
    .send(JSON.stringify(credentials) + ' '.repeat(17000))
    .expect(413);
  expect((await db.query('SELECT id FROM app_user')).rows).toHaveLength(0);
});

it('limits normalized addresses across clients independently of IP', async () => {
  for (let n = 0; n < 10; n++) {
    await register({
      ...credentials,
      email: n % 2 ? 'alex@example.com' : credentials.email,
      password: 'short',
    })
      .set('X-Forwarded-For', '192.0.2.' + (n + 1))
      .expect(400);
  }
  const blocked = await register(credentials)
    .set('X-Forwarded-For', '192.0.2.20')
    .expect(429);
  expect(Number(blocked.headers['retry-after-email'])).toBeGreaterThan(0);
  await register({ ...credentials, email: 'other@example.com' })
    .set('X-Forwarded-For', '192.0.2.20')
    .expect(201);
});

it('reports invalid fields without exposing submitted values', async () => {
  const result = await register({ email: 'bad', password: 'secret' }).expect(
    400,
  );
  expect(result.body.fields).toEqual({
    email: expect.stringMatching(/email/),
    password: expect.stringMatching(/characters/),
  });
  expect(result.text).not.toContain('secret');
});

it('logs idle disconnects without exposing details and accepts another signup', async () => {
  const log = vi.spyOn(Logger, 'error').mockImplementation(() => undefined);
  try {
    emitIdleError();
    expect(log).toHaveBeenCalledWith(
      'Idle database connection lost',
      'Accounts',
    );
    await register(credentials).expect(201);
  } finally {
    log.mockRestore();
  }
});

const origin = 'https://app.example.org';
function login(body: object = credentials) {
  return request(app.getHttpServer())
    .post('/api/auth/login')
    .set('Origin', origin)
    .send(body);
}
function restore(cookie: string) {
  return request(app.getHttpServer()).get('/api/auth/me').set('Cookie', cookie);
}
function logout(cookie: string) {
  return request(app.getHttpServer())
    .post('/api/auth/logout')
    .set('Cookie', cookie)
    .set('Origin', origin);
}
async function signIn() {
  await register(credentials).expect(201);
  const response = await login({
    ...credentials,
    email: 'alex@example.com',
  }).expect(200);
  expect(response.body).toEqual({ email: 'alex@example.com' });
  const header = String(response.headers['set-cookie']);
  expect(header).toMatch(/^__session=/);
  expect(header).not.toContain('Domain=');
  for (const flag of [
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
    'Path=/',
    'Expires=',
  ])
    expect(header).toContain(flag);
  return header.split(';')[0];
}

it('restores without extending, renews explicit actions and revokes only the signed-out session', async () => {
  const cookie = await signIn();
  const second = await login().expect(200);
  await restore(cookie.replace('__session=', '__Host-fridge=')).expect(401);
  const other = String(second.headers['set-cookie']).split(';')[0];
  await db.exec("UPDATE user_session SET expires_at=now()+interval '1 hour'");
  const background = await restore(cookie).expect(200);
  expect(background.body).toEqual({ email: 'alex@example.com' });
  expect(background.headers['set-cookie']).toBeUndefined();
  const remaining = async () =>
    (
      await db.query<{ hours: number }>(
        'SELECT EXTRACT(epoch FROM expires_at-now())::float8 / 3600 AS hours FROM user_session ORDER BY hours',
      )
    ).rows;
  expect((await remaining())[1].hours).toBeLessThanOrEqual(1);
  const renewed = await restore(cookie).set('X-User-Activity', '1').expect(200);
  expect(renewed.headers['set-cookie']).toBeDefined();
  expect((await remaining())[1].hours).toBeCloseTo(168, 1);
  await logout(cookie).set('Origin', 'https://foreign.example').expect(403);
  const ended = await logout(cookie).expect(204);
  expect(String(ended.headers['set-cookie'])).toMatch(/^__session=;/);
  expect(String(ended.headers['set-cookie'])).toContain('1970');
  await restore(cookie).expect(401);
  await restore(other).expect(200);
});

it('rejects missing, forged, and expired sessions even on explicit activity', async () => {
  await request(app.getHttpServer()).get('/api/auth/me').expect(401);
  const cookie = await signIn();
  await restore(cookie + 'x').expect(401);
  await restore(cookie).set('Origin', 'https://foreign.example').expect(403);
  await db.exec('UPDATE user_session SET expires_at=now()');
  await restore(cookie).set('X-User-Activity', '1').expect(401);
});

it('rejects expired JWTs even with live database rows', async () => {
  const cookie = await signIn();
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(Date.now() + 168 * 3600000);
    await restore(cookie).expect(401);
  } finally {
    vi.useRealTimers();
  }
});

it('rejects unknown and incorrect credentials identically and blocks foreign origins', async () => {
  await register(credentials).expect(201);
  await login().set('Origin', 'https://foreign.example').expect(403);
  await login({}).expect(401);
  const wrong = await login({
    ...credentials,
    password: credentials.password.trim(),
  }).expect(401);
  const unknown = await login({
    ...credentials,
    email: 'unknown@example.org',
  }).expect(401);
  expect(wrong.body).toEqual(unknown.body);
  expect((await db.query('SELECT id FROM user_session')).rows).toHaveLength(0);
});

it('fails closed without signing configuration or database access', async () => {
  vi.stubEnv('JWT_SECRET', undefined);
  await restore('a=b').expect(503);
  vi.stubEnv('DATABASE_URL', undefined);
  await login().expect(503);
  vi.stubEnv('DATABASE_URL', 'postgres://test.invalid/test');
});

it('rejects sign-in with no origin and logout with no cookie', async () => {
  await request(app.getHttpServer())
    .post('/api/auth/login')
    .send(credentials)
    .expect(403);
  await request(app.getHttpServer())
    .post('/api/auth/logout')
    .set('Origin', origin)
    .expect(401);
});

it('rejects a validly signed token with missing session claims', async () => {
  const jwt = app.get(JwtService);
  const token = jwt.sign(
    { sub: 'invalid' },
    { secret: process.env.JWT_SECRET },
  );
  await restore('__session=' + token).expect(401);
});

it('rejects sign-in when session creation returns no row', async () => {
  await register(credentials).expect(201);
  await db.exec(
    'CREATE FUNCTION cancel_session() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END $$; CREATE TRIGGER cancel_insert BEFORE INSERT ON user_session FOR EACH ROW EXECUTE FUNCTION cancel_session()',
  );
  try {
    await login().expect(401);
  } finally {
    await db.exec(
      'DROP TRIGGER cancel_insert ON user_session; DROP FUNCTION cancel_session()',
    );
  }
});

it('returns a generic outage response when the user lookup fails', async () => {
  await db.exec('ALTER TABLE app_user RENAME TO offline_user');
  try {
    const res = await login().expect(503);
    expect(res.text).not.toContain('app_user');
  } finally {
    await db.exec('ALTER TABLE offline_user RENAME TO app_user');
  }
});

it('throttles login by normalized email across IPs without locking out another account', async () => {
  await register(credentials).expect(201);
  for (let i = 0; i < 10; i++) {
    await login({
      email: i % 2 ? credentials.email : 'alex@example.com',
      password: 'wrong',
    })
      .set('X-Forwarded-For', '192.0.2.' + (i + 1))
      .expect(401);
  }
  const blocked = await login()
    .set('X-Forwarded-For', '192.0.2.20')
    .expect(429);
  expect(Number(blocked.headers['retry-after-email'])).toBeGreaterThan(0);
  expect(blocked.headers['set-cookie']).toBeUndefined();
  expect((await db.query('SELECT id FROM user_session')).rows).toHaveLength(0);
  await login({ ...credentials, email: 'other@example.com' })
    .set('X-Forwarded-For', '192.0.2.20')
    .expect(401);
});

it('limits login attempts across different addresses from the same IP', async () => {
  for (let i = 0; i < 10; i++) {
    await login({ email: 'visitor' + i + '@example.com', password: '' }).expect(
      401,
    );
  }
  const blocked = await login().expect(429);
  expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
});

it('rejects a signed token pairing another account with a live session', async () => {
  const original = await signIn();
  await register({ ...credentials, email: 'other@example.com' }).expect(201);
  const { rows } = await db.query<{ sid: string; sub: string }>(
    'SELECT s.id AS sid, u.id AS sub FROM user_session s JOIN app_user u ON u.id <> s.user_id',
  );
  const token = app.get(JwtService).sign(rows[0], {
    secret: process.env.JWT_SECRET,
    expiresIn: 600,
  });
  const mismatched = '__session=' + token;
  await restore(mismatched).expect(401);
  await restore(mismatched).set('X-User-Activity', '1').expect(401);
  await logout(mismatched).expect(401);
  await restore(original).expect(200);
});

it('aligns the cookie and JWT expiration with the seven-day database deadline', async () => {
  await register(credentials).expect(201);
  const result = await login().expect(200);
  expect(result.headers['cache-control']).toBe('no-store');
  const cookie = String(result.headers['set-cookie']);
  expect(cookie).not.toMatch(/Domain=/i);
  const token = cookie.split(';')[0].split('=')[1];
  const claims = app
    .get(JwtService)
    .verify<{ sub: string; sid: string; exp: number }>(token, {
      secret: process.env.JWT_SECRET,
      algorithms: ['HS256'],
    });
  const { rows } = await db.query<{
    id: string;
    user_id: string;
    expires_at: Date;
  }>('SELECT id, user_id, expires_at FROM user_session');
  expect(rows).toHaveLength(1);
  expect(claims.sub).toBe(rows[0].user_id);
  expect(claims.sid).toBe(rows[0].id);
  expect(claims.exp).toBe(Math.floor(rows[0].expires_at.getTime() / 1000));
  expect(cookie).toContain('Expires=' + rows[0].expires_at.toUTCString());
  expect((claims.exp - Date.now() / 1000) / 3600).toBeCloseTo(168, 1);
});

it('accepts a legacy address for login and throttles its normalized variants while keeping signup strict', async () => {
  const legacy = 'alex@example-.com';
  await register({ ...credentials, email: legacy }).expect(400);
  await register(credentials).expect(201);
  await db.query('UPDATE app_user SET email=$1', [legacy]);
  const result = await login({ ...credentials, email: ' Alex@Example-.COM ' })
    .set('X-Forwarded-For', '192.0.2.1')
    .expect(200);
  expect(result.body).toEqual({ email: legacy });
  for (let i = 2; i <= 10; i++) {
    await login({ email: legacy, password: '' })
      .set('X-Forwarded-For', '192.0.2.' + i)
      .expect(401);
  }
  await login({ ...credentials, email: legacy })
    .set('X-Forwarded-For', '192.0.2.11')
    .expect(429);
});

it('allows credentialed preflight and exposes retry timing to the configured frontend', async () => {
  const preflight = await request(app.getHttpServer())
    .options('/api/auth/login')
    .set('Origin', origin)
    .set('Access-Control-Request-Method', 'POST')
    .set('Access-Control-Request-Headers', 'content-type,x-user-activity')
    .expect(204);
  expect(preflight.headers['access-control-allow-origin']).toBe(origin);
  expect(preflight.headers['access-control-allow-credentials']).toBe('true');
  expect(preflight.headers['access-control-allow-headers']).toMatch(
    /X-User-Activity/i,
  );
  const response = await login({}).expect(401);
  expect(response.headers['access-control-allow-origin']).toBe(origin);
  expect(response.headers['access-control-expose-headers']).toContain(
    'Retry-After-email',
  );
});

it('does not allow another origin to read the session', async () => {
  const response = await restore(await signIn())
    .set('Origin', 'https://other.example.com')
    .expect(403);
  expect(response.headers['access-control-allow-origin']).toBeUndefined();
});

describe('authenticated inventory', () => {
  let cookie: string;
  const list = '/api/fridges';
  const batch = {
    name: 'Milk',
    amount: 0.125,
    categories: ['Ingredient'],
    expirationDate: '2028-02-29',
    newMetricLabel: 'Bottle',
  };
  function api(method: 'get' | 'post' | 'patch' | 'delete', url: string) {
    return request(app.getHttpServer())
      [method](url)
      .set('Origin', origin)
      .set('Cookie', cookie);
  }
  beforeAll(async () => {
    for (const file of [
      '004_fridge_invitations.sql',
      '005_inventory.sql',
      '006_item_categories.sql',
    ]) {
      await db.exec(
        readFileSync(new URL('../../db/' + file, import.meta.url), 'utf8'),
      );
    }
  });
  beforeEach(async () => {
    cookie = await signIn();
  });
  afterEach(async () => {
    await db.exec('DELETE FROM fridge');
  });

  it('renews on explicit activity and rejects foreign writes before touching inventory', async () => {
    const read = await api('get', list).expect(200);
    expect(read.headers['cache-control']).toContain('no-store');
    expect(read.headers['set-cookie']).toBeUndefined();
    const opened = await api('get', list)
      .set('X-User-Activity', '1')
      .expect(200);
    expect(opened.headers['set-cookie']).toBeDefined();
    await api('post', list)
      .set('Origin', 'https://other.example.org')
      .send({ name: 'Blocked' })
      .expect(403);
    const created = await api('post', list)
      .send({ name: 'Kitchen' })
      .expect(201);
    expect(created.headers['set-cookie']).toBeDefined();
    expect((await api('get', list)).body).toMatchObject([
      { name: 'Kitchen', items: [] },
    ]);
  });

  it('shares reusable categories within a fridge and saves all selections atomically', async () => {
    const first = await api('post', list).send({ name: 'First' }).expect(201);
    const second = await api('post', list).send({ name: 'Second' }).expect(201);
    const prefix = list + '/' + first.body.id;
    const path = prefix + '/items';
    const categories = ['Ingredient', 'Consumable', 'Dairy'];
    const added = await api('post', path)
      .send({ ...batch, categories: [...categories.slice(0, 2), ' Dairy '] })
      .expect(201);
    expect(added.body.categories).toEqual(categories);
    await api('get', path).expect(200, [added.body]);
    await api('get', list + '/' + second.body.id + '/categories').expect(
      200,
      [],
    );
    const entry = path + '/' + added.body.id;
    await api('patch', entry)
      .send({ categories: ['dairy', 'Breakfast'] })
      .expect(200);
    expect(
      (await api('patch', entry).send({ amount: 2 }).expect(200)).body
        .categories,
    ).toEqual(['Dairy', 'Breakfast']);
    await api('patch', entry).send({ categories: [] }).expect(400);
    await api('post', path)
      .send({
        ...batch,
        newMetricLabel: undefined,
        metricId: first.body.id,
        categories: ['Orphan'],
      })
      .expect(404);
    await api('delete', entry).expect(200);
    await api('get', prefix + '/categories').expect(200, [
      'Breakfast',
      'Consumable',
      'Dairy',
      'Ingredient',
    ]);
  });

  it('creates an owned fridge and keeps independent purchases in expiry order', async () => {
    await api('get', list).expect(200, []);
    const { body: fridge } = await api('post', list)
      .send({ name: ' Kitchen ' })
      .expect(201);
    const path = list + '/' + fridge.id + '/items';
    await api('get', path).expect(200, []);
    const { body: milk } = await api('post', path).send(batch).expect(201);
    expect(milk.metric.label).toBe('Bottle');
    const { body: early } = await api('post', path)
      .send({
        ...batch,
        newMetricLabel: 'bottle',
        expirationDate: '2028-02-28',
      })
      .expect(201);
    expect(early.metric.id).toBe(milk.metric.id);
    await api('get', path).expect(200, [early, milk]);
    const overview = await api('get', list).expect(200);
    expect(overview.body).toMatchObject([
      {
        name: 'Kitchen',
        role: 'owner',
        owner: 'alex@example.com',
        items: [{ id: early.id }, { id: milk.id }],
      },
    ]);
    const units = await api('get', '/api/metrics').expect(200);
    expect(units.body).toHaveLength(6);
    const { body: changed } = await api('patch', path + '/' + milk.id)
      .send({
        name: 'Cream',
        categories: ['Consumable'],
        metricId: units.body[0].id,
        amount: 2,
        expirationDate: '2029-01-01',
      })
      .expect(200);
    expect(changed).toMatchObject({
      name: 'Cream',
      amount: 2,
      metric: { label: units.body[0].label },
    });
    await db.exec('UPDATE metric SET deleted_at=now()');
    await api('patch', path + '/' + milk.id)
      .send({ amount: 1 })
      .expect(200);
    await api('get', '/api/metrics').expect(200, []);
    await api('delete', path + '/' + early.id).expect(200);
    await api('delete', path + '/' + early.id).expect(404);
    const result = await api('get', path).expect(200);
    expect(result.body).toMatchObject([
      { amount: 1, metric: { deletedAt: expect.any(String) } },
    ]);
  });

  it('rejects invalid batches and rolls back a new unit on a failed insert', async () => {
    await request(app.getHttpServer()).get(list).expect(401);
    await api('post', list)
      .set('Origin', 'https://foreign.example')
      .send({ name: 'Kitchen' })
      .expect(403);
    await api('post', list).send({ name: ' ' }).expect(400);
    const { body } = await api('post', list)
      .send({ name: 'Kitchen' })
      .expect(201);
    const path = list + '/' + body.id + '/items';
    for (const invalid of [
      { expirationDate: '2027-02-29' },
      { expirationDate: '0000-01-01' },
      { amount: 0 },
      { amount: 1.1234 },
      { category: 'bad' },
      { categories: [] },
      { categories: ['   '] },
      { categories: Array.from({ length: 21 }, (_, i) => 'tag' + i) },
      { categories: ['Cold', ' cold '] },
      { categories: ['x'.repeat(51)] },
      { newMetricLabel: undefined },
      { metricId: body.id },
    ]) {
      await api('post', path)
        .send({ ...batch, ...invalid })
        .expect(400);
    }
    await api('patch', path + '/' + body.id)
      .send({})
      .expect(400);
    await api('patch', path + '/' + body.id)
      .send({ newMetricLabel: 'box' })
      .expect(404);
    await db.exec(
      "ALTER TABLE item ADD CONSTRAINT test_failure CHECK (name <> 'Milk')",
    );
    await api('post', path).send(batch).expect(503);
    await db.exec('ALTER TABLE item DROP CONSTRAINT test_failure');
    expect((await api('get', '/api/metrics')).body).toHaveLength(5);
  });

  it('checks membership on every operation and isolates personal units', async () => {
    const { body } = await api('post', list)
      .send({ name: 'Shared' })
      .expect(201);
    const path = list + '/' + body.id + '/items';
    const { body: item } = await api('post', path).send(batch).expect(201);
    const other = { ...credentials, email: 'other@example.org' };
    await register(other).expect(201);
    cookie = String(
      (await login(other).expect(200)).headers['set-cookie'],
    ).split(';')[0];
    await api('get', list).expect(200, []);
    await api('get', path).expect(404);
    await api('get', path.replace('/items', '/categories')).expect(404);
    await api('post', path).send(batch).expect(404);
    await api('patch', path + '/' + item.id)
      .send({ amount: 3 })
      .expect(404);
    await api('delete', path + '/' + item.id).expect(404);
    await db.exec(
      "INSERT INTO fridge_member SELECT fridge.id,app_user.id,'member' FROM fridge,app_user WHERE email='other@example.org'",
    );
    expect((await api('get', list)).body).toMatchObject([{ role: 'member' }]);
    await api('get', path).expect(200, [item]);
    await api('patch', path + '/' + item.id)
      .send({ amount: 3 })
      .expect(200);
    await api('patch', path + '/' + item.id)
      .send({ metricId: item.metric.id })
      .expect(404);
    await api('patch', path + '/' + item.id)
      .send({ newMetricLabel: 'carton' })
      .expect(200);
    await api('delete', path + '/' + item.id).expect(200);
    await db.exec("DELETE FROM fridge_member WHERE role='member'");
    await api('get', path).expect(404);
  });
});
