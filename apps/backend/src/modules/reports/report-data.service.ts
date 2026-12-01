import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CollectionSummaryRow,
  ExpenseStatementRow,
  OccupancyReportRow,
  OverdueBalanceRow,
  ReportsOverview,
  TenantRosterRow,
} from '@rent/shared-types';
import type { ReportFilterInput } from '@rent/shared-validation';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import type { SampleReportData } from '../../services/report-document.types.js';

export interface LeaseNoticeData {
  leaseId: string;
  leaseNumber: string;
  generatedAt: string;
  generatedBy: string;
  buildingName: string;
  buildingAddress: string;
  roomNumber: string;
  roomType: string;
  floor: number;
  tenantName: string;
  tenantPhone: string;
  tenantEmail: string | null;
  tenantIdNumber: string | null;
  startDate: string;
  endDate: string;
  monthlyRentCents: number;
  depositCents: number;
  billingDay: number;
  totalChargedCents: number;
  totalPaidCents: number;
  balanceCents: number;
  overdueCharges: Array<{
    periodMonth: string;
    dueDate: string;
    amountCents: number;
    paidCents: number;
    outstandingCents: number;
  }>;
}

/**
 * Retrieves plain JavaScript report datasets from SQLite/Prisma before closing queries.
 */
@Injectable()
export class ReportDataService {
  constructor(private readonly prisma: PrismaService) {}

  async getSampleReportData(generatedBy: string): Promise<SampleReportData> {
    const databaseConfigured = this.prisma.isConfigured();
    let userCount = 0;
    let auditLogCount = 0;

    if (databaseConfigured) {
      const [users, auditLogs] = await Promise.all([
        this.prisma.user.count(),
        this.prisma.auditLog.count(),
      ]);
      userCount = users;
      auditLogCount = auditLogs;
    }

    return {
      generatedAt: new Date().toISOString(),
      generatedBy,
      userCount,
      auditLogCount,
      databaseConfigured,
      items: [
        {
          category: 'Residential Lease',
          description: 'Sample Unit A-101 Monthly Rent',
          units: 1,
          amount: 25000,
        },
        {
          category: 'Commercial Space',
          description: 'Sample Shop G-02 Monthly Rent',
          units: 2,
          amount: 48000,
        },
        {
          category: 'Service Charge',
          description: 'Common Area Maintenance Fee',
          units: 3,
          amount: 9500,
        },
      ],
    };
  }

