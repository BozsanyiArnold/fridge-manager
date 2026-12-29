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
  password: ' My long test phrase! ',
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
      return { rowCount: result.affectedRows };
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
  { password: '😀'.repeat(14) },
  { password: 'x'.repeat(129) },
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
