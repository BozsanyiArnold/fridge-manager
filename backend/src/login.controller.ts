import { randomBytes } from 'node:crypto';
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Headers,
  HttpCode,
  Injectable,
  Post,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ThrottlerGuard } from '@nestjs/throttler';
import { hash, verify, argon2id } from 'argon2';
import { parse } from 'cookie';
import type { Response } from 'express';
import { z } from 'zod';
import { Accounts } from './accounts.js';
import { lookupEmail } from './registration.controller.js';

const login = z.strictObject({
  email: lookupEmail,
  password: z.string().min(1).max(256),
});
const claims = z.object({ sub: z.uuid(), sid: z.uuid(), exp: z.number() });
const cookieName = '__Host-fridge';
const options = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/',
} as const;
type Session = { id: string; user_id: string; expires_at: Date };

function checkOrigin(origin?: string) {
  if (origin !== (process.env.APP_ORIGIN ?? 'http://localhost:5173'))
    throw new ForbiddenException();
}

@Injectable()
export class Sessions {
  constructor(
    private readonly accounts: Accounts,
    private readonly jwt: JwtService,
  ) {}

  signingKey() {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) throw new ServiceUnavailableException();
    return secret;
  }

  issue(response: Response, session: Session) {
    const exp = Math.floor(session.expires_at.getTime() / 1000);
    const token = this.jwt.sign(
      { sub: session.user_id, sid: session.id, exp },
      { secret: this.signingKey(), algorithm: 'HS256' },
    );
    response.cookie(cookieName, token, {
      ...options,
      expires: new Date(exp * 1000),
    });
  }

  async authenticate(cookie: string, renew: boolean, response: Response) {
    const token = parse(cookie)[cookieName];
    const secret = this.signingKey();
    const payload = await this.jwt
      .verifyAsync(token, { secret, algorithms: ['HS256'] })
      .catch(() => {
        throw new UnauthorizedException();
      });
    const parsed = claims.safeParse(payload);
    if (!parsed.success) throw new UnauthorizedException();
    const { sid, sub } = parsed.data;
    const [session] = await this.accounts.query<Session & { email: string }>(
      renew
        ? `UPDATE user_session s SET expires_at = now() + interval '168 hours'
         FROM app_user u WHERE s.id=$1 AND s.user_id=$2 AND u.id=s.user_id AND s.expires_at>now()
         RETURNING s.*,u.email`
        : `SELECT s.*,u.email FROM user_session s JOIN app_user u ON u.id=s.user_id
         WHERE s.id=$1 AND s.user_id=$2 AND s.expires_at>now()`,
      [sid, sub],
    );
    if (!session) throw new UnauthorizedException();
    if (renew) this.issue(response, session);
    return session;
  }
}

@Controller('api/auth')
export class LoginController {
  constructor(
    private readonly accounts: Accounts,
    private readonly sessions: Sessions,
  ) {}

  // Verify a real Argon2id hash even when the email is unknown.
  private readonly dummy = hash(randomBytes(32), {
    type: argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @UseGuards(ThrottlerGuard)
  async login(
    @Body() body: unknown,
    @Headers('origin') origin: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    checkOrigin(origin);
    const input = login.safeParse(body);
    if (!input.success) throw new UnauthorizedException();
    this.sessions.signingKey();
    const { email, password } = input.data;
    const [account] = await this.accounts.query<{
      id: string;
      password_hash: string;
    }>('SELECT id,password_hash FROM app_user WHERE email=$1', [email]);
    const valid = await verify(
      account?.password_hash ?? (await this.dummy),
      password,
    );
    if (!valid || !account) throw new UnauthorizedException();
    // Recheck the digest while locking the account against concurrent password resets.
    const [session] = await this.accounts.query<Session>(
      `INSERT INTO user_session(user_id)
       SELECT id FROM app_user WHERE id=$1 AND password_hash=$2 FOR UPDATE
       RETURNING id,user_id,expires_at`,
      [account.id, account.password_hash],
    );
    if (!session) throw new UnauthorizedException();
    this.sessions.issue(response, session);
    return { email };
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  async me(
    @Headers('cookie') cookie = '',
    @Headers('x-user-activity') activity: string,
    @Headers('origin') origin: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (origin) checkOrigin(origin);
    const session = await this.sessions.authenticate(
      cookie,
      activity === '1',
      response,
    );
    return { email: session.email };
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Headers('cookie') cookie = '',
    @Headers('origin') origin: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    checkOrigin(origin);
    const session = await this.sessions.authenticate(cookie, false, response);
    await this.accounts.query(
      'DELETE FROM user_session WHERE id=$1 AND user_id=$2',
      [session.id, session.user_id],
    );
    response.clearCookie(cookieName, options);
  }
}
