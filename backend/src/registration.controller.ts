import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Headers,
  Post,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { dictionary } from '@zxcvbn-ts/language-common';
import { hash, argon2id } from 'argon2';
import { Accounts } from './accounts.js';
import { z } from 'zod';

const commonPasswords = new Set(dictionary['passwords-common']);
// Email format rules, in regex order. Keep the frontend and API in sync.
// - ^ and $ match the entire address. Reject "Contact: alex@example.com".
// - Before @, allow ASCII letters, digits, _, +, hyphen (\x2d) and apostrophe.
//   Accept "o'neal_2+work" and "alex-smith". Reject "alex smith" and "alex'".
// - Dots separate nonempty parts. Accept "a.b" and reject ".a", "a..b" and "a.".
// - Require exactly one @. Reject "alex@@example.com" and "alex.example.com".
// - Domain labels allow ASCII letters, digits and internal hyphens. Accept
//   "mail2.my-site.com" and reject "-site.com", "site-.com" and "my_site.com".
// - Require a dot and at least two ASCII letters at the end. Accept "example.co.uk"
//   and reject "localhost", "example.c" and "example.12".
const emailPattern =
  /^(?:[a-zA-Z0-9_'+\x2d]+\.)*[a-zA-Z0-9_'+\x2d]*[a-zA-Z0-9_+\x2d]@(?:[a-zA-Z0-9](?:[a-zA-Z0-9\x2d]*[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;
const passwordPattern =
  /^(?=.*\p{Lu})(?=.*\p{Ll})(?=.*\p{Nd})(?=.*[\p{P}\p{S}]).{15,128}$/u;
const normalizedEmail = z.string().trim().toLowerCase().max(254);

// Login must accept identifiers issued before signup tightened domain checks.
export const lookupEmail = normalizedEmail.pipe(z.email());
const signupEmail = normalizedEmail.regex(emailPattern);

export function authEmail(body: unknown) {
  return z.object({ email: lookupEmail }).safeParse(body).data?.email;
}

const registration = z.strictObject({
  email: signupEmail,
  password: z
    .string()
    .regex(passwordPattern)
    .refine((value) => !commonPasswords.has(value.toLowerCase())),
});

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
            'Use 15–128 characters with uppercase and lowercase letters, a number, and a special character. Avoid common passwords.',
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
