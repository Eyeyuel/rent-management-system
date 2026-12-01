import { Body, Controller, type INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { API_HEADERS } from '@rent/shared-config';
import { loginSchema } from '@rent/shared-validation';
import { createZodDto } from 'nestjs-zod';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { resetBackendConfigForTests } from '../src/config/env.js';
import { Public } from '../src/modules/auth/public.decorator.js';

class TestLoginDto extends createZodDto(loginSchema) {}

@Controller('test-validation')
class TestValidationController {
  @Public()
  @Post()
  echo(@Body() body: TestLoginDto) {
    return body;
  }
}

describe('Backend App (e2e)', () => {
  let app: INestApplication;
  const originalEnv = { ...process.env };
  const testToken = 'e2e-test-app-token';

  beforeAll(async () => {
    resetBackendConfigForTests();
    process.env.NODE_ENV = 'test';
    process.env.API_TOKEN = testToken;
    delete process.env.DATABASE_URL;
    delete process.env.USER_DATA_PATH;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [TestValidationController],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    process.env = originalEnv;
    resetBackendConfigForTests();
  });

  it('rejects GET /health without X-App-Token', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];
    await request(server).get('/health').expect(401);
  });

  it('rejects GET /health with wrong X-App-Token', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];
    await request(server).get('/health').set(API_HEADERS.appToken, 'bad-token').expect(401);
  });

  it('returns 200 OK on GET /health with valid X-App-Token', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];
    const response = await request(server)
      .get('/health')
      .set(API_HEADERS.appToken, testToken)
      .expect(200);

    expect(response.body).toMatchObject({
      status: 'ok',
      database: 'not_configured',
    });
  });

  it('rejects GET /auth/me without Bearer token', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];
    await request(server).get('/auth/me').set(API_HEADERS.appToken, testToken).expect(401);
  });

  it('validates DTOs with APP_PIPE ZodValidationPipe and formats errors via AllExceptionsFilter', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];

    const invalidRes = await request(server)
      .post('/test-validation')
      .set(API_HEADERS.appToken, testToken)
      .send({ username: '', password: '' })
      .expect(400);

    expect(invalidRes.body).toMatchObject({
      statusCode: 400,
      message: 'Validation failed',
    });
    expect(Array.isArray(invalidRes.body.errors)).toBe(true);
    expect(invalidRes.body.errors.length).toBeGreaterThan(0);

    const validRes = await request(server)
      .post('/test-validation')
      .set(API_HEADERS.appToken, testToken)
      .send({ username: ' admin ', password: 'secret' })
      .expect(201);

    expect(validRes.body).toEqual({
      username: 'admin',
      password: 'secret',
    });
  });
});
