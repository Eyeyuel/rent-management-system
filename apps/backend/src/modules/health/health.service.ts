import { Injectable } from '@nestjs/common';
import type { HealthStatus } from '@rent/shared-types';
import { PrismaService } from '../../database/prisma/prisma.service.js';

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  async getHealth(): Promise<HealthStatus> {
    let database: HealthStatus['database'] = 'not_configured';
    if (this.prisma.isConfigured()) {
      await this.prisma.$queryRaw`SELECT 1`;
      database = 'connected';
    }

    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      database,
    };
  }
}
