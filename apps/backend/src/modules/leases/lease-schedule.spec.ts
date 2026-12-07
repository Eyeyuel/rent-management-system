import { buildLeaseInvoiceSchedule } from '@rent/shared-utils';
import { describe, expect, it } from 'vitest';
import { buildUpcomingPaymentReminders } from '../finance/upcoming-reminders.helper.js';

describe('buildLeaseInvoiceSchedule', () => {
  it('generates exact 3-month cycles with rent, fixed & per-m² utilities, and base-rent-only VAT/WHT', () => {
    const schedule = buildLeaseInvoiceSchedule({
      startDate: '2026-12-04',
      endDate: '2027-06-04',
      paymentFrequencyMonths: 3,
      billingDay: 4,
      monthlyRentCents: 1_000_000, // 10,000 ETB / mo
      vatEnabled: true, // 15% VAT on Base Rent only
      withholdingRateBps: 200, // 2% WHT on Base Rent only
      roomSizeSqm: 50,
      utilities: [
        {
          id: 'u-net',
          name: 'Fiber Internet',
          lineType: 'SERVICE_FEE',
          billingMode: 'FIXED',
          fixedAmountCents: 100_000, // 1,000 ETB / mo
          unitRateCents: 0,
          isEnabled: true,
        },
        {
          id: 'u-elec',
          name: 'Electricity',
          lineType: 'UTILITY',
          billingMode: 'PER_SQM',
          fixedAmountCents: 0,
          unitRateCents: 2_000, // 20 ETB/m² -> 1,000 ETB / mo for 50 m²
          isEnabled: true,
        },
      ],
    });

    expect(schedule).toHaveLength(2);

    // Cycle 1: 3 mo -> Base Rent 30,000 + VAT 4,500 - WHT 600 + Net 3,000 + Elec 3,000 = 39,900 ETB
    expect(schedule[0]).toMatchObject({
      index: 1,
      periodMonth: '2026-12',
      cycleMonths: 3,
      baseRentCents: 3_000_000,
      vatRateBps: 1500,
      vatCents: 450_000,
      withholdingRateBps: 200,
      withholdingCents: 60_000,
      utilitiesTotalCents: 600_000,
      amountCents: 3_990_000,
    });
    expect(schedule[0]?.periodStartDate.slice(0, 10)).toBe('2026-12-04');
    expect(schedule[0]?.periodEndDate.slice(0, 10)).toBe('2027-03-04');
    expect(schedule[0]?.dueDate.slice(0, 10)).toBe('2026-12-04');
    expect(schedule[0]?.lineItems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: 'Fiber Internet', notes: '3 months' }),
        expect.objectContaining({ label: 'Electricity', notes: '50 m² × 3 mo' }),
      ]),
    );

    // 1-month schedule stamps '1 month' for FIXED and '50 m²' for PER_SQM
    const oneMonth = buildLeaseInvoiceSchedule({
      startDate: '2026-12-04',
      endDate: '2027-01-04',
      paymentFrequencyMonths: 1,
      billingDay: 4,
      monthlyRentCents: 1_000_000,
      vatEnabled: false,
      withholdingRateBps: 0,
      roomSizeSqm: 50,
      utilities: [
        {
          id: 'u-net',
          name: 'Fiber Internet',
          lineType: 'SERVICE_FEE',
          billingMode: 'FIXED',
          fixedAmountCents: 100_000,
          unitRateCents: 0,
          isEnabled: true,
        },
        {
          id: 'u-elec',
          name: 'Electricity',
          lineType: 'UTILITY',
          billingMode: 'PER_SQM',
          fixedAmountCents: 0,
          unitRateCents: 2_000,
          isEnabled: true,
        },
      ],
    });
    expect(oneMonth[0]?.lineItems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: 'Base Rent', notes: '1 month' }),
        expect.objectContaining({ label: 'Fiber Internet', notes: '1 month' }),
        expect.objectContaining({ label: 'Electricity', notes: '50 m²' }),
      ]),
    );

    // Cycle 2: 3 mo starting 2027-03-04 -> 2027-06-04
    expect(schedule[1]).toMatchObject({
      index: 2,
      periodMonth: '2027-03',
      cycleMonths: 3,
      amountCents: 3_990_000,
    });
    expect(schedule[1]?.periodStartDate.slice(0, 10)).toBe('2027-03-04');
    expect(schedule[1]?.periodEndDate.slice(0, 10)).toBe('2027-06-04');
    expect(schedule[1]?.dueDate.slice(0, 10)).toBe('2027-03-04');
  });

  it('handles remainder months on non-divisible terms and clamps billingDay in short months', () => {
    const schedule = buildLeaseInvoiceSchedule({
      startDate: '2026-12-31',
      endDate: '2027-07-31', // 7 months
      paymentFrequencyMonths: 3,
      billingDay: 31,
      monthlyRentCents: 500_000, // 5,000 ETB / mo
      vatEnabled: false,
      withholdingRateBps: 0,
      roomSizeSqm: null,
      utilities: [],
    });

    // 7 months / 3 months => 3 mo + 3 mo + 1 mo remainder
    expect(schedule).toHaveLength(3);
    expect(schedule.map((s) => s.cycleMonths)).toEqual([3, 3, 1]);
    expect(schedule.map((s) => s.amountCents)).toEqual([1_500_000, 1_500_000, 500_000]);
    // Slice 2 starts around 2027-03-31, Slice 3 starts around 2027-06-30 -> 2027-07-31
    expect(schedule[2]?.periodMonth).toBe('2027-06');

    const febMonthly = buildLeaseInvoiceSchedule({
      startDate: '2026-01-31',
      endDate: '2026-03-31',
      paymentFrequencyMonths: 1,
      billingDay: 31,
      monthlyRentCents: 400_000,
      vatEnabled: false,
      withholdingRateBps: 0,
    });
    expect(febMonthly).toHaveLength(2);
    expect(febMonthly[1]?.dueDate.slice(0, 10)).toBe('2026-02-28');
  });

  it('avoids periodMonth collision when appending a renewal schedule', () => {
    const renewal = buildLeaseInvoiceSchedule({
      startDate: '2026-12-15',
      endDate: '2027-06-15',
      paymentFrequencyMonths: 3,
      billingDay: 15,
      monthlyRentCents: 600_000,
      vatEnabled: false,
      withholdingRateBps: 0,
      existingPeriodMonths: new Set(['2026-12']),
    });

    expect(renewal).toHaveLength(2);
    expect(renewal[0]?.periodMonth).toBe('2027-01');
    expect(renewal[1]?.periodMonth).toBe('2027-03');

    // Dec 31 -> Jun 30 monthly renewal when Dec already existed produces 6 months (2027-01..2027-06)
    const monthlyRenewal = buildLeaseInvoiceSchedule({
      startDate: '2026-12-31',
      endDate: '2027-06-30',
      paymentFrequencyMonths: 1,
      billingDay: 1,
      monthlyRentCents: 2_700_000,
      vatEnabled: false,
      withholdingRateBps: 0,
      existingPeriodMonths: new Set(['2026-12']),
    });
    expect(monthlyRenewal).toHaveLength(6);
    expect(monthlyRenewal.map((m) => m.periodMonth)).toEqual([
      '2027-01',
      '2027-02',
      '2027-03',
      '2027-04',
      '2027-05',
      '2027-06',
    ]);
  });
});

