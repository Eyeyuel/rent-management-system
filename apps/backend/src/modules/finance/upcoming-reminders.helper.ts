import type {
  ChargeStatus,
  PaymentReminderUrgency,
  UpcomingPaymentReminderRecord,
} from '@rent/shared-types';

const MS_PER_DAY = 86_400_000;

export function toUtcDayMs(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function computeDueDateForPeriod(periodMonth: string, billingDay: number): Date {
  const [yearStr, monthStr] = periodMonth.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;
  const maxDayInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const safeDay = Math.min(Math.max(1, billingDay), maxDayInMonth);
  return new Date(Date.UTC(year, monthIndex, safeDay, 12, 0, 0));
}

export function calculateChargeFinancials(params: {
  baseRentCents: number;
  vatRateBps: number;
  withholdingRateBps: number;
  utilitiesTotalCents: number;
}): {
  vatCents: number;
  withholdingCents: number;
  amountCents: number;
} {
  // VAT (15%) and Withholding apply strictly to Base Rent, never to utilities or service fees.
  const vatCents = Math.round((params.baseRentCents * params.vatRateBps) / 10000);
  const withholdingCents = Math.round((params.baseRentCents * params.withholdingRateBps) / 10000);
  const amountCents = Math.max(
    0,
    params.baseRentCents + vatCents - withholdingCents + params.utilitiesTotalCents,
  );
  return { vatCents, withholdingCents, amountCents };
}

function getUrgencyForDays(daysUntilDue: number): PaymentReminderUrgency {
  if (daysUntilDue <= 0) {
    return 'DUE_TODAY';
  }
  if (daysUntilDue <= 3) {
    return 'DUE_SOON';
  }
  return 'UPCOMING';
}

export interface UpcomingReminderLeaseInput {
  id: string;
  leaseNumber: string;
  billingDay: number;
  buildingId: string;
  buildingName: string;
  roomId: string;
  roomNumber: string;
  tenantId: string;
  tenantName: string;
  tenantPhone: string;
  charges: Array<{
    id: string;
    periodMonth: string;
    periodStartDate?: Date | null;
    periodEndDate?: Date | null;
    cycleMonths?: number;
    dueDate: Date;
    amountCents: number;
    paidCents: number;
    status: ChargeStatus;
  }>;
}

export function buildUpcomingPaymentReminders(
  leases: UpcomingReminderLeaseInput[],
  options?: { now?: Date; withinDays?: number },
): UpcomingPaymentReminderRecord[] {
  const now = options?.now ?? new Date();
  const withinDays = options?.withinDays ?? 10;
  const todayDayMs = toUtcDayMs(now);
  const maxDayMs = todayDayMs + withinDays * MS_PER_DAY;

  const reminders: UpcomingPaymentReminderRecord[] = [];

  for (const lease of leases) {
    for (const charge of lease.charges) {
      if (charge.status !== 'OPEN') {
        continue;
      }
      const outstandingCents = Math.max(0, charge.amountCents - charge.paidCents);
      if (outstandingCents <= 0) {
        continue;
      }

      const dueDayMs = toUtcDayMs(charge.dueDate);
      if (dueDayMs < todayDayMs || dueDayMs > maxDayMs) {
        continue;
      }

      const daysUntilDue = Math.round((dueDayMs - todayDayMs) / MS_PER_DAY);
      reminders.push({
        id: `charge:${charge.id}`,
        chargeId: charge.id,
        leaseId: lease.id,
        leaseNumber: lease.leaseNumber,
        buildingId: lease.buildingId,
        buildingName: lease.buildingName,
        roomId: lease.roomId,
        roomNumber: lease.roomNumber,
        tenantId: lease.tenantId,
        tenantName: lease.tenantName,
        tenantPhone: lease.tenantPhone,
        periodMonth: charge.periodMonth,
        periodStartDate: charge.periodStartDate ? charge.periodStartDate.toISOString() : null,
        periodEndDate: charge.periodEndDate ? charge.periodEndDate.toISOString() : null,
        cycleMonths: charge.cycleMonths ?? 1,
        dueDate: charge.dueDate.toISOString(),
        billingDay: lease.billingDay,
        daysUntilDue,
        urgency: getUrgencyForDays(daysUntilDue),
        expectedAmountCents: charge.amountCents,
        paidCents: charge.paidCents,
        outstandingCents,
        chargeStatus: charge.status,
      });
    }
  }

  reminders.sort((a, b) => {
    if (a.daysUntilDue !== b.daysUntilDue) {
      return a.daysUntilDue - b.daysUntilDue;
    }
    return a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true });
  });

  return reminders;
}
