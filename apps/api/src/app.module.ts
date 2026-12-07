import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AuthModule } from "./auth/auth.module.js";
import { FirebaseAuthGuard } from "./auth/firebase-auth.guard.js";
import { FirebaseModule } from "./firebase/firebase.module.js";
import { HealthModule } from "./health/health.module.js";
import { RoomsController } from "./rooms/rooms.controller.js";

@Module({
  imports: [FirebaseModule, AuthModule, HealthModule],
  controllers: [RoomsController],
  providers: [{ provide: APP_GUARD, useClass: FirebaseAuthGuard }],
})
export class AppModule {}
