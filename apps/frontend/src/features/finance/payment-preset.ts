import type { RentChargeRecord, UpcomingPaymentReminderRecord } from '@rent/shared-types';

export interface PaymentDialogPreset {
  leaseId: string;
  chargeId: string;
  leaseNumber?: string;
  tenantName?: string;
  tenantBrandName?: string | null;
  tenantTinNumber?: string | null;
  roomNumber?: string;
  buildingName?: string;
  periodMonth?: string;
  periodStartDate?: string | null;
  periodEndDate?: string | null;
  cycleMonths?: number;
  dueDate?: string;
  baseRentCents?: number;
  utilitiesTotalCents?: number;
  vatRateBps?: number;
  vatCents?: number;
  withholdingRateBps?: number;
  withholdingCents?: number;
  outstandingCents?: number;
  amount?: number | string;
}

export function buildChargePaymentPreset(ch: RentChargeRecord): PaymentDialogPreset {
  return {
    leaseId: ch.leaseId,
    chargeId: ch.id,
    leaseNumber: ch.leaseNumber,
    tenantName: ch.tenantName,
    tenantBrandName: ch.tenantBrandName,
    tenantTinNumber: ch.tenantTinNumber,
    roomNumber: ch.roomNumber,
    buildingName: ch.buildingName,
    periodMonth: ch.periodMonth,
    periodStartDate: ch.periodStartDate,
    periodEndDate: ch.periodEndDate,
    cycleMonths: ch.cycleMonths,
    dueDate: ch.dueDate,
    baseRentCents: ch.baseRentCents,
    utilitiesTotalCents: ch.utilitiesTotalCents,
    vatRateBps: ch.vatRateBps,
    vatCents: ch.vatCents,
    withholdingRateBps: ch.withholdingRateBps,
    withholdingCents: ch.withholdingCents,
    outstandingCents: ch.outstandingCents,
    amount: ch.outstandingCents / 100,
  };
}

export function buildReminderPaymentPreset(r: UpcomingPaymentReminderRecord): PaymentDialogPreset {
  return {
    leaseId: r.leaseId,
    chargeId: r.chargeId,
    leaseNumber: r.leaseNumber,
    tenantName: r.tenantName,
    roomNumber: r.roomNumber,
    buildingName: r.buildingName,
    periodMonth: r.periodMonth,
    periodStartDate: r.periodStartDate,
    periodEndDate: r.periodEndDate,
    cycleMonths: r.cycleMonths,
    dueDate: r.dueDate,
    outstandingCents: r.outstandingCents,
    amount: r.outstandingCents / 100,
  };
}
