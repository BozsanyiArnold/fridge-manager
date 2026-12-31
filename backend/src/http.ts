import type { NestExpressApplication } from '@nestjs/platform-express';

export function appOrigin() {
  return process.env.APP_ORIGIN ?? 'http://localhost:5173';
}

export function configureHttp(app: NestExpressApplication) {
  app.enableCors({
    origin: [appOrigin()],
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'X-User-Activity'],
    exposedHeaders: ['Retry-After', 'Retry-After-email'],
  });
  app.useBodyParser('json', { limit: '16kb' });
  // Only accept forwarded client addresses from explicitly trusted peers.
  app.set('trust proxy', process.env.TRUSTED_PROXIES || false);
}
