export interface LeaseScheduleUtilityInput {
  id?: string;
  name: string;
  lineType: 'UTILITY' | 'SERVICE_FEE';
  billingMode: 'FIXED' | 'PER_SQM' | 'METERED';
  fixedAmountCents: number;
  unitRateCents: number;
  isEnabled?: boolean;
}

export interface ScheduledInvoiceLineItem {
  leaseUtilityConfigId: string | null;
  lineType: 'BASE_RENT' | 'UTILITY' | 'SERVICE_FEE';
  label: string;
  quantity: number | null;
  unitRateCents: number | null;
  amountCents: number;
  notes: string | null;
}

export interface ScheduledLeaseInvoice {
  index: number;
  periodMonth: string;
  periodStartDate: string;
  periodEndDate: string;
  dueDate: string;
  cycleMonths: number;
  baseRentCents: number;
  vatRateBps: number;
  vatCents: number;
  withholdingRateBps: number;
  withholdingCents: number;
  utilitiesTotalCents: number;
  amountCents: number;
  lineItems: ScheduledInvoiceLineItem[];
}

export interface BuildLeaseScheduleParams {
  startDate: Date | string;
  endDate: Date | string;
  paymentFrequencyMonths: number;
  billingDay?: number;
  monthlyRentCents: number;
  vatEnabled: boolean;
  withholdingRateBps: number;
  roomSizeSqm?: number | null;
  utilities?: LeaseScheduleUtilityInput[];
  existingPeriodMonths?: Set<string>;
}

const VAT_RATE_BPS = 1500;
const MS_PER_DAY = 86_400_000;

function toUtcNoonDate(value: Date | string): Date | null {
  const parsed = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate(), 12, 0, 0),
  );
}

