import { ThrottlerModule } from '@nestjs/throttler';
import { Accounts, RegistrationController } from './registration.controller.js';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 10 }])],
  controllers: [AppController, RegistrationController],
  providers: [AppService, Accounts],
})
export class AppModule {}
