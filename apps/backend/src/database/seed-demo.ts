import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { ETHIOPIAN_BANKS } from '@rent/shared-types';
import { buildLeaseInvoiceSchedule } from '@rent/shared-utils';
import { hashPassword } from '../modules/auth/password.util.js';
import { runPrismaMigrateDeploy } from './prisma/migration-runner.js';
import {
  DEMO_BUILDING_BLUEPRINTS,
  DEMO_EXPENSE_TEMPLATES,
  DEMO_TENANT_NAMES,
  HISTORICAL_TENANT_NAMES,
  PAYMENT_METHODS_ROTATION,
} from './seed-demo.data.js';
import { applySqlitePragmas, ensureSqliteConnectionLimit } from './sqlite/sqlite-pragmas.js';

const APP_DATA_FOLDER_NAME = 'Rent Management System';
const MONTHS_HISTORY = 24;

export interface SeedDemoOptions {
  databaseUrl?: string;
  reset?: boolean;
  now?: Date;
}

export interface SeedDemoSummary {
  databaseUrl: string;
  skipped: boolean;
  usersCreated: number;
  buildingsCreated: number;
  roomsCreated: number;
  tenantsCreated: number;
  leasesCreated: number;
  chargesCreated: number;
  paymentsCreated: number;
  expensesCreated: number;
  auditLogsCreated: number;
}

function createSeededRng(initialSeed: number): () => number {
  let state = initialSeed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function resolveDefaultDesktopDbUrl(): string {
  let userDataDir: string;
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    userDataDir = path.join(appData, APP_DATA_FOLDER_NAME);
  } else if (process.platform === 'darwin') {
    userDataDir = path.join(os.homedir(), 'Library', 'Application Support', APP_DATA_FOLDER_NAME);
  } else {
    const configHome = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
    userDataDir = path.join(configHome, APP_DATA_FOLDER_NAME);
  }

  const dbPath = path.join(userDataDir, 'database', 'app.db').replace(/\\/g, '/');
  return ensureSqliteConnectionLimit(`file:${dbPath}`);
}

function monthStartUtc(anchor: Date, monthsAgo: number): Date {
  return new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - monthsAgo, 1, 0, 0, 0));
}

function monthEndUtc(anchor: Date, monthsAgo: number): Date {
  return new Date(
    Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - monthsAgo + 1, 0, 23, 59, 59),
  );
}

function toPeriodMonth(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function clampDayInPeriod(periodMonth: string, day: number, hour = 10): Date {
  const [yearStr, monthStr] = periodMonth.split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthStr) - 1;
  const maxDay = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const safeDay = Math.min(Math.max(1, day), maxDay);
  return new Date(Date.UTC(year, monthIdx, safeDay, hour, 0, 0));
}

function dateInCurrentMonth(anchor: Date, daySeed: number, hour: number): Date {
  const maxDay = Math.max(1, anchor.getUTCDate());
  const day = (daySeed % maxDay) + 1;
  const dt = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), day, hour, 0, 0));
  if (dt > anchor) {
    return new Date(Math.max(monthStartUtc(anchor, 0).getTime(), anchor.getTime() - 3_600_000));
  }
  return dt;
}

function daysBefore(anchor: Date, days: number, hour = 11): Date {
  const dt = new Date(anchor.getTime() - days * 86_400_000);
  dt.setUTCHours(hour, 15, 0, 0);
  return dt;
}

function makeCode(prefix: string, date: Date, index: number): string {
  const stamp = date.toISOString().slice(0, 10).replaceAll('-', '');
  const seq = String(index).padStart(4, '0');
  const rand = crypto.randomBytes(1).toString('hex').toUpperCase();
  return `${prefix}-${stamp}-${seq}${rand}`;
}

async function clearExistingDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.auditLog.deleteMany();
    await tx.notificationLog.deleteMany();
    await tx.session.deleteMany();
    await tx.paymentEntry.deleteMany({ where: { relatedEntryId: { not: null } } });
    await tx.paymentEntry.deleteMany();
    await tx.chargeLineItem.deleteMany();
    await tx.rentCharge.deleteMany();
    await tx.expense.deleteMany();
    await tx.leaseUtilityConfig.deleteMany();
    await tx.lease.deleteMany();
    await tx.tenantDocument.deleteMany();
    await tx.tenant.deleteMany();
    await tx.room.deleteMany();
    await tx.utilityTemplate.deleteMany();
    await tx.building.deleteMany();
    await tx.user.deleteMany();
  });
}

