import "reflect-metadata";
import { run } from "@encore.dev/sdk";
import { onShutdown } from "@encore.dev/sdk/shutdown";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";

const app = await NestFactory.create(AppModule);
await app.init();
onShutdown(() => app.close());

// Nest registers its routes on Express. Encore serves that same instance
// on the assigned port and starts the Pub/Sub subscriber.
await run(app.getHttpAdapter().getInstance());
