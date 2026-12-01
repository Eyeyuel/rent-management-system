import { Test, type TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const mockPrisma = {
      isConfigured: () => false,
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
      ],
    }).compile();

    controller = moduleRef.get(HealthController);
  });

  it('returns ok health status', async () => {
    const result = await controller.getHealth();
    expect(result.status).toBe('ok');
    expect(result.database).toBe('not_configured');
    expect(typeof result.timestamp).toBe('string');
    expect(result.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });
});