export async function seedDemoDatabase(options: SeedDemoOptions = {}): Promise<SeedDemoSummary> {
  const rawUrl = options.databaseUrl ?? process.env.DATABASE_URL ?? resolveDefaultDesktopDbUrl();
  const databaseUrl = ensureSqliteConnectionLimit(rawUrl);
  const now = options.now ?? new Date();
  const rand = createSeededRng(20261202);

  await runPrismaMigrateDeploy({ databaseUrl });

  const prisma = new PrismaClient({
    datasources: {
      db: { url: databaseUrl },
    },
  });

  try {
    await applySqlitePragmas(prisma);

    if (options.reset) {
      await clearExistingDatabase(prisma);
    } else {
      const existingSentinel = await prisma.building.findFirst({
        where: { code: 'BLD-BOLE', deletedAt: null },
        select: { id: true },
      });
      if (existingSentinel) {
        return {
          databaseUrl,
          skipped: true,
          usersCreated: 0,
          buildingsCreated: 0,
          roomsCreated: 0,
          tenantsCreated: 0,
          leasesCreated: 0,
          chargesCreated: 0,
          paymentsCreated: 0,
          expensesCreated: 0,
          auditLogsCreated: 0,
        };
      }
    }

    // 1. Seed Users (admin / adminadmin + accountant + staff)
    const [adminHash, acctHash, staffHash] = await Promise.all([
      hashPassword('adminadmin'),
      hashPassword('accountant123'),
      hashPassword('staff123'),
    ]);

    const adminUser = await prisma.user.create({
      data: {
        username: 'admin',
        fullName: 'System Administrator',
        role: 'ADMIN',
        isActive: true,
        passwordHash: adminHash.passwordHash,
        passwordSalt: adminHash.passwordSalt,
        createdAt: monthStartUtc(now, 23),
      },
    });

    const accountantUser = await prisma.user.create({
      data: {
        username: 'accountant',
        fullName: 'Hanna Girma',
        role: 'ACCOUNTANT',
        isActive: true,
        passwordHash: acctHash.passwordHash,
        passwordSalt: acctHash.passwordSalt,
        createdAt: monthStartUtc(now, 23),
      },
    });

    const staffUser = await prisma.user.create({
      data: {
        username: 'staff',
        fullName: 'Bereket Tadesse',
        role: 'STAFF',
        isActive: true,
        passwordHash: staffHash.passwordHash,
        passwordSalt: staffHash.passwordSalt,
        createdAt: monthStartUtc(now, 22),
      },
    });

    const actorIds = [adminUser.id, accountantUser.id, staffUser.id];
    const usersCreated = 3;

    // Track seeded counts
    let buildingsCreated = 0;
    let roomsCreated = 0;
    let tenantsCreated = 0;
    let leasesCreated = 0;
    let chargesCreated = 0;
    let paymentsCreated = 0;
    let expensesCreated = 0;
    let auditLogsCreated = 0;

    interface ActiveLeaseSeedContext {
      leaseId: string;
      leaseNumber: string;
      buildingId: string;
      buildingName: string;
      roomId: string;
      roomNumber: string;
      roomSizeSqm: number | null;
      tenantName: string;
      startDate: Date;
      endDate: Date;
      monthlyRentCents: number;
      billingDay: number;
      paymentFrequencyMonths: number;
      vatEnabled: boolean;
      withholdingRateBps: number;
      status: 'ACTIVE' | 'ENDED' | 'TERMINATED';
      leaseIdx: number;
      configs: Array<{
        id: string;
        name: string;
        lineType: 'UTILITY' | 'SERVICE_FEE';
        billingMode: 'FIXED' | 'PER_SQM';
        fixedAmountCents: number;
        unitRateCents: number;
      }>;
    }

    const seededBuildings: Array<{ id: string; name: string; code: string }> = [];
    const leaseContexts: ActiveLeaseSeedContext[] = [];

    let tenantCursor = 0;
    let historicalCursor = 0;
    let leaseSeq = 1;

    // 2. Seed Buildings, Utility Templates, Rooms, Tenants & Leases (Active + Historical)
    for (const [bIdx, bPrint] of DEMO_BUILDING_BLUEPRINTS.entries()) {
      const buildingCreatedAt = monthStartUtc(now, 23);
      const building = await prisma.building.create({
        data: {
          name: bPrint.name,
          code: bPrint.code,
          address: bPrint.address,
          totalFloors: bPrint.totalFloors,
          defaultVatEnabled: bPrint.defaultVatEnabled,
          defaultWithholdingRateBps: bPrint.defaultWithholdingRateBps,
          notes: bPrint.notes,
          createdAt: buildingCreatedAt,
        },
      });
      buildingsCreated += 1;
      seededBuildings.push({ id: building.id, name: building.name, code: building.code });

      const templates = [];
      for (const uPrint of bPrint.utilities) {
        const tpl = await prisma.utilityTemplate.create({
          data: {
            buildingId: building.id,
            name: uPrint.name,
            lineType: uPrint.lineType,
            billingMode: uPrint.billingMode,
            defaultAmountCents: uPrint.defaultAmountCents,
            unitLabel: uPrint.unitLabel ?? null,
            unitRateCents: uPrint.unitRateCents ?? 0,
            isActive: true,
            createdAt: buildingCreatedAt,
          },
        });
        templates.push(tpl);
      }

      const relativeBillingDay = (offsetDays: number): number =>
        new Date(
          Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays),
        ).getUTCDate();
      const billingDays = [
        relativeBillingDay(0),
        relativeBillingDay(2),
        relativeBillingDay(6),
        15,
        25,
      ];

      for (const [rIdx, rPrint] of bPrint.rooms.entries()) {
        const room = await prisma.room.create({
          data: {
            buildingId: building.id,
            roomNumber: rPrint.roomNumber,
            floor: rPrint.floor,
            roomType: rPrint.roomType,
            sizeSqm: rPrint.sizeSqm,
            monthlyRateCents: rPrint.monthlyRateCents,
            status: rPrint.targetStatus,
            notes: rPrint.notes,
            createdAt: buildingCreatedAt,
          },
        });
        roomsCreated += 1;

        // Seed a closed historical lease on early rooms / some vacant rooms for 2-year turnover realism
        if (rIdx % 4 === 0 && historicalCursor < HISTORICAL_TENANT_NAMES.length) {
          const histBlueprint = HISTORICAL_TENANT_NAMES[historicalCursor]!;
          historicalCursor += 1;

          const histTenant = await prisma.tenant.create({
            data: {
              buildingId: building.id,
              fullName: histBlueprint.fullName,
              phone: histBlueprint.phone,
              email: histBlueprint.email,
              idNumber: histBlueprint.idNumber,
              emergencyContact: histBlueprint.emergencyContact,
              isActive: false,
              createdAt: monthStartUtc(now, 23),
            },
          });
          tenantsCreated += 1;

          const histStart = monthStartUtc(now, 23);
          const histEnd = monthEndUtc(now, 13);
          const isTerminated = historicalCursor % 2 === 0;
          const leaseNumber = `LSE-${histStart.getUTCFullYear()}-${String(leaseSeq).padStart(4, '0')}`;
          leaseSeq += 1;

          const histLease = await prisma.lease.create({
            data: {
              leaseNumber,
              roomId: room.id,
              tenantId: histTenant.id,
              startDate: histStart,
              endDate: histEnd,
              monthlyRentCents: Math.round(rPrint.monthlyRateCents * 0.9),
              depositCents: Math.round(rPrint.monthlyRateCents * 0.9),
              billingDay: billingDays[(rIdx + bIdx) % billingDays.length]!,
              vatEnabled: bPrint.defaultVatEnabled,
              withholdingRateBps: bPrint.defaultWithholdingRateBps,
              status: isTerminated ? 'TERMINATED' : 'ENDED',
              terminatedAt: isTerminated ? monthEndUtc(now, 14) : null,
              terminationReason: isTerminated
                ? 'Tenant relocated to a larger regional headquarters'
                : null,
              createdAt: histStart,
              utilities: {
                create: templates.map((tpl) => ({
                  utilityTemplateId: tpl.id,
                  name: tpl.name,
                  lineType: tpl.lineType,
                  billingMode: tpl.billingMode,
                  fixedAmountCents: tpl.defaultAmountCents,
                  unitLabel: tpl.unitLabel,
                  unitRateCents: tpl.unitRateCents,
                  lastMeterReading: null,
                  isEnabled: true,
                })),
              },
            },
            include: { utilities: true },
          });
          leasesCreated += 1;

          leaseContexts.push({
            leaseId: histLease.id,
            leaseNumber: histLease.leaseNumber,
            buildingId: building.id,
            buildingName: building.name,
            roomId: room.id,
            roomNumber: room.roomNumber,
            roomSizeSqm: room.sizeSqm ?? null,
            tenantName: histTenant.fullName,
            startDate: histLease.startDate,
            endDate: isTerminated ? (histLease.terminatedAt ?? histEnd) : histEnd,
            monthlyRentCents: histLease.monthlyRentCents,
            billingDay: histLease.billingDay,
            paymentFrequencyMonths: 1,
            vatEnabled: histLease.vatEnabled,
            withholdingRateBps: histLease.withholdingRateBps,
            status: isTerminated ? 'TERMINATED' : 'ENDED',
            leaseIdx: leaseSeq - 1,
            configs: histLease.utilities.map((u) => ({
              id: u.id,
              name: u.name,
              lineType: u.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY',
              billingMode: u.billingMode,
              fixedAmountCents: u.fixedAmountCents,
              unitRateCents: u.unitRateCents,
            })),
          });
        }

        if (rPrint.targetStatus !== 'OCCUPIED') {
          continue;
        }

        const tBlueprint = DEMO_TENANT_NAMES[tenantCursor % DEMO_TENANT_NAMES.length]!;
        tenantCursor += 1;

        // Stagger active lease start dates across the last 23 months so revenue grows realistically
        const cohortMonthsAgo = [22, 18, 15, 11, 8, 5][(tenantCursor + bIdx) % 6]!;
        const startDate = monthStartUtc(now, cohortMonthsAgo);
        const endDate = new Date(
          Date.UTC(startDate.getUTCFullYear() + 2, startDate.getUTCMonth(), 28, 23, 59, 59),
        );
        const leaseNumber = `LSE-${startDate.getUTCFullYear()}-${String(leaseSeq).padStart(4, '0')}`;
        leaseSeq += 1;

        const tenant = await prisma.tenant.create({
          data: {
            buildingId: building.id,
            fullName: tBlueprint.fullName,
            phone: tBlueprint.phone,
            email: tBlueprint.email,
            idNumber: tBlueprint.idNumber,
            emergencyContact: tBlueprint.emergencyContact,
            isActive: true,
            createdAt: startDate,
          },
        });
        tenantsCreated += 1;

        // Give one residential suite custom VAT override so mixed lease tax configs exist in demo
        const customVatOverride = bIdx === 2 && rIdx === 1 ? true : bPrint.defaultVatEnabled;
        const paymentFrequencyMonths = [1, 3, 1, 6, 3, 1][(tenantCursor + bIdx) % 6]!;
        const leaseBillingDay = billingDays[(rIdx + bIdx) % billingDays.length]!;
        // Align startDate day-of-month with leaseBillingDay so 10-day reminders hit current cycles cleanly
        startDate.setUTCDate(
          Math.min(
            leaseBillingDay,
            new Date(
              Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth() + 1, 0),
            ).getUTCDate(),
          ),
        );

        const activeLease = await prisma.lease.create({
          data: {
            leaseNumber,
            roomId: room.id,
            tenantId: tenant.id,
            startDate,
            endDate,
            monthlyRentCents: rPrint.monthlyRateCents,
            depositCents: rPrint.monthlyRateCents,
            billingDay: leaseBillingDay,
            paymentFrequencyMonths,
            vatEnabled: customVatOverride,
            withholdingRateBps: bPrint.defaultWithholdingRateBps,
            status: 'ACTIVE',
            createdAt: startDate,
            utilities: {
              create: templates.map((tpl) => ({
                utilityTemplateId: tpl.id,
                name: tpl.name,
                lineType: tpl.lineType,
                billingMode: tpl.billingMode,
                fixedAmountCents: tpl.defaultAmountCents,
                unitLabel: tpl.unitLabel,
                unitRateCents: tpl.unitRateCents,
                lastMeterReading: null,
                isEnabled: true,
              })),
            },
          },
          include: { utilities: true },
        });
        leasesCreated += 1;

        leaseContexts.push({
          leaseId: activeLease.id,
          leaseNumber: activeLease.leaseNumber,
          buildingId: building.id,
          buildingName: building.name,
          roomId: room.id,
          roomNumber: room.roomNumber,
          roomSizeSqm: room.sizeSqm ?? null,
          tenantName: tenant.fullName,
          startDate: activeLease.startDate,
          endDate: activeLease.endDate,
          monthlyRentCents: activeLease.monthlyRentCents,
          billingDay: activeLease.billingDay,
          paymentFrequencyMonths: activeLease.paymentFrequencyMonths,
          vatEnabled: activeLease.vatEnabled,
          withholdingRateBps: activeLease.withholdingRateBps,
          status: 'ACTIVE',
          leaseIdx: leaseSeq - 1,
          configs: activeLease.utilities.map((u) => ({
            id: u.id,
            name: u.name,
            lineType: u.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY',
            billingMode: u.billingMode,
            fixedAmountCents: u.fixedAmountCents,
            unitRateCents: u.unitRateCents,
          })),
        });
      }
    }

    // 3. Seed Full Upfront Invoice Schedules for Every Lease + Payments & Expenses
    let paymentSeq = 1;
    let expenseSeq = 1;
    const tenDaysFromNow = daysBefore(now, -10, 23);
    const sixtyDaysAgo = daysBefore(now, 60, 0);

    for (const ctx of leaseContexts) {
      const schedule = buildLeaseInvoiceSchedule({
        startDate: ctx.startDate,
        endDate: ctx.endDate,
        paymentFrequencyMonths: ctx.paymentFrequencyMonths,
        billingDay: ctx.billingDay,
        monthlyRentCents: ctx.monthlyRentCents,
        vatEnabled: ctx.vatEnabled,
        withholdingRateBps: ctx.withholdingRateBps,
        roomSizeSqm: ctx.roomSizeSqm ?? 50,
        utilities: ctx.configs.map((cfg) => ({
          id: cfg.id,
          name: cfg.name,
          lineType: cfg.lineType,
          billingMode: cfg.billingMode,
          fixedAmountCents: cfg.fixedAmountCents,
          unitRateCents: cfg.unitRateCents,
          isEnabled: true,
        })),
      });

      await prisma.$transaction(async (tx) => {
        for (const [invIdx, inv] of schedule.entries()) {
          const rawDueDate = new Date(inv.dueDate);
          const isFutureScheduled = rawDueDate > now;
          const isWithin10Days = rawDueDate >= now && rawDueDate <= tenDaysFromNow;
          const isRecentWindow = rawDueDate >= sixtyDaysAgo && rawDueDate <= now;
          const chargeCreatedAt = ctx.startDate < now ? ctx.startDate : now;

          let paymentPlan: 'FULL' | 'UNPAID' | 'REVERSED';
          if (ctx.status !== 'ACTIVE') {
            paymentPlan = 'FULL';
          } else if (isFutureScheduled || isWithin10Days) {
            paymentPlan = 'UNPAID';
          } else if (isRecentWindow) {
            // Keep selected recent invoices unpaid so overdue aging balances are populated, pay the rest
            const mod = (ctx.leaseIdx + invIdx) % 5;
            paymentPlan = mod === 0 || mod === 1 ? 'UNPAID' : 'FULL';
          } else if (invIdx === 2 && ctx.leaseIdx % 7 === 0) {
            paymentPlan = 'REVERSED';
          } else {
            paymentPlan = 'FULL';
          }

          const chargeStatus: 'OPEN' | 'PAID' = paymentPlan === 'FULL' ? 'PAID' : 'OPEN';
          const charge = await tx.rentCharge.create({
            data: {
              leaseId: ctx.leaseId,
              periodMonth: inv.periodMonth,
              periodStartDate: new Date(inv.periodStartDate),
              periodEndDate: new Date(inv.periodEndDate),
              cycleMonths: inv.cycleMonths,
              dueDate: rawDueDate,
              baseRentCents: inv.baseRentCents,
              utilitiesTotalCents: inv.utilitiesTotalCents,
              vatRateBps: inv.vatRateBps,
              vatCents: inv.vatCents,
              withholdingRateBps: inv.withholdingRateBps,
              withholdingCents: inv.withholdingCents,
              amountCents: inv.amountCents,
              status: chargeStatus,
              createdAt: chargeCreatedAt,
              lineItems: {
                create: inv.lineItems.map((line) => ({
                  leaseUtilityConfigId: line.leaseUtilityConfigId,
                  lineType: line.lineType,
                  label: line.label,
                  quantity: line.quantity,
                  unitRateCents: line.unitRateCents,
                  amountCents: line.amountCents,
                  notes: line.notes,
                  createdAt: chargeCreatedAt,
                })),
              },
            },
          });
          chargesCreated += 1;

          const payMethod =
            PAYMENT_METHODS_ROTATION[(ctx.leaseIdx + invIdx) % PAYMENT_METHODS_ROTATION.length]!;
          const recorderId = actorIds[(ctx.leaseIdx + invIdx) % actorIds.length]!;

          if (paymentPlan === 'FULL') {
            const candidatePaidAt =
              rawDueDate.getUTCMonth() === now.getUTCMonth() &&
              rawDueDate.getUTCFullYear() === now.getUTCFullYear()
                ? dateInCurrentMonth(now, ctx.leaseIdx + 1, 9 + (ctx.leaseIdx % 4))
                : clampDayInPeriod(
                    inv.periodMonth,
                    Math.min(27, ctx.billingDay + ((ctx.leaseIdx % 4) + 1)),
                    14,
                  );
            const safePaidAt = candidatePaidAt > now ? now : candidatePaidAt;

            const seededBankName =
              payMethod === 'BANK_TRANSFER'
                ? ETHIOPIAN_BANKS[(ctx.leaseIdx + invIdx) % ETHIOPIAN_BANKS.length]!
                : payMethod === 'CHECK'
                  ? ETHIOPIAN_BANKS[(ctx.leaseIdx + invIdx + 3) % ETHIOPIAN_BANKS.length]!
                  : payMethod === 'MOBILE_MONEY'
                    ? (ctx.leaseIdx + invIdx) % 2 === 0
                      ? 'Telebirr'
                      : 'CBE Birr'
                    : null;
            const seededChequeNumber =
              payMethod === 'CHECK' ? `CHQ-${String(10000 + paymentSeq)}` : null;
            const seededDepositDate =
              payMethod === 'BANK_TRANSFER' || payMethod === 'CHECK' ? safePaidAt : null;

            await tx.paymentEntry.create({
              data: {
                entryNumber: makeCode('PAY', safePaidAt, paymentSeq++),
                entryType: 'PAYMENT',
                leaseId: ctx.leaseId,
                chargeId: charge.id,
                amountCents: inv.amountCents,
                paymentMethod: payMethod,
                bankName: seededBankName,
                chequeNumber: seededChequeNumber,
                referenceNumber:
                  payMethod === 'CASH'
                    ? null
                    : payMethod === 'BANK_TRANSFER'
                      ? `FT-${inv.periodMonth.replace('-', '')}-${String(paymentSeq).padStart(4, '0')}`
                      : `TXN-${inv.periodMonth.replace('-', '')}-${String(paymentSeq).padStart(4, '0')}`,
                paidAt: safePaidAt,
                depositDate: seededDepositDate,
                recordedByUserId: recorderId,
                createdAt: safePaidAt,
              },
            });
            paymentsCreated += 1;
          } else if (paymentPlan === 'REVERSED') {
            const paidAt = clampDayInPeriod(inv.periodMonth, Math.min(25, ctx.billingDay + 2), 11);
            const revAt = clampDayInPeriod(inv.periodMonth, Math.min(27, ctx.billingDay + 4), 15);
            const safePaidAt = paidAt > now ? now : paidAt;
            const safeRevAt = revAt > now ? now : revAt;

            const orig = await tx.paymentEntry.create({
              data: {
                entryNumber: makeCode('PAY', safePaidAt, paymentSeq++),
                entryType: 'PAYMENT',
                leaseId: ctx.leaseId,
                chargeId: charge.id,
                amountCents: inv.amountCents,
                paymentMethod: 'BANK_TRANSFER',
                bankName: 'Commercial Bank of Ethiopia',
                referenceNumber: `DUP-${inv.periodMonth.replace('-', '')}`,
                paidAt: safePaidAt,
                depositDate: safePaidAt,
                recordedByUserId: staffUser.id,
                createdAt: safePaidAt,
              },
            });
            await tx.paymentEntry.create({
              data: {
                entryNumber: makeCode('REV', safeRevAt, paymentSeq++),
                entryType: 'REVERSAL',
                leaseId: ctx.leaseId,
                chargeId: charge.id,
                relatedEntryId: orig.id,
                amountCents: -inv.amountCents,
                paymentMethod: 'BANK_TRANSFER',
                paidAt: safeRevAt,
                reason: 'Duplicate bank slip entry reversed',
                recordedByUserId: accountantUser.id,
                createdAt: safeRevAt,
              },
            });
            paymentsCreated += 2;
          }
        }
      });
    }

    // Flag 1 active overdue lease in each of the first 2 buildings as Under Litigation, and seed Security Deposits
    const seenLitigationBuildings = new Set<string>();
    const overdueLeaseRows = await prisma.lease.findMany({
      where: {
        status: 'ACTIVE',
        deletedAt: null,
        charges: {
          some: {
            status: 'OPEN',
            dueDate: { lte: now },
          },
        },
      },
      include: { room: { select: { buildingId: true } } },
      orderBy: { createdAt: 'asc' },
    });

    for (const overdueRow of overdueLeaseRows) {
      if (seenLitigationBuildings.has(overdueRow.room.buildingId)) continue;
      if (seenLitigationBuildings.size >= 2) break;
      seenLitigationBuildings.add(overdueRow.room.buildingId);
      await prisma.lease.update({
        where: { id: overdueRow.id },
        data: {
          isUnderLitigation: true,
          litigationSince: daysBefore(now, 30, 10),
          litigationNotes: 'Escalated to legal counsel after extended arrears.',
        },
      });
    }

    for (const [depIdx, ctx] of leaseContexts
      .filter((l) => l.status === 'ACTIVE')
      .slice(0, 3)
      .entries()) {
      const depPaidAt = dateInCurrentMonth(now, Math.min(28, 2 + depIdx * 3), 10);
      const safeDepPaidAt = depPaidAt > now ? now : depPaidAt;
      const bank = depIdx % 2 === 0 ? 'Commercial Bank of Ethiopia' : 'Awash Bank';
      await prisma.paymentEntry.create({
        data: {
          entryNumber: makeCode('DEP', safeDepPaidAt, paymentSeq++),
          entryType: 'DEPOSIT',
          leaseId: ctx.leaseId,
          chargeId: null,
          amountCents: ctx.monthlyRentCents,
          paymentMethod: 'BANK_TRANSFER',
          bankName: bank,
          referenceNumber: `DEP-${String(1000 + depIdx)}`,
          paidAt: safeDepPaidAt,
          depositDate: safeDepPaidAt,
          reason: 'Security deposit / guarantee received',
          recordedByUserId: adminUser.id,
          createdAt: safeDepPaidAt,
        },
      });
      paymentsCreated += 1;
    }

    // Seed 1-2 realistic expenses per building per month across 24-month history
    for (let mOffset = MONTHS_HISTORY - 1; mOffset >= 0; mOffset -= 1) {
      const pStart = monthStartUtc(now, mOffset);
      const periodMonth = toPeriodMonth(pStart);

      await prisma.$transaction(async (tx) => {
        for (const [bIdx, b] of seededBuildings.entries()) {
          const countForBuilding = mOffset <= 1 ? 2 : 1;
          for (let eIdx = 0; eIdx < countForBuilding; eIdx += 1) {
            const tpl =
              DEMO_EXPENSE_TEMPLATES[(mOffset + bIdx + eIdx) % DEMO_EXPENSE_TEMPLATES.length]!;
            const rawExpenseDate =
              mOffset === 0
                ? dateInCurrentMonth(now, bIdx + eIdx, 10 + eIdx * 2)
                : mOffset === 1 && eIdx === 1
                  ? clampDayInPeriod(periodMonth, 22 + bIdx, 15)
                  : clampDayInPeriod(periodMonth, 6 + ((bIdx * 5 + eIdx * 9) % 20), 15);
            const expenseDate = rawExpenseDate > now ? now : rawExpenseDate;
            const amountCents =
              Math.round((tpl.minCents + rand() * (tpl.maxCents - tpl.minCents)) / 1000) * 1000;
            const isVoided = mOffset === 4 && bIdx === 0 && eIdx === 0;

            await tx.expense.create({
              data: {
                expenseNumber: makeCode('EXP', expenseDate, expenseSeq++),
                buildingId: b.id,
                title: tpl.title,
                category: tpl.category,
                amountCents,
                expenseDate,
                vendor: tpl.vendor,
                receiptRef: `INV-VND-${expenseSeq}`,
                isVoided,
                voidReason: isVoided ? 'Duplicate vendor invoice entry' : null,
                voidedAt: isVoided ? daysBefore(expenseDate, -1, 10) : null,
                recordedByUserId: accountantUser.id,
                createdAt: expenseDate,
              },
            });
            expensesCreated += 1;
          }
        }
      });
    }

    // 4. Add recent ledger adjustment sample on the first active lease
    await prisma.$transaction(async (tx) => {
      if (leaseContexts[0]) {
        const adjDate = daysBefore(now, 4, 16);
        await tx.paymentEntry.create({
          data: {
            entryNumber: makeCode('ADJ', adjDate, paymentSeq++),
            entryType: 'ADJUSTMENT',
            leaseId: leaseContexts[0].leaseId,
            amountCents: 25_000,
            paymentMethod: 'BANK_TRANSFER',
            paidAt: adjDate,
            reason: 'Goodwill credit adjustment applied by Accountant',
            recordedByUserId: accountantUser.id,
            createdAt: adjDate,
          },
        });
        paymentsCreated += 1;
      }

      // Seed representative AuditLog & NotificationLog history
      const auditSamples: Array<{
        action: string;
        entityType: string;
        entityId?: string;
        userId: string;
        occurredAt: Date;
        metadata: string;
      }> = [
        {
          action: 'USER_LOGIN',
          entityType: 'User',
          entityId: adminUser.id,
          userId: adminUser.id,
          occurredAt: daysBefore(now, 1, 8),
          metadata: JSON.stringify({ username: 'admin', demoSeed: true }),
        },
        {
          action: 'LEASE_CREATE',
          entityType: 'Lease',
          userId: adminUser.id,
          occurredAt: daysBefore(now, 2, 9),
          metadata: JSON.stringify({ leaseCount: leasesCreated, scheduledCharges: chargesCreated }),
        },
        {
          action: 'PAYMENT_RECORD',
          entityType: 'PaymentEntry',
          userId: staffUser.id,
          occurredAt: daysBefore(now, 3, 14),
          metadata: JSON.stringify({ channel: 'BANK_TRANSFER' }),
        },
      ];

      for (const audit of auditSamples) {
        await tx.auditLog.create({
          data: {
            action: audit.action,
            entityType: audit.entityType,
            entityId: audit.entityId ?? null,
            performedByUserId: audit.userId,
            createdAt: audit.occurredAt,
            metadata: audit.metadata,
          },
        });
        auditLogsCreated += 1;
      }

      await tx.notificationLog.createMany({
        data: [
          {
            channel: 'SMS',
            recipient: '+251911204411',
            subject: 'Monthly Rent Statement Ready',
            message: 'Your itemized rent & utilities statement is ready at the management office.',
            status: 'SKIPPED_OFFLINE',
            createdAt: daysBefore(now, 2, 10),
          },
          {
            channel: 'IN_APP',
            recipient: 'admin',
            subject: 'Upcoming Scheduled Rent & Utility Payments',
            message:
              'Scheduled rent & utility invoices due within the next 10 days are ready for collection.',
            status: 'SENT',
            createdAt: daysBefore(now, 1, 9),
          },
        ],
      });
    });

    return {
      databaseUrl,
      skipped: false,
      usersCreated,
      buildingsCreated,
      roomsCreated,
      tenantsCreated,
      leasesCreated,
      chargesCreated,
      paymentsCreated,
      expensesCreated,
      auditLogsCreated,
    };
  } finally {
    await prisma.$disconnect();
  }
}

