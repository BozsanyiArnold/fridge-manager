import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  type OnModuleDestroy,
} from '@nestjs/common';
import { Pool } from 'pg';

@Injectable()
export class Accounts implements OnModuleDestroy {
  private readonly pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 10000,
  });

  constructor() {
    this.pool.on('error', () => {
      Logger.error('Idle database connection lost', Accounts.name);
    });
  }

  async query<T extends Record<string, unknown>>(
    sql: string,
    values: (string | null)[],
  ) {
    if (!process.env.DATABASE_URL) throw new ServiceUnavailableException();
    const result = await this.pool.query<T>(sql, values).catch(() => {
      throw new ServiceUnavailableException();
    });
    return result.rows;
  }

  async create(email: string, passwordHash: string) {
    // One statement commits both inserts together, even under concurrent signups.
    if (!process.env.DATABASE_URL) throw new ServiceUnavailableException();
    const result = await this.pool.query(
      `WITH account AS (
         INSERT INTO app_user (email, password_hash) VALUES ($1, $2)
         ON CONFLICT (email) DO NOTHING RETURNING id
       )
       INSERT INTO metric (owner_id, label)
       SELECT account.id, units.label FROM account
       CROSS JOIN unnest(ARRAY['g','kg','mL','L','pieces']) AS units(label)`,
      [email, passwordHash],
    );
    return result.rowCount !== 0;
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}
