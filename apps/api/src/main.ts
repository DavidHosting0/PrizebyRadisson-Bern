import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { isExtensionOrigin } from './common/extension-origin';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api/v1');
  const allowedOrigins = process.env.WEB_ORIGIN?.split(',').map((o) => o.trim()).filter(Boolean) ?? [];
  app.enableCors({
    origin: (origin, cb) => {
      // Server-to-server / curl / mobile webview (no Origin header).
      if (!origin) return cb(null, true);
      // Configured web origins (e.g. https://prizebern.com).
      if (allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return cb(null, true);
      }
      // Our browser extension and its content scripts in EMMA — JWT still required for app APIs.
      if (isExtensionOrigin(origin)) return cb(null, true);
      // Deny without throwing — `cb(Error)` becomes a logged HTTP 500 for every
      // stray browser / extension probe (Google, ImmoScout, …).
      return cb(null, false);
    },
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  const port = process.env.PORT ?? 3001;
  // On the server only nginx (same machine) may reach the API, so nobody can go around HTTPS.
  // In development it stays reachable from other devices, e.g. a phone in the same Wi-Fi.
  const host = process.env.API_HOST || (process.env.NODE_ENV === 'production' ? '127.0.0.1' : undefined);
  await (host ? app.listen(port, host) : app.listen(port));
  console.log(`API listening on http://${host ?? 'localhost'}:${port}/api/v1`);
}

bootstrap();
