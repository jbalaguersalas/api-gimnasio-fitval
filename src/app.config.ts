import {
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/all-exceptions.filter';

export function configureApp(app: INestApplication) {
  app.use(
    helmet({
      // cross-origin: el portfolio despierta la API con fetch desde otro dominio
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      // Swagger (/docs) sirve sus estilos y fuentes desde la propia API: sin "https:" comodín.
      // 'unsafe-inline' en estilos hace falta porque Swagger UI pone estilos en línea.
      contentSecurityPolicy: {
        directives: {
          'font-src': ["'self'", 'data:'],
          'style-src': ["'self'", "'unsafe-inline'"],
        },
      },
    }),
  );

  // La API no usa cámara, micrófono, ubicación ni pagos: se bloquean
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=()',
    );
    next();
  });

  app.enableCors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  });

  app.setGlobalPrefix('api');

  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());
}
