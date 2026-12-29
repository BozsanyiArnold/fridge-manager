import type { NestExpressApplication } from '@nestjs/platform-express';

export function configureHttp(app: NestExpressApplication) {
  app.useBodyParser('json', { limit: '16kb' });
  // Only accept forwarded client addresses from explicitly trusted peers.
  app.set('trust proxy', process.env.TRUSTED_PROXIES || false);
}