async function runCli(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const reset = args.has('--reset');
  const summary = await seedDemoDatabase({ reset });

  if (summary.skipped) {
    console.log(
      `[seed-demo] Demo dataset already exists in ${summary.databaseUrl} (pass --reset to rebuild).`,
    );
    return;
  }

  console.log(
    `[seed-demo] Seeded 24-month portfolio into ${summary.databaseUrl}: ` +
      `${summary.usersCreated} users (admin / adminadmin), ` +
      `${summary.buildingsCreated} buildings, ${summary.roomsCreated} rooms, ` +
      `${summary.tenantsCreated} tenants, ${summary.leasesCreated} leases, ` +
      `${summary.chargesCreated} itemized charges, ${summary.paymentsCreated} ledger entries, ` +
      `${summary.expensesCreated} expenses.`,
  );
}

const isEntryPoint =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]!) === path.resolve(fileURLToPath(import.meta.url));

if (isEntryPoint) {
  runCli().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes('database is locked')) {
      console.error(
        '[seed-demo] Database is locked because Rent Management System (`pnpm dev`) is still running. Close the app / stop `pnpm dev`, re-run the seed command, then start `pnpm dev` again.',
      );
      process.exit(1);
    }
    console.error('[seed-demo] Failed:', err);
    process.exit(1);
  });
}
