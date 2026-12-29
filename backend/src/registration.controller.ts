import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Headers,
  Injectable,
  Logger,
  Post,
  ServiceUnavailableException,
  UseGuards,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { dictionary } from '@zxcvbn-ts/language-common';
import { hash, argon2id } from 'argon2';
import { Pool } from 'pg';
import { z } from 'zod';

const commonPasswords = new Set(dictionary['passwords-common']);
const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

export function registrationEmail(body: unknown) {
  return z.object({ email: emailSchema }).safeParse(body).data?.email;
}

const registration = z.strictObject({
  email: emailSchema,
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

  constructor() {
    this.pool.on('error', () => {
      Logger.error('Idle database connection lost', Accounts.name);
    });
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

@Controller('api/auth')
export class RegistrationController {
  constructor(private readonly accounts: Accounts) {}

  @Post('registration')
  @UseGuards(ThrottlerGuard)
  async register(@Body() body: unknown, @Headers('origin') origin?: string) {
    if (
      origin &&
      origin !== (process.env.APP_ORIGIN ?? 'http://localhost:5173')
    ) {
      throw new ForbiddenException();
    }
    const input = registration.safeParse(body);
    if (!input.success) {
      const fields = z.flattenError(input.error).fieldErrors;
      throw new BadRequestException({
        message: 'Invalid registration details',
        fields: {
          email: fields.email && 'Enter a valid email address.',
          password:
            fields.password &&
            'Use 15–128 characters and avoid common passwords.',
        },
      });
    }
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
