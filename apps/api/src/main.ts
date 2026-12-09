import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { NestNodeApplication, NodeAdapter } from "@nestjs/platform-node";
import { AppModule } from "./app.module.js";

async function bootstrap() {
  const app = await NestFactory.create<NestNodeApplication>(AppModule, new NodeAdapter());
  app.setGlobalPrefix("api/v1");
  app.enableCors({ origin: (process.env.WEB_ORIGINS ?? 'http://127.0.0.1:5173,http://localhost:5173').split(','), methods: ['GET', 'POST'], allowedHeaders: ['Authorization', 'Content-Type'] });
  app.enableShutdownHooks();
  const host = process.env.K_SERVICE || process.env.VERCEL ? "0.0.0.0" : process.env.HOST ?? "127.0.0.1";
  await app.listen(Number(process.env.PORT ?? 3001), host);
}

void bootstrap();