export function addCalendarMonthsUtc(date: Date, months: number): Date {
  const targetMonthIndex = date.getUTCMonth() + months;
  const probe = new Date(Date.UTC(date.getUTCFullYear(), targetMonthIndex, 1, 12, 0, 0));
  const maxDayInMonth = new Date(
    Date.UTC(probe.getUTCFullYear(), probe.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const safeDay = Math.min(date.getUTCDate(), maxDayInMonth);
  return new Date(Date.UTC(probe.getUTCFullYear(), probe.getUTCMonth(), safeDay, 12, 0, 0));
}

export function formatUtcYearMonth(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function computeDueDateWithBillingDayUtc(anchorDate: Date, billingDay: number): Date {
  const year = anchorDate.getUTCFullYear();
  const monthIndex = anchorDate.getUTCMonth();
  const maxDayInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const safeDay = Math.min(Math.max(1, Math.trunc(billingDay)), maxDayInMonth);
  return new Date(Date.UTC(year, monthIndex, safeDay, 12, 0, 0));
}

function computeCycleMonthsBetween(start: Date, end: Date, maxCycle: number): number {
  let rawMonths =
    (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    (end.getUTCMonth() - start.getUTCMonth());
  const approxEnd = addCalendarMonthsUtc(start, rawMonths);
  const diffDays = Math.round((end.getTime() - approxEnd.getTime()) / MS_PER_DAY);
  if (diffDays >= 15) {
    rawMonths += 1;
  } else if (diffDays <= -15) {
    rawMonths -= 1;
  }
  return Math.min(Math.max(1, rawMonths), Math.max(1, maxCycle));
}

export function computeCycleInvoiceTotals(params: {
  cycleMonths: number;
  monthlyRentCents: number;
  vatEnabled: boolean;
  withholdingRateBps: number;
  roomSizeSqm?: number | null;
  utilities?: LeaseScheduleUtilityInput[];
}): {
  baseRentCents: number;
  vatRateBps: number;
  vatCents: number;
  withholdingRateBps: number;
  withholdingCents: number;
  utilitiesTotalCents: number;
  amountCents: number;
  lineItems: ScheduledInvoiceLineItem[];
} {
  const cycleMonths = Math.max(1, Math.trunc(params.cycleMonths));
  const baseRentCents = Math.max(0, Math.round(params.monthlyRentCents)) * cycleMonths;
  const vatRateBps = params.vatEnabled ? VAT_RATE_BPS : 0;
  const withholdingRateBps = Math.max(0, params.withholdingRateBps);

  // 15% VAT and Withholding apply strictly to Base Rent, never to utilities or service fees.
  const vatCents = Math.round((baseRentCents * vatRateBps) / 10000);
  const withholdingCents = Math.round((baseRentCents * withholdingRateBps) / 10000);

  const lineItems: ScheduledInvoiceLineItem[] = [
    {
      leaseUtilityConfigId: null,
      lineType: 'BASE_RENT',
      label: cycleMonths > 1 ? `Base Rent (${cycleMonths} mo)` : 'Base Rent',
      quantity: cycleMonths,
      unitRateCents: Math.max(0, Math.round(params.monthlyRentCents)),
      amountCents: baseRentCents,
      notes: cycleMonths > 1 ? `${cycleMonths} months` : '1 month',
    },
  ];

  let utilitiesTotalCents = 0;
  for (const util of params.utilities ?? []) {
    if (util.isEnabled === false) {
      continue;
    }

    let monthlyUtilityCents: number;
    let quantity: number | null;
    let unitRateCents: number | null;
    let notes: string | null;

    if (util.billingMode === 'FIXED') {
      monthlyUtilityCents = Math.max(0, Math.round(util.fixedAmountCents));
      if (monthlyUtilityCents <= 0) {
        continue;
      }
      quantity = cycleMonths;
      unitRateCents = monthlyUtilityCents;
      notes = cycleMonths > 1 ? `${cycleMonths} months` : '1 month';
    } else if (util.billingMode === 'PER_SQM') {
      if (!params.roomSizeSqm || params.roomSizeSqm <= 0 || util.unitRateCents <= 0) {
        continue;
      }
      monthlyUtilityCents = Math.round(params.roomSizeSqm * util.unitRateCents);
      if (monthlyUtilityCents <= 0) {
        continue;
      }
      quantity = params.roomSizeSqm;
      unitRateCents = util.unitRateCents;
      notes =
        cycleMonths > 1
          ? `${params.roomSizeSqm} m² × ${cycleMonths} mo`
          : `${params.roomSizeSqm} m²`;
    } else {
      continue;
    }

    const cycleUtilityCents = monthlyUtilityCents * cycleMonths;
    utilitiesTotalCents += cycleUtilityCents;
    lineItems.push({
      leaseUtilityConfigId: util.id ?? null,
      lineType: util.lineType,
      label: util.name,
      quantity,
      unitRateCents,
      amountCents: cycleUtilityCents,
      notes,
    });
  }

  const amountCents = Math.max(
    0,
    baseRentCents + vatCents - withholdingCents + utilitiesTotalCents,
  );

  return {
    baseRentCents,
    vatRateBps,
    vatCents,
    withholdingRateBps,
    withholdingCents,
    utilitiesTotalCents,
    amountCents,
    lineItems,
  };
}

/**
 * Deterministically builds all prepaid multi-month invoices covering [startDate, endDate).
 * Any final partial interval shorter than `paymentFrequencyMonths` is emitted as a clean
 * remainder cycle (minimum 1 month).
 */
export function buildLeaseInvoiceSchedule(
  params: BuildLeaseScheduleParams,
): ScheduledLeaseInvoice[] {
  const start = toUtcNoonDate(params.startDate);
  const end = toUtcNoonDate(params.endDate);
  if (!start || !end || end.getTime() <= start.getTime()) {
    return [];
  }

  const freq = Math.min(60, Math.max(1, Math.trunc(params.paymentFrequencyMonths || 1)));
  const billingDay =
    params.billingDay && params.billingDay >= 1 && params.billingDay <= 31
      ? Math.trunc(params.billingDay)
      : start.getUTCDate();
  const usedPeriods = new Set<string>(params.existingPeriodMonths ?? []);

  const invoices: ScheduledLeaseInvoice[] = [];
  let offsetMonths = 0;
  let guard = 0;

  while (guard < 120) {
    guard += 1;
    const periodStart = addCalendarMonthsUtc(start, offsetMonths);
    if (periodStart.getTime() >= end.getTime()) {
      break;
    }

    const nextBoundary = addCalendarMonthsUtc(start, offsetMonths + freq);
    const isRemainder = nextBoundary.getTime() > end.getTime();
    const periodEnd = isRemainder ? end : nextBoundary;
    if (periodEnd.getTime() <= periodStart.getTime()) {
      break;
    }

    // Ignore negligible trailing rounding slices (<= 5 days) left by manual end-date edits
    const sliceDays = Math.round((periodEnd.getTime() - periodStart.getTime()) / MS_PER_DAY);
    if (invoices.length > 0 && sliceDays <= 5) {
      break;
    }

    const cycleMonths = isRemainder
      ? computeCycleMonthsBetween(periodStart, periodEnd, freq)
      : freq;

    let periodMonth = formatUtcYearMonth(periodStart);
    if (usedPeriods.has(periodMonth)) {
      let monthShift = 1;
      let resolved: string | null = null;
      while (monthShift <= Math.max(1, cycleMonths)) {
        const candidate = addCalendarMonthsUtc(periodStart, monthShift);
        const candidateMonthStart = Date.UTC(
          candidate.getUTCFullYear(),
          candidate.getUTCMonth(),
          1,
          12,
          0,
          0,
        );
        if (candidateMonthStart >= end.getTime()) {
          break;
        }
        const candidateMonth = formatUtcYearMonth(candidate);
        if (!usedPeriods.has(candidateMonth)) {
          resolved = candidateMonth;
          break;
        }
        monthShift += 1;
      }
      if (!resolved) {
        offsetMonths += freq;
        continue;
      }
      periodMonth = resolved;
    }
    usedPeriods.add(periodMonth);

    // First invoice of a term starts due on startDate; subsequent cycles follow billingDay.
    const dueDate =
      offsetMonths === 0 ? periodStart : computeDueDateWithBillingDayUtc(periodStart, billingDay);

    const totals = computeCycleInvoiceTotals({
      cycleMonths,
      monthlyRentCents: params.monthlyRentCents,
      vatEnabled: params.vatEnabled,
      withholdingRateBps: params.withholdingRateBps,
      roomSizeSqm: params.roomSizeSqm,
      utilities: params.utilities,
    });

    invoices.push({
      index: invoices.length + 1,
      periodMonth,
      periodStartDate: periodStart.toISOString(),
      periodEndDate: periodEnd.toISOString(),
      dueDate: dueDate.toISOString(),
      cycleMonths,
      ...totals,
    });

    offsetMonths += freq;
  }

  return invoices;
}