describe('buildUpcomingPaymentReminders', () => {
  it('returns only real OPEN charges whose dueDate falls within [today, today + withinDays]', () => {
    const now = new Date('2026-12-04T09:00:00.000Z');
    const reminders = buildUpcomingPaymentReminders(
      [
        {
          id: 'l-1',
          leaseNumber: 'LSE-001',
          billingDay: 4,
          buildingId: 'b-1',
          buildingName: 'Bole Tower',
          roomId: 'r-1',
          roomNumber: '101',
          tenantId: 't-1',
          tenantName: 'Selam',
          tenantPhone: '+251911000001',
          charges: [
            {
              id: 'ch-due-today',
              periodMonth: '2026-12',
              periodStartDate: new Date('2026-12-04T12:00:00.000Z'),
              periodEndDate: new Date('2027-03-04T12:00:00.000Z'),
              cycleMonths: 3,
              dueDate: new Date('2026-12-04T12:00:00.000Z'),
              amountCents: 3_000_000,
              paidCents: 0,
              status: 'OPEN',
            },
            {
              id: 'ch-paid',
              periodMonth: '2026-12-paid',
              dueDate: new Date('2026-12-05T12:00:00.000Z'),
              amountCents: 1_000_000,
              paidCents: 1_000_000,
              status: 'PAID',
            },
            {
              id: 'ch-too-far',
              periodMonth: '2027-03',
              dueDate: new Date('2027-03-04T12:00:00.000Z'),
              amountCents: 3_000_000,
              paidCents: 0,
              status: 'OPEN',
            },
          ],
        },
      ],
      { now, withinDays: 10 },
    );

    expect(reminders).toHaveLength(1);
    expect(reminders[0]).toMatchObject({
      chargeId: 'ch-due-today',
      cycleMonths: 3,
      daysUntilDue: 0,
      urgency: 'DUE_TODAY',
      outstandingCents: 3_000_000,
      chargeStatus: 'OPEN',
    });
  });
});
