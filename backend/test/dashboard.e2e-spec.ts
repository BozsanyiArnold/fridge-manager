import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const sql = (name: string) =>
  readFileSync(new URL('../../db/' + name, import.meta.url), 'utf8');
const migration = sql('004_fridge_invitations.sql');

beforeAll(async () => {
  await db.waitReady;
}, 20000);

afterAll(async () => {
  await db.close();
});

beforeEach(async () => {
  await db.exec(sql('002_users.sql'));
  await db.exec(`BEGIN;
    INSERT INTO app_user(email,password_hash) VALUES ('owner@example.com','unused'),('other@example.com','unused');
    INSERT INTO fridge(name) VALUES ('Kitchen');
    INSERT INTO fridge_member SELECT fridge.id,app_user.id FROM fridge,app_user WHERE email='owner@example.com';
    COMMIT;`);
});

afterEach(async () => {
  await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
});

it.each(['shared', 'orphan'])(
  'rolls back when a %s fridge lacks a confirmed owner',
  async (kind) => {
    await db.exec(
      kind === 'shared'
        ? "INSERT INTO fridge_member SELECT fridge.id,app_user.id FROM fridge,app_user WHERE email='other@example.com'"
        : 'DELETE FROM fridge_member',
    );
    await expect(db.exec(migration)).rejects.toThrow('Confirm an owner');
    await db.exec('ROLLBACK');
    expect((await db.query('SELECT * FROM fridge_member')).rows).toHaveLength(
      kind === 'shared' ? 2 : 0,
    );
    expect(
      (
        await db.query(
          "SELECT column_name FROM information_schema.columns WHERE table_name='fridge_member' AND column_name='role'",
        )
      ).rows,
    ).toHaveLength(0);
  },
);

it('preserves ownership through transfer and blocks deleting the remaining owner', async () => {
  await db.exec(migration);
  expect((await db.query('SELECT role FROM fridge_member')).rows).toEqual([
    { role: 'owner' },
  ]);
  await db.exec(
    "INSERT INTO fridge_member SELECT fridge.id,app_user.id,'member' FROM fridge,app_user WHERE email='other@example.com'",
  );
  await expect(
    db.exec("UPDATE fridge_member SET role='owner' WHERE role='member'"),
  ).rejects.toThrow('fridge_single_owner_idx');
  await db.exec(
    "BEGIN; UPDATE fridge_member SET role='member' WHERE role='owner'; UPDATE fridge_member SET role='owner' WHERE user_id=(SELECT id FROM app_user WHERE email='other@example.com'); COMMIT;",
  );
  await expect(
    db.exec("DELETE FROM app_user WHERE email='other@example.com'"),
  ).rejects.toThrow('requires an owner');
  await expect(
    db.exec("INSERT INTO fridge(name) VALUES ('Orphan')"),
  ).rejects.toThrow('requires an owner');
  await db.exec('DELETE FROM fridge');
  expect((await db.query('SELECT * FROM fridge_member')).rows).toHaveLength(0);
});

it('invites an unregistered email without granting membership and removes links with the fridge', async () => {
  await db.exec(migration);
  const invite = (email: string, size: number, fill = 0) =>
    db.query(
      "INSERT INTO fridge_invitation(fridge_id,invited_by,email,token_hash,expires_at) SELECT fridge_id,user_id,$1,$2,now()+interval '1 day' FROM fridge_member",
      [email, new Uint8Array(size).fill(fill)],
    );
  await invite('new@example.com', 32);
  await expect(invite('new@example.com', 32, 1)).rejects.toThrow(
    'duplicate key',
  );
  await expect(invite('other@example.com', 32)).rejects.toThrow(
    'duplicate key',
  );
  await expect(invite('New@example.com', 32, 1)).rejects.toThrow(
    'check constraint',
  );
  await expect(
    db.exec('UPDATE fridge_invitation SET expires_at=created_at'),
  ).rejects.toThrow('check constraint');
  await expect(invite('someone@example.com', 31)).rejects.toThrow(
    'check constraint',
  );
  expect((await db.query('SELECT * FROM fridge_member')).rows).toHaveLength(1);
  await db.exec('DELETE FROM fridge');
  expect((await db.query('SELECT * FROM fridge_invitation')).rows).toHaveLength(
    0,
  );
});

it('preserves both legacy category choices when upgrading an existing fridge', async () => {
  await db.exec(migration);
  await db.exec(sql('005_inventory.sql'));
  await db.exec(`INSERT INTO metric(owner_id,label) SELECT user_id,'L' FROM fridge_member;
    INSERT INTO item(fridge_id,name,amount,category,expiration_date,metric_id)
    SELECT fridge.id,'Milk',1,kind,current_date,metric.id FROM fridge,metric,unnest(ARRAY['ingredient','consumable']) AS kind`);
  await db.exec(sql('006_item_categories.sql'));
  expect(
    (await db.query('SELECT categories FROM item ORDER BY categories')).rows,
  ).toEqual([{ categories: ['Consumable'] }, { categories: ['Ingredient'] }]);
  expect(
    (await db.query('SELECT label FROM fridge_category ORDER BY label')).rows,
  ).toEqual([{ label: 'Consumable' }, { label: 'Ingredient' }]);
});
