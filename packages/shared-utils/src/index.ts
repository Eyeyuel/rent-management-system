import { format, isValid, parseISO } from 'date-fns';

export * from './ethiopian-calendar';
export * from './filename-utils';
export * from './lease-schedule';
export * from './room-numbering';

export function formatDisplayDate(input: Date | string, pattern = 'yyyy-MM-dd'): string {
  const date = typeof input === 'string' ? parseISO(input) : input;
  if (!isValid(date)) {
    return '';
  }
  return format(date, pattern);
}

export function formatMoney(amount: number, currency = 'USD', locale = 'en-US'): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

export function formatCents(cents: number, currency = 'ETB', locale = 'en-US'): string {
  return formatMoney(fromCents(cents), currency, locale);
}
