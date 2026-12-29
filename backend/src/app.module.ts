import { ThrottlerModule } from '@nestjs/throttler';
import {
  Accounts,
  RegistrationController,
  registrationEmail,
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
          !registrationEmail(
            context.switchToHttp().getRequest<{ body: unknown }>().body,
          ),
        getTracker: (request) => registrationEmail(request.body)!,
      },
    ]),
  ],
  controllers: [AppController, RegistrationController],
  providers: [AppService, Accounts],
})
export class AppModule {}
