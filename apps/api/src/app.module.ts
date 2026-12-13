import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { AuthModule } from "./auth/auth.module.js";
import { FirebaseAuthGuard } from "./auth/firebase-auth.guard.js";
import { FirebaseModule } from "./firebase/firebase.module.js";
import { HealthModule } from "./health/health.module.js";
import { RoomsController } from "./rooms/rooms.controller.js";
import { AuditErrorFilter } from './audit/error.filter.js';
import { OpenApiController } from './openapi.controller.js';
import { JarvisController } from './jarvis/jarvis.controller.js';

@Module({
  imports: [FirebaseModule, AuthModule, HealthModule],
  controllers: [RoomsController, OpenApiController, JarvisController],
  providers: [{ provide: APP_GUARD, useClass: FirebaseAuthGuard }, { provide: APP_FILTER, useClass: AuditErrorFilter }],
})
export class AppModule {}
