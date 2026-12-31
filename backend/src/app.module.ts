import { InventoryController, InventoryGuard } from './inventory.controller.js';
import { Accounts } from './accounts.js';
import { LoginController, Sessions } from './login.controller.js';
import { JwtService } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import {
  RegistrationController,
  authEmail,
} from './registration.controller.js';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

@Module({
  imports: [
    ThrottlerModule.forRoot([
      { ttl: 60000, limit: 10 },
      {
        name: 'email',
        ttl: 60000,
        limit: 10,
        skipIf: (context) =>
          !authEmail(
            context.switchToHttp().getRequest<{ body: unknown }>().body,
          ),
        getTracker: (request) => authEmail(request.body)!,
      },
    ]),
  ],
  controllers: [
    InventoryController,
    AppController,
    RegistrationController,
    LoginController,
  ],
  providers: [InventoryGuard, AppService, Accounts, Sessions, JwtService],
})
export class AppModule {}