  async getReportsOverview(filter: ReportFilterInput): Promise<ReportsOverview> {
    const month = filter.month || new Date().toISOString().slice(0, 7);
    const [yearStr, monthStr] = month.split('-');
    const year = Number(yearStr);
    const monthIdx = Number(monthStr) - 1;
    const monthStart = new Date(Date.UTC(year, monthIdx, 1, 0, 0, 0));
    const monthEnd = new Date(Date.UTC(year, monthIdx + 1, 0, 23, 59, 59));
    const now = new Date();

    const buildingFilter = filter.buildingId ? { id: filter.buildingId } : {};

    const [buildings, activeLeases, expenses] = await Promise.all([
      this.prisma.building.findMany({
        where: { deletedAt: null, ...buildingFilter },
        orderBy: [{ code: 'asc' }, { name: 'asc' }],
        include: {
          rooms: {
            where: { deletedAt: null },
            include: {
              leases: {
                where: { deletedAt: null },
                include: {
                  charges: {
                    include: { payments: { select: { amountCents: true } } },
                  },
                  payments: { select: { amountCents: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.lease.findMany({
        where: {
          status: 'ACTIVE',
          deletedAt: null,
          ...(filter.buildingId ? { room: { buildingId: filter.buildingId } } : {}),
        },
        include: {
          tenant: true,
          room: { include: { building: true } },
          charges: {
            where: { status: { not: 'VOID' } },
            include: { payments: { select: { amountCents: true } } },
          },
          payments: { select: { amountCents: true } },
        },
        orderBy: [{ room: { building: { code: 'asc' } } }, { room: { roomNumber: 'asc' } }],
      }),
      this.prisma.expense.findMany({
        where: {
          isVoided: false,
          expenseDate: { gte: monthStart, lte: monthEnd },
          ...(filter.buildingId ? { buildingId: filter.buildingId } : {}),
        },
      }),
    ]);

    const collectionSummary: CollectionSummaryRow[] = [];
    const occupancy: OccupancyReportRow[] = [];

    for (const building of buildings) {
      let billedCents = 0;
      let collectedCents = 0;
      let occupiedRooms = 0;
      let vacantRooms = 0;
      let maintenanceRooms = 0;
      let monthlyPotentialCents = 0;
      let activeContractRentCents = 0;

      for (const room of building.rooms) {
        monthlyPotentialCents += room.monthlyRateCents;
        if (room.status === 'OCCUPIED') occupiedRooms += 1;
        else if (room.status === 'MAINTENANCE') maintenanceRooms += 1;
        else vacantRooms += 1;

        for (const lease of room.leases) {
          if (lease.status === 'ACTIVE') {
            activeContractRentCents += lease.monthlyRentCents;
          }
          for (const charge of lease.charges) {
            if (charge.status === 'VOID' || charge.periodMonth !== month) {
              continue;
            }
            billedCents += charge.amountCents;
            const chargePaid = charge.payments.reduce((sum, p) => sum + p.amountCents, 0);
            collectedCents += Math.min(charge.amountCents, Math.max(0, chargePaid));
          }
        }
      }

      const totalRooms = building.rooms.length;
      collectionSummary.push({
        buildingId: building.id,
        buildingName: building.name,
        buildingCode: building.code,
        billedCents,
        collectedCents,
        outstandingCents: Math.max(0, billedCents - collectedCents),
        collectionRatePercent:
          billedCents > 0 ? Math.round((collectedCents / billedCents) * 1000) / 10 : 100,
      });

      occupancy.push({
        buildingId: building.id,
        buildingName: building.name,
        buildingCode: building.code,
        totalRooms,
        occupiedRooms,
        vacantRooms,
        maintenanceRooms,
        occupancyRatePercent:
          totalRooms > 0 ? Math.round((occupiedRooms / totalRooms) * 1000) / 10 : 0,
        monthlyPotentialCents,
        activeContractRentCents,
      });
    }

    const overdueBalances: OverdueBalanceRow[] = [];
    const tenantRoster: TenantRosterRow[] = [];

    for (const lease of activeLeases) {
      const totalCharged = lease.charges.reduce((sum, c) => sum + c.amountCents, 0);
      const totalPaid = lease.payments.reduce((sum, p) => sum + p.amountCents, 0);
      const balanceCents = totalCharged - totalPaid;

      tenantRoster.push({
        tenantId: lease.tenantId,
        fullName: lease.tenant.fullName,
        phone: lease.tenant.phone,
        email: lease.tenant.email,
        buildingName: lease.room.building.name,
        roomNumber: lease.room.roomNumber,
        leaseNumber: lease.leaseNumber,
        monthlyRentCents: lease.monthlyRentCents,
        balanceCents,
        leaseEndDate: lease.endDate.toISOString(),
      });

      const overdueCharges = lease.charges.filter((c) => {
        if (c.status === 'PAID' || c.dueDate > now) {
          return false;
        }
        const paid = c.payments.reduce((sum, p) => sum + p.amountCents, 0);
        return c.amountCents - paid > 0;
      });

      if (overdueCharges.length > 0) {
        const overdueAmountCents = overdueCharges.reduce((sum, c) => {
          const paid = c.payments.reduce((s, p) => s + p.amountCents, 0);
          return sum + Math.max(0, c.amountCents - paid);
        }, 0);
        const earliest = overdueCharges
          .map((c) => c.dueDate)
          .sort((a, b) => a.getTime() - b.getTime())[0]!;

        overdueBalances.push({
          leaseId: lease.id,
          leaseNumber: lease.leaseNumber,
          buildingName: lease.room.building.name,
          roomNumber: lease.room.roomNumber,
          tenantName: lease.tenant.fullName,
          tenantPhone: lease.tenant.phone,
          overdueChargeCount: overdueCharges.length,
          earliestDueDate: earliest.toISOString(),
          overdueAmountCents,
        });
      }
    }

    overdueBalances.sort((a, b) => b.overdueAmountCents - a.overdueAmountCents);

    const expenseByCategory = new Map<string, { count: number; totalCents: number }>();
    for (const exp of expenses) {
      const prev = expenseByCategory.get(exp.category) ?? { count: 0, totalCents: 0 };
      prev.count += 1;
      prev.totalCents += exp.amountCents;
      expenseByCategory.set(exp.category, prev);
    }

    const expenseSummary: ExpenseStatementRow[] = Array.from(expenseByCategory.entries())
      .map(([category, agg]) => ({
        category,
        expenseCount: agg.count,
        totalAmountCents: agg.totalCents,
      }))
      .sort((a, b) => b.totalAmountCents - a.totalAmountCents);

    return {
      generatedAt: now.toISOString(),
      month,
      collectionSummary,
      overdueBalances,
      occupancy,
      expenseSummary,
      tenantRoster,
    };
  }

  async getLeaseNoticeData(leaseId: string, generatedBy: string): Promise<LeaseNoticeData> {
    const lease = await this.prisma.lease.findFirst({
      where: { id: leaseId, deletedAt: null },
      include: {
        room: { include: { building: true } },
        tenant: true,
        charges: {
          where: { status: { not: 'VOID' } },
          include: { payments: { select: { amountCents: true } } },
          orderBy: { dueDate: 'asc' },
        },
        payments: { select: { amountCents: true } },
      },
    });
    if (!lease) {
      throw new NotFoundException('Lease not found');
    }

    const now = new Date();
    const totalChargedCents = lease.charges.reduce((s, c) => s + c.amountCents, 0);
    const totalPaidCents = lease.payments.reduce((s, p) => s + p.amountCents, 0);

    const overdueCharges = lease.charges
      .map((c) => {
        const paidCents = c.payments.reduce((s, p) => s + p.amountCents, 0);
        return {
          periodMonth: c.periodMonth,
          dueDate: c.dueDate.toISOString().slice(0, 10),
          amountCents: c.amountCents,
          paidCents,
          outstandingCents: Math.max(0, c.amountCents - paidCents),
          rawDue: c.dueDate,
        };
      })
      .filter((c) => c.outstandingCents > 0 && c.rawDue <= now)
      .map(({ rawDue: _ignored, ...rest }) => rest);

    return {
      leaseId: lease.id,
      leaseNumber: lease.leaseNumber,
      generatedAt: now.toISOString(),
      generatedBy,
      buildingName: lease.room.building.name,
      buildingAddress: lease.room.building.address,
      roomNumber: lease.room.roomNumber,
      roomType: lease.room.roomType,
      floor: lease.room.floor,
      tenantName: lease.tenant.fullName,
      tenantPhone: lease.tenant.phone,
      tenantEmail: lease.tenant.email,
      tenantIdNumber: lease.tenant.idNumber,
      startDate: lease.startDate.toISOString().slice(0, 10),
      endDate: lease.endDate.toISOString().slice(0, 10),
      monthlyRentCents: lease.monthlyRentCents,
      depositCents: lease.depositCents,
      billingDay: lease.billingDay,
      totalChargedCents,
      totalPaidCents,
      balanceCents: totalChargedCents - totalPaidCents,
      overdueCharges,
    };
  }
}
