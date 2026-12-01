import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

const MAX_JSON_BODY_LIMIT = '15mb';

/**
 * Applies defensive HTTP headers and bounded JSON payload parsing to Nest Express.
 */
export function configureBackendSecurity(app: NestExpressApplication): void {
  app.disable('x-powered-by');
  app.useBodyParser('json', { limit: MAX_JSON_BODY_LIMIT });

  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (req.path.startsWith('/auth')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });
}
