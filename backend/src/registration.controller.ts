import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Headers,
  Injectable,
  Post,
  ServiceUnavailableException,
  UseGuards,
  type OnModuleDestroy,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { dictionary } from '@zxcvbn-ts/language-common';
import { hash, argon2id } from 'argon2';
import { Pool } from 'pg';
import { z } from 'zod';

const commonPasswords = new Set(dictionary['passwords-common']);
const registration = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().refine((value) => {
    const length = Array.from(value).length;
    return (
      length >= 15 && length <= 128 && !commonPasswords.has(value.toLowerCase())
    );
  }),
});

@Injectable()
export class Accounts implements OnModuleDestroy {
  private readonly pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 10000,
  });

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

@Controller('api/auth')
export class RegistrationController {
  constructor(private readonly accounts: Accounts) {}

  @Post('registration')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async register(@Body() body: unknown, @Headers('origin') origin?: string) {
    if (
      origin &&
      origin !== (process.env.APP_ORIGIN ?? 'http://localhost:5173')
    ) {
      throw new ForbiddenException();
    }
    const input = registration.safeParse(body);
    if (!input.success)
      throw new BadRequestException('Invalid email or password');
    const { email, password } = input.data;
    const digest = await hash(password, {
      type: argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
    const created = await this.accounts.create(email, digest).catch(() => {
      throw new ServiceUnavailableException();
    });
    if (!created) throw new ConflictException('Email already registered');
    return { message: 'Account created' };
  }
}
