import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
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
const VAT_RATE_BPS = 1500;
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
      tenantName: string;
      startDate: Date;
      endDate: Date;
      monthlyRentCents: number;
      billingDay: number;
      vatEnabled: boolean;
      withholdingRateBps: number;
      status: 'ACTIVE' | 'ENDED' | 'TERMINATED';
      leaseIdx: number;
      configs: Array<{
        id: string;
        name: string;
        lineType: 'UTILITY' | 'SERVICE_FEE';
        billingMode: 'FIXED' | 'VARIABLE' | 'METERED';
        fixedAmountCents: number;
        unitRateCents: number;
        runningMeterReading: number;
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

      const billingDays = [1, 5, 10, 15, 20];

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
                  lastMeterReading: tpl.billingMode === 'METERED' ? 1200 : null,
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
            tenantName: histTenant.fullName,
            startDate: histLease.startDate,
            endDate: isTerminated ? (histLease.terminatedAt ?? histEnd) : histEnd,
            monthlyRentCents: histLease.monthlyRentCents,
            billingDay: histLease.billingDay,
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
              runningMeterReading: u.billingMode === 'METERED' ? 200 + leaseSeq * 15 : 0,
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

        const activeLease = await prisma.lease.create({
          data: {
            leaseNumber,
            roomId: room.id,
            tenantId: tenant.id,
            startDate,
            endDate,
            monthlyRentCents: rPrint.monthlyRateCents,
            depositCents: rPrint.monthlyRateCents,
            billingDay: billingDays[(rIdx + bIdx) % billingDays.length]!,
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
                lastMeterReading: tpl.billingMode === 'METERED' ? 100 + leaseSeq * 25 : null,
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
          tenantName: tenant.fullName,
          startDate: activeLease.startDate,
          endDate: activeLease.endDate,
          monthlyRentCents: activeLease.monthlyRentCents,
          billingDay: activeLease.billingDay,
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
            runningMeterReading: u.billingMode === 'METERED' ? 100 + leaseSeq * 25 : 0,
          })),
        });
      }
    }

    // 3. Simulate 24 Months of Billing, Itemized Lines, Payments, Late Fees, Reversals & Expenses
    let paymentSeq = 1;
    let expenseSeq = 1;

    for (let mOffset = MONTHS_HISTORY - 1; mOffset >= 0; mOffset -= 1) {
      const pStart = monthStartUtc(now, mOffset);
      const pEnd = monthEndUtc(now, mOffset);
      const periodMonth = toPeriodMonth(pStart);

      // Generate charges inside a fast per-month transaction
      await prisma.$transaction(async (tx) => {
        for (const ctx of leaseContexts) {
          if (ctx.startDate > pEnd || ctx.endDate < pStart) {
            continue;
          }

          const rawDueDate = clampDayInPeriod(periodMonth, ctx.billingDay, 12);
          const chargeCreatedAt =
            mOffset === 0
              ? dateInCurrentMonth(now, ctx.leaseIdx, 8)
              : clampDayInPeriod(periodMonth, Math.max(1, ctx.billingDay - 2), 9);

          const baseRentCents = ctx.monthlyRentCents;
          const vatRateBps = ctx.vatEnabled ? VAT_RATE_BPS : 0;
          const withholdingRateBps = ctx.withholdingRateBps;
          const vatCents = Math.round((baseRentCents * vatRateBps) / 10000);
          const withholdingCents = Math.round((baseRentCents * withholdingRateBps) / 10000);

          const lineItemsData: Array<{
            leaseUtilityConfigId?: string;
            lineType: 'BASE_RENT' | 'UTILITY' | 'SERVICE_FEE' | 'LATE_FEE';
            label: string;
            quantity?: number;
            previousReading?: number;
            currentReading?: number;
            unitRateCents?: number;
            amountCents: number;
            notes?: string;
            createdAt: Date;
          }> = [
            {
              lineType: 'BASE_RENT',
              label: 'Base Monthly Rent',
              amountCents: baseRentCents,
              createdAt: chargeCreatedAt,
            },
          ];

          for (const cfg of ctx.configs) {
            if (cfg.billingMode === 'FIXED' && cfg.fixedAmountCents > 0) {
              lineItemsData.push({
                leaseUtilityConfigId: cfg.id,
                lineType: cfg.lineType,
                label: cfg.name,
                amountCents: cfg.fixedAmountCents,
                createdAt: chargeCreatedAt,
              });
            } else if (cfg.billingMode === 'VARIABLE') {
              const variationFactor = 0.75 + rand() * 0.7;
              const variableCents = Math.max(
                20_000,
                Math.round((cfg.fixedAmountCents * variationFactor) / 500) * 500,
              );
              lineItemsData.push({
                leaseUtilityConfigId: cfg.id,
                lineType: cfg.lineType,
                label: cfg.name,
                amountCents: variableCents,
                createdAt: chargeCreatedAt,
              });
            } else if (cfg.billingMode === 'METERED') {
              const usageUnits = Math.round(65 + rand() * 145);
              const previousReading = cfg.runningMeterReading;
              const currentReading = previousReading + usageUnits;
              cfg.runningMeterReading = currentReading;
              const meteredCents = Math.round(usageUnits * cfg.unitRateCents);

              lineItemsData.push({
                leaseUtilityConfigId: cfg.id,
                lineType: cfg.lineType,
                label: cfg.name,
                quantity: usageUnits,
                previousReading,
                currentReading,
                unitRateCents: cfg.unitRateCents,
                amountCents: meteredCents,
                createdAt: chargeCreatedAt,
              });
            }
          }

          // Determine historical payment & late-fee outcome
          const isOverdueMonth = mOffset === 1 || mOffset === 2;
          const mod = (ctx.leaseIdx + mOffset) % 10;

          let lateFeeCents = 0;
          let lateFeeDecision: 'PENDING' | 'APPLIED' | 'SKIPPED' = 'PENDING';
          let lateFeeDecisionAt: Date | null = null;
          let lateFeeNote: string | null = null;
          let paymentPlan: 'FULL' | 'PARTIAL' | 'UNPAID' | 'REVERSED';

          if (mOffset === 0) {
            // Current month: half already paid cleanly (many inside last 14 days!), some open/pending
            if (ctx.leaseIdx % 2 === 0) {
              paymentPlan = 'FULL';
            } else if (ctx.leaseIdx % 5 === 1) {
              paymentPlan = 'PARTIAL';
            } else {
              paymentPlan = 'UNPAID';
            }
          } else if (isOverdueMonth) {
            // Last 2 months: create clear mix of paid, applied late fee, skipped late fee, & PENDING overdue prompts!
            if (mod === 0 || mod === 1) {
              paymentPlan = 'UNPAID';
              lateFeeDecision = 'PENDING';
            } else if (mod === 2) {
              paymentPlan = 'PARTIAL';
              lateFeeDecision = 'PENDING';
            } else if (mod === 3) {
              paymentPlan = 'PARTIAL';
              lateFeeCents = 50_000; // 500 ETB manual fee applied by Admin
              lateFeeDecision = 'APPLIED';
              lateFeeDecisionAt = daysBefore(now, 3 + mOffset, 14);
              lateFeeNote = 'Late fee approved after 10-day grace notice';
            } else if (mod === 4) {
              paymentPlan = 'UNPAID';
              lateFeeDecision = 'SKIPPED';
              lateFeeDecisionAt = daysBefore(now, 2 + mOffset, 15);
              lateFeeNote = 'Written payment extension approved by management';
            } else {
              paymentPlan = 'FULL';
            }
          } else {
            // Older settled months (3..23 months ago): occasionally applied/skipped a past late fee before settlement
            if (ctx.leaseIdx % 7 === 0 && mOffset === 4) {
              lateFeeCents = 40_000;
              lateFeeDecision = 'APPLIED';
              lateFeeDecisionAt = clampDayInPeriod(periodMonth, 25, 14);
              lateFeeNote = 'Overdue administrative penalty';
            } else if (ctx.leaseIdx % 9 === 0 && mOffset === 6) {
              lateFeeDecision = 'SKIPPED';
              lateFeeDecisionAt = clampDayInPeriod(periodMonth, 24, 14);
              lateFeeNote = 'Grace period granted';
            }
            if (mOffset === 3 && ctx.leaseIdx % 11 === 0) {
              paymentPlan = 'REVERSED';
            } else {
              paymentPlan = 'FULL';
            }
          }

          if (lateFeeCents > 0) {
            lineItemsData.push({
              lineType: 'LATE_FEE',
              label: lateFeeNote ? `Late Fee — ${lateFeeNote}` : 'Late Fee',
              amountCents: lateFeeCents,
              createdAt: lateFeeDecisionAt ?? chargeCreatedAt,
            });
          }

          const utilitiesTotalCents = lineItemsData
            .filter((item) => item.lineType === 'UTILITY' || item.lineType === 'SERVICE_FEE')
            .reduce((sum, item) => sum + item.amountCents, 0);

          const amountCents = Math.max(
            0,
            baseRentCents + vatCents - withholdingCents + utilitiesTotalCents + lateFeeCents,
          );

          // For forced overdue showcase rows in mOffset 1-2, guarantee dueDate < now
          const effectiveDueDate =
            rawDueDate >= now && mOffset > 0 ? daysBefore(now, 5 + mOffset * 15, 12) : rawDueDate;

          let chargeStatus: 'OPEN' | 'PARTIAL' | 'PAID' = 'OPEN';
          if (paymentPlan === 'FULL') {
            chargeStatus = 'PAID';
          } else if (paymentPlan === 'PARTIAL') {
            chargeStatus = 'PARTIAL';
          }

          const charge = await tx.rentCharge.create({
            data: {
              leaseId: ctx.leaseId,
              periodMonth,
              dueDate: effectiveDueDate,
              baseRentCents,
              utilitiesTotalCents,
              lateFeeCents,
              vatRateBps,
              vatCents,
              withholdingRateBps,
              withholdingCents,
              amountCents,
              status: chargeStatus,
              lateFeeDecision,
              lateFeeDecisionAt,
              lateFeeNote,
              createdAt: chargeCreatedAt,
              lineItems: { create: lineItemsData },
            },
          });
          chargesCreated += 1;

          // Create ledger PaymentEntry records cleanly
          const payMethod =
            PAYMENT_METHODS_ROTATION[(ctx.leaseIdx + mOffset) % PAYMENT_METHODS_ROTATION.length]!;
          const recorderId = actorIds[(ctx.leaseIdx + mOffset) % actorIds.length]!;

          if (paymentPlan === 'FULL' || paymentPlan === 'PARTIAL') {
            const paidAmountCents =
              paymentPlan === 'FULL' ? amountCents : Math.round(amountCents * 0.5);
            const defaultPaidAt =
              mOffset === 0
                ? dateInCurrentMonth(now, ctx.leaseIdx + 1, 9 + (ctx.leaseIdx % 4))
                : mOffset === 1 && ctx.leaseIdx % 3 === 0
                  ? clampDayInPeriod(periodMonth, 20 + (ctx.leaseIdx % 8), 13)
                  : clampDayInPeriod(
                      periodMonth,
                      Math.min(27, ctx.billingDay + ((ctx.leaseIdx % 4) + 1)),
                      14,
                    );
            const safePaidAt = defaultPaidAt > now ? now : defaultPaidAt;

            await tx.paymentEntry.create({
              data: {
                entryNumber: makeCode('PAY', safePaidAt, paymentSeq++),
                entryType: 'PAYMENT',
                leaseId: ctx.leaseId,
                chargeId: charge.id,
                amountCents: paidAmountCents,
                paymentMethod: payMethod,
                referenceNumber:
                  payMethod === 'CASH'
                    ? null
                    : `TXN-${periodMonth.replace('-', '')}-${String(paymentSeq).padStart(4, '0')}`,
                paidAt: safePaidAt,
                recordedByUserId: recorderId,
                createdAt: safePaidAt,
              },
            });
            paymentsCreated += 1;
          } else if (paymentPlan === 'REVERSED') {
            const paidAt = clampDayInPeriod(periodMonth, Math.min(25, ctx.billingDay + 2), 11);
            const revAt = clampDayInPeriod(periodMonth, Math.min(27, ctx.billingDay + 4), 15);
            const orig = await tx.paymentEntry.create({
              data: {
                entryNumber: makeCode('PAY', paidAt, paymentSeq++),
                entryType: 'PAYMENT',
                leaseId: ctx.leaseId,
                chargeId: charge.id,
                amountCents,
                paymentMethod: 'BANK_TRANSFER',
                referenceNumber: `DUP-${periodMonth.replace('-', '')}`,
                paidAt,
                recordedByUserId: staffUser.id,
                createdAt: paidAt,
              },
            });
            await tx.paymentEntry.create({
              data: {
                entryNumber: makeCode('REV', revAt, paymentSeq++),
                entryType: 'REVERSAL',
                leaseId: ctx.leaseId,
                chargeId: charge.id,
                relatedEntryId: orig.id,
                amountCents: -amountCents,
                paymentMethod: 'BANK_TRANSFER',
                paidAt: revAt,
                reason: 'Duplicate bank slip entry reversed by Accountant',
                recordedByUserId: accountantUser.id,
                createdAt: revAt,
              },
            });
            paymentsCreated += 2;
          }
        }

        // Seed 1-2 realistic expenses per building per month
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

    // 4. Persist final meter readings onto active LeaseUtilityConfig rows
    await prisma.$transaction(async (tx) => {
      for (const ctx of leaseContexts) {
        for (const cfg of ctx.configs) {
          if (cfg.billingMode === 'METERED') {
            await tx.leaseUtilityConfig.update({
              where: { id: cfg.id },
              data: { lastMeterReading: cfg.runningMeterReading },
            });
          }
        }
      }

      // Add a recent append-only ledger credit adjustment sample on the first active lease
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
          action: 'FINANCE_GENERATE_CHARGES',
          entityType: 'RentCharge',
          userId: accountantUser.id,
          occurredAt: daysBefore(now, 2, 9),
          metadata: JSON.stringify({ periodMonth: toPeriodMonth(now), createdCount: 32 }),
        },
        {
          action: 'PAYMENT_RECORD',
          entityType: 'PaymentEntry',
          userId: staffUser.id,
          occurredAt: daysBefore(now, 3, 14),
          metadata: JSON.stringify({ channel: 'BANK_TRANSFER' }),
        },
        {
          action: 'CHARGE_LATE_FEE_APPLY',
          entityType: 'RentCharge',
          userId: adminUser.id,
          occurredAt: daysBefore(now, 4, 14),
          metadata: JSON.stringify({ amountCents: 50_000 }),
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
            subject: 'Overdue Invoices Pending Late Fee Review',
            message:
              'Overdue unpaid invoices require explicit Admin decision to apply or skip fees.',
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
