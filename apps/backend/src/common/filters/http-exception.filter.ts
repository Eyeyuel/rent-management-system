import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { ApiErrorResponse } from '@rent/shared-types';
import type { Response } from 'express';
import { ZodValidationException } from 'nestjs-zod';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    if (exception instanceof ZodValidationException) {
      const zodError = exception.getZodError() as {
        issues?: Array<{ path: Array<string | number>; message: string }>;
      };
      const body: ApiErrorResponse = {
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Validation failed',
        errors: (zodError.issues ?? []).map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      };
      response.status(HttpStatus.BAD_REQUEST).json(body);
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const exceptionResponse = exception.getResponse();
      const message =
        typeof exceptionResponse === 'string'
          ? exceptionResponse
          : typeof exceptionResponse === 'object' &&
              exceptionResponse !== null &&
              'message' in exceptionResponse
            ? String(
                Array.isArray((exceptionResponse as { message: unknown }).message)
                  ? (exceptionResponse as { message: unknown[] }).message.join(', ')
                  : (exceptionResponse as { message: unknown }).message,
              )
            : exception.message;

      const body: ApiErrorResponse = {
        statusCode: status,
        message,
      };
      response.status(status).json(body);
      return;
    }

    const body: ApiErrorResponse = {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
    };
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json(body);
  }
}
