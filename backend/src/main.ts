import { configureHttp } from './http.js';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const env = fileURLToPath(new URL('../../.env.local', import.meta.url));
  if (existsSync(env)) loadEnvFile(env);
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureHttp(app);
  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}
await bootstrap();
