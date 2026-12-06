import { addMonths, format, isValid, parseISO } from 'date-fns';
import { monthNames, toEC, toGC } from 'kenat';

export type CalendarLocale = 'en' | 'am' | 'ti';

export interface EthiopicDateParts {
  year: number;
  month: number;
  day: number;
}

export interface EthiopicMonthOption {
  month: number;
  label: string;
}

const TIGRINYA_ETHIOPIC_MONTHS: readonly string[] = [
  'መስከረም',
  'ጥቅምቲ',
  'ሕዳር',
  'ታሕሳስ',
  'ጥሪ',
  'ለካቲት',
  'መጋቢት',
  'ሚያዝያ',
  'ግንቦት',
  'ሰነ',
  'ሓምለ',
  'ነሓሰ',
  'ጳጕሜን',
];

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatGregorianPartsIso(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

export function parseGregorianIsoParts(
  input: string,
): { year: number; month: number; day: number } | null {
  const datePart = input.trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

export function getDaysInEthiopicMonth(ethYear: number, ethMonth: number): number {
  if (!Number.isInteger(ethYear) || ethYear < 1 || ethYear > 9999 || !Number.isInteger(ethMonth)) {
    return 0;
  }
  if (ethMonth >= 1 && ethMonth <= 12) {
    return 30;
  }
  if (ethMonth === 13) {
    try {
      toGC(ethYear, 13, 6);
      return 6;
    } catch {
      return 5;
    }
  }
  return 0;
}

export function gregorianIsoToEthiopic(isoDate: string): EthiopicDateParts | null {
  const parsed = parseGregorianIsoParts(isoDate);
  if (!parsed) {
    return null;
  }

  try {
    const ec = toEC(parsed.year, parsed.month, parsed.day);
    return { year: ec.year, month: ec.month, day: ec.day };
  } catch {
    return null;
  }
}

export function ethiopicToGregorianIso(
  ethYear: number,
  ethMonth: number,
  ethDay: number,
): string | null {
  const maxDay = getDaysInEthiopicMonth(ethYear, ethMonth);
  if (maxDay === 0 || !Number.isInteger(ethDay) || ethDay < 1 || ethDay > maxDay) {
    return null;
  }

  try {
    const gc = toGC(ethYear, ethMonth, ethDay);
    return formatGregorianPartsIso(gc.year, gc.month, gc.day);
  } catch {
    return null;
  }
}

export function getEthiopicMonthOptions(locale: CalendarLocale = 'en'): EthiopicMonthOption[] {
  const names =
    locale === 'am'
      ? monthNames.amharic
      : locale === 'ti'
        ? TIGRINYA_ETHIOPIC_MONTHS
        : monthNames.english;

  return names.map((label, index) => ({
    month: index + 1,
    label,
  }));
}

export function formatEthiopicDate(isoDate: string, locale: CalendarLocale = 'en'): string {
  const ec = gregorianIsoToEthiopic(isoDate);
  if (!ec) {
    return '';
  }

  const options = getEthiopicMonthOptions(locale);
  const monthLabel = options[ec.month - 1]?.label ?? String(ec.month);
  return `${monthLabel} ${ec.day}, ${ec.year}`;
}

export function formatEthiopicCompactDate(isoDate: string): string {
  const ec = gregorianIsoToEthiopic(isoDate);
  if (!ec) {
    return '';
  }
  return `E.C. ${ec.day}/${ec.month}/${ec.year}`;
}

export function formatCalendarDateRange(
  startIso: string,
  endIso: string,
  mode: 'ec' | 'gc' | 'dual',
): { primary: string; secondary?: string } {
  const startGc = startIso.trim().slice(0, 10);
  const endGc = endIso.trim().slice(0, 10);
  const gcRange = `${startGc} - ${endGc}`;
  const startEc = formatEthiopicCompactDate(startIso);
  const endEc = formatEthiopicCompactDate(endIso);
  const ecRange = startEc && endEc ? `${startEc} - ${endEc}` : gcRange;

  if (mode === 'gc') {
    return { primary: gcRange };
  }
  if (mode === 'dual') {
    return {
      primary: ecRange,
      secondary: gcRange !== ecRange ? gcRange : undefined,
    };
  }
  return { primary: ecRange };
}

export function formatDualCalendarDate(
  isoDate: string,
  locale: CalendarLocale = 'en',
): { gc: string; ec: string } {
  const parsed = parseGregorianIsoParts(isoDate);
  if (!parsed) {
    return { gc: '', ec: '' };
  }

  return {
    gc: formatGregorianPartsIso(parsed.year, parsed.month, parsed.day),
    ec: formatEthiopicDate(isoDate, locale),
  };
}

export function addLeaseMonthsIso(startIso: string, months: number): string {
  const parsedParts = parseGregorianIsoParts(startIso);
  if (!parsedParts || !Number.isFinite(months)) {
    return '';
  }

  const base = parseISO(
    formatGregorianPartsIso(parsedParts.year, parsedParts.month, parsedParts.day),
  );
  if (!isValid(base)) {
    return '';
  }

  return format(addMonths(base, Math.round(months)), 'yyyy-MM-dd');
}
