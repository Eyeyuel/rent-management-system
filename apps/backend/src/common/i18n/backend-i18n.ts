import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from '@rent/shared-config';
import type { AppLanguage } from '@rent/shared-types';

export const ETHIOPIC_FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Ethiopic", "Nyala", "Ebrima", "Abyssinica SIL", sans-serif';

export function parseAppLanguage(headerValue?: string | string[]): AppLanguage {
  const raw = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (!raw) {
    return DEFAULT_LANGUAGE;
  }
  const normalized = raw.trim().toLowerCase().slice(0, 2);
  if (normalized === 'am' || normalized === 'ti' || normalized === 'en') {
    return normalized;
  }
  return DEFAULT_LANGUAGE;
}

export function getIntlLocale(locale: AppLanguage): string {
  return SUPPORTED_LANGUAGES.find((entry) => entry.code === locale)?.intlLocale ?? 'en-US';
}

export interface BackendDocumentDictionary {
  appName: string;
  totalLabel: string;
  roomPrefix: string;
  printedOfflineFooter: string;
  generatedAtLabel: string;
  generatedByLabel: string;
  preparedByLabel: string;
  reportLabel: string;
  billingMonthLabel: string;
  asOfLabel: string;
  monthLabel: string;
  noRecordsFilter: string;
  registeredUsersLabel: string;
  auditLogEntriesLabel: string;
  samplePdfTitle: string;
  samplePdfSubtitle: string;
  samplePdfFooter: string;
  statusMap: Record<string, string>;
  sample: {
    pdfTitle: string;
    pdfSubtitle: string;
    sheetName: string;
    wordHeading: string;
    databaseStatusLabel: string;
    dbConnected: (userCount: number, auditCount: number) => string;
    dbNotConfigured: string;
    totalSummaryLabel: string;
    generatedBySummary: (name: string) => string;
    headers: [string, string, string, string];
  };
  receipt: {
    pageTitle: (entryNumber: string) => string;
    subtitle: string;
    date: string;
    tenant: string;
    propertyRoom: string;
    leaseRef: string;
    paymentMethod: string;
    appliedPeriod: string;
    notesReason: string;
    amount: string;
    recordedBy: (user: string) => string;
    systemUser: string;
    appendOnlyFooter: string;
  };
  invoice: {
    pageTitle: (leaseNumber: string, periodMonth: string) => string;
    subtitle: string;
    dueDate: string;
    status: string;
    lineDescription: string;
    lineCategory: string;
    lineMeter: string;
    lineAmount: string;
    baseRent: string;
    vatLabel: (ratePercent: string) => string;
    withholdingLabel: (ratePercent: string) => string;
    utilitiesTotal: string;
    lateFeeTotal: string;
    totalPayable: string;
    paidToDate: string;
    outstandingBalance: string;
    lineTypes: Record<string, string>;
    chargeStatuses: Record<string, string>;
  };
  reports: {
    collectionTitle: (month: string) => string;
    collectionSubtitle: string;
    collectionHeaders: [string, string, string, string, string, string];
    overdueTitle: string;
    overdueSubtitle: (month: string) => string;
    overduePdfHeaders: [string, string, string, string, string, string];
    overdueExcelHeaders: [string, string, string, string, string, string, string, string];
    occupancyTitle: string;
    occupancySubtitle: string;
    occupancyPdfHeaders: [string, string, string, string, string, string, string];
    occupancyExcelHeaders: [string, string, string, string, string, string, string, string, string];
    expenseTitle: (month: string) => string;
    expenseSubtitle: string;
    expenseHeaders: [string, string, string];
    rosterTitle: string;
    rosterSubtitle: string;
    rosterPdfHeaders: [string, string, string, string, string, string, string];
    rosterExcelHeaders: [string, string, string, string, string, string, string, string];
  };
  word: {
    agreementHeading: string;
    contractTermHeader: string;
    valueHeader: string;
    leaseNumber: string;
    buildingAddress: string;
    premisesRoom: string;
    floorLabel: (floor: number, roomType: string) => string;
    tenantName: string;
    tenantPhone: string;
    idPassportRef: string;
    idOnFile: string;
    leaseTerm: string;
    leaseTermRange: (start: string, end: string) => string;
    monthlyRent: string;
    securityDeposit: string;
    monthlyBillingDay: string;
    billingDayText: (day: number) => string;
    agreementRef: string;
    issuedOn: string;
    agreementPreamble: (buildingName: string, tenantName: string, roomNumber: string) => string;
    covenantsHeading: string;
    covenants: (billingDay: number) => [string, string, string];
    preparedBy: string;
    overdueHeading: string;
    noticeDate: string;
    tenantLabel: string;
    premisesLabel: string;
    leaseRefLabel: string;
    overdueIntro: (tenantName: string, balanceFormatted: string) => string;
    overdueHeaders: [string, string, string, string, string];
    currentBalanceLabel: string;
    issuedBy: string;
  };
}

const EN_DICT: BackendDocumentDictionary = {
  appName: 'Rent Management System',
  totalLabel: 'TOTAL',
  roomPrefix: 'Room',
  printedOfflineFooter: 'Printed from offline desktop workspace',
  generatedAtLabel: 'Generated At',
  generatedByLabel: 'Generated By',
  preparedByLabel: 'Prepared by',
  reportLabel: 'Report',
  billingMonthLabel: 'Billing Month',
  asOfLabel: 'As Of',
  monthLabel: 'Month',
  noRecordsFilter: 'No records for selected filter.',
  registeredUsersLabel: 'Registered Users',
  auditLogEntriesLabel: 'Audit Log Entries',
  samplePdfTitle: 'Rent Management System — Sample Statement',
  samplePdfSubtitle: 'Offline Desktop PDF Pipeline Verification',
  samplePdfFooter: 'Printed cleanly via hidden Chromium window without navigation chrome.',
  statusMap: {
    PAYMENT: 'Payment',
    ADJUSTMENT: 'Adjustment',
    REVERSAL: 'Reversal',
    CASH: 'Cash',
    BANK_TRANSFER: 'Bank Transfer',
    CHECK: 'Check',
    CHEQUE: 'Cheque',
    MOBILE_MONEY: 'Mobile Money',
    OTHER: 'Other',
  },
  sample: {
    pdfTitle: 'Rent Collection Summary',
    pdfSubtitle: 'Sample A4 Printable Statement',
    sheetName: 'System Summary',
    wordHeading: 'Rent Management System — Sample Summary Report',
    databaseStatusLabel: 'Database Status',
    dbConnected: (u, a) => `Connected (${u} users, ${a} audit entries)`,
    dbNotConfigured: 'Not configured',
    totalSummaryLabel: 'Sample Total',
    generatedBySummary: (name) => `Generated by ${name}`,
    headers: ['Category', 'Description', 'Units', 'Amount (ETB)'],
  },
  receipt: {
    pageTitle: (entryNumber) => `Payment Receipt ${entryNumber}`,
    subtitle: 'Official Local Ledger Receipt',
    date: 'Date',
    tenant: 'Tenant',
    propertyRoom: 'Property / Room',
    leaseRef: 'Lease Reference',
    paymentMethod: 'Payment Method',
    appliedPeriod: 'Applied Period',
    notesReason: 'Notes / Reason',
    amount: 'Amount',
    recordedBy: (user) => `Recorded by: ${user}`,
    systemUser: 'System',
    appendOnlyFooter: 'Append-only ledger record',
  },
  invoice: {
    pageTitle: (leaseNumber, periodMonth) => `Rent Invoice ${leaseNumber} (${periodMonth})`,
    subtitle: 'Itemized Monthly Rent & Utility Statement',
    dueDate: 'Due Date',
    status: 'Charge Status',
    lineDescription: 'Description',
    lineCategory: 'Category',
    lineMeter: 'Usage / Meter',
    lineAmount: 'Amount',
    baseRent: 'Base Monthly Rent',
    vatLabel: (ratePercent) => `VAT (${ratePercent}% on Base Rent)`,
    withholdingLabel: (ratePercent) => `Withholding Tax (-${ratePercent}% on Base Rent)`,
    utilitiesTotal: 'Utilities & Service Fees',
    lateFeeTotal: 'Late Fee',
    totalPayable: 'Net Collectible Total',
    paidToDate: 'Paid to Date',
    outstandingBalance: 'Outstanding Balance',
    lineTypes: {
      BASE_RENT: 'Base Rent',
      UTILITY: 'Utility',
      SERVICE_FEE: 'Service Fee',
      LATE_FEE: 'Late Fee',
    },
    chargeStatuses: {
      OPEN: 'Open',
      PARTIAL: 'Partial',
      PAID: 'Paid',
      VOID: 'Void',
    },
  },
  reports: {
    collectionTitle: (month) => `Rent Collection Summary — ${month}`,
    collectionSubtitle: 'Building-level billing vs. net ledger collections',
    collectionHeaders: ['Code', 'Building', 'Billed', 'Collected', 'Outstanding', 'Rate %'],
    overdueTitle: 'Overdue Balances Statement',
    overdueSubtitle: (month) => `Open & partial unpaid charges as of ${month}`,
    overduePdfHeaders: [
      'Lease #',
      'Building / Room',
      'Tenant',
      'Phone',
      'Periods',
      'Overdue Amount',
    ],
    overdueExcelHeaders: [
      'Lease #',
      'Building',
      'Room',
      'Tenant',
      'Phone',
      'Periods',
      'Earliest Due',
      'Overdue',
    ],
    occupancyTitle: 'Building Occupancy Statement',
    occupancySubtitle: 'Current room inventory and active lease utilization',
    occupancyPdfHeaders: [
      'Code',
      'Building',
      'Total',
      'Occupied',
      'Vacant',
      'Rate %',
      'Active Monthly Rent',
    ],
    occupancyExcelHeaders: [
      'Code',
      'Building',
      'Total',
      'Occupied',
      'Vacant',
      'Maint.',
      'Occupancy %',
      'Potential Rent',
      'Active Rent',
    ],
    expenseTitle: (month) => `Expense Statement — ${month}`,
    expenseSubtitle: 'Posted non-voided operating expenses by category',
    expenseHeaders: ['Category', 'Entries', 'Total Amount'],
    rosterTitle: 'Active Tenant & Lease Roster',
    rosterSubtitle: 'Active leases with billing terms and current receivable balance',
    rosterPdfHeaders: ['Tenant', 'Phone', 'Property / Room', 'Lease #', 'Rent', 'Balance', 'Ends'],
    rosterExcelHeaders: [
      'Tenant',
      'Phone',
      'Building',
      'Room',
      'Lease #',
      'Monthly Rent',
      'Balance',
      'End Date',
    ],
  },
  word: {
    agreementHeading: 'COMMERCIAL & RESIDENTIAL RENTAL LEASE AGREEMENT',
    contractTermHeader: 'Contract Term',
    valueHeader: 'Value',
    leaseNumber: 'Lease Number',
    buildingAddress: 'Building & Address',
    premisesRoom: 'Premises / Room',
    floorLabel: (floor, roomType) => `Floor ${floor}, ${roomType}`,
    tenantName: 'Tenant Name',
    tenantPhone: 'Tenant Phone',
    idPassportRef: 'ID / Passport Ref',
    idOnFile: 'On file',
    leaseTerm: 'Lease Term',
    leaseTermRange: (start, end) => `${start} to ${end}`,
    monthlyRent: 'Monthly Rent',
    securityDeposit: 'Security Deposit',
    monthlyBillingDay: 'Monthly Billing Day',
    billingDayText: (day) => `Day ${day} of each month`,
    agreementRef: 'Agreement Reference',
    issuedOn: 'Issued On',
    agreementPreamble: (buildingName, tenantName, roomNumber) =>
      `This Rental Agreement is entered into between Management ("Landlord") of ${buildingName} and ${tenantName} ("Tenant") for the lease of Room ${roomNumber}.`,
    covenantsHeading: 'Standard Covenants',
    covenants: (billingDay) => [
      `1. Rent is payable monthly on or before day ${billingDay} of each billing period.`,
      '2. The Tenant shall maintain the premises in good order and notify Management promptly of any maintenance needs.',
      '3. Security deposit will be refunded upon inspection and settlement of all outstanding balances at lease end.',
    ],
    preparedBy: 'Prepared By',
    overdueHeading: 'NOTICE OF OUTSTANDING RENT BALANCE',
    noticeDate: 'Notice Date',
    tenantLabel: 'Tenant',
    premisesLabel: 'Premises',
    leaseRefLabel: 'Lease Reference',
    overdueIntro: (tenantName, balanceFormatted) =>
      `Dear ${tenantName}, our accounting ledger shows an outstanding balance of ${balanceFormatted}. Please arrange settlement promptly to avoid further late action.`,
    overdueHeaders: ['Period', 'Due Date', 'Billed', 'Paid', 'Outstanding'],
    currentBalanceLabel: 'Current Balance',
    issuedBy: 'Issued By',
  },
};

const AM_DICT: BackendDocumentDictionary = {
  appName: 'የኪራይ አስተዳደር ስርዓት',
  totalLabel: 'ጠቅላላ',
  roomPrefix: 'ክፍል',
  printedOfflineFooter: 'ከመስመር ውጭ ከዴስክቶፕ ስርዓት የታተመ',
  generatedAtLabel: 'የተፈጠረበት ጊዜ',
  generatedByLabel: 'ያዘጋጀው',
  preparedByLabel: 'ያዘጋጀው',
  reportLabel: 'ሪፖርት',
  billingMonthLabel: 'የክፍያ ወር',
  asOfLabel: 'እስከ ቀን',
  monthLabel: 'ወር',
  noRecordsFilter: 'ለተመረጠው ማጣሪያ ምንም መዝገብ የለም።',
  registeredUsersLabel: 'የተመዘገቡ ተጠቃሚዎች',
  auditLogEntriesLabel: 'የኦዲት መዝገቦች',
  samplePdfTitle: 'የኪራይ አስተዳደር ስርዓት — ናሙና መግለጫ',
  samplePdfSubtitle: 'ከመስመር ውጭ ዴስክቶፕ PDF ህትመት ማረጋገጫ',
  samplePdfFooter: 'ያለ ዳሰሳ አሞሌ በድብቅ የChromium መስኮት በንጽህና የታተመ።',
  statusMap: {
    PAYMENT: 'ክፍያ',
    ADJUSTMENT: 'ማስተካከያ',
    REVERSAL: 'ተመላሽ',
    CASH: 'በጥሬ ገንዘብ',
    BANK_TRANSFER: 'የባንክ ዝውውር',
    CHECK: 'ቼክ',
    CHEQUE: 'ቼክ',
    MOBILE_MONEY: 'ሞባይል ገንዘብ',
    OTHER: 'ሌላ',
  },
  sample: {
    pdfTitle: 'የኪራይ አሰባሰብ ማጠቃለያ',
    pdfSubtitle: 'ናሙና A4 ሊታተም የሚችል መግለጫ',
    sheetName: 'የስርዓት ማጠቃለያ',
    wordHeading: 'የኪራይ አስተዳደር ስርዓት — የናሙና ማጠቃለያ ሪፖርት',
    databaseStatusLabel: 'የዳታቤዝ ሁኔታ',
    dbConnected: (u, a) => `ተገናኝቷል (${u} ተጠቃሚዎች፣ ${a} የኦዲት መዝገቦች)`,
    dbNotConfigured: 'አልተዋቀረም',
    totalSummaryLabel: 'ጠቅላላ ድምር',
    generatedBySummary: (name) => `ያዘጋጀው: ${name}`,
    headers: ['ምድብ', 'መግለጫ', 'ብዛት', 'መጠን (ብር)'],
  },
  receipt: {
    pageTitle: (entryNumber) => `የክፍያ ደረሰኝ ${entryNumber}`,
    subtitle: 'ይፋዊ የአካባቢ ሌጀር ደረሰኝ',
    date: 'ቀን',
    tenant: 'ተከራይ',
    propertyRoom: 'ንብረት / ክፍል',
    leaseRef: 'የውል ማጣቀሻ',
    paymentMethod: 'የክፍያ ዘዴ',
    appliedPeriod: 'የክፍያ ወር',
    notesReason: 'ማስታወሻ / ምክንያት',
    amount: 'መጠን',
    recordedBy: (user) => `የመዘገበው: ${user}`,
    systemUser: 'ስርዓት',
    appendOnlyFooter: 'የማይሰረዝ የሌጀር መዝገብ',
  },
  invoice: {
    pageTitle: (leaseNumber, periodMonth) => `የኪራይ ደረሰኝ ${leaseNumber} (${periodMonth})`,
    subtitle: 'ዝርዝር የወርሃዊ ኪራይ እና የአገልግሎት ክፍያ መግለጫ',
    dueDate: 'የመክፈያ ቀን',
    status: 'የክፍያ ሁኔታ',
    lineDescription: 'መግለጫ',
    lineCategory: 'ምድብ',
    lineMeter: 'ፍጆታ / ቆጣሪ',
    lineAmount: 'መጠን',
    baseRent: 'መሰረታዊ ወርሃዊ ኪራይ',
    vatLabel: (ratePercent) => `ተ.እ.ታ (${ratePercent}% በመሰረታዊ ኪራይ ላይ)`,
    withholdingLabel: (ratePercent) => `የተቀነሰ ግብር (-${ratePercent}% በመሰረታዊ ኪራይ ላይ)`,
    utilitiesTotal: 'ውሃ፣ መብራት እና አገልግሎቶች',
    lateFeeTotal: 'የዘገየ ክፍያ ቅጣት',
    totalPayable: 'ጠቅላላ የሚከፈል መጠን',
    paidToDate: 'እስካሁን የተከፈለ',
    outstandingBalance: 'ቀሪ ሂሳብ',
    lineTypes: {
      BASE_RENT: 'መሰረታዊ ኪራይ',
      UTILITY: 'መገልገያ',
      SERVICE_FEE: 'የአገልግሎት ክፍያ',
      LATE_FEE: 'የመዘግየት ቅጣት',
    },
    chargeStatuses: {
      OPEN: 'ክፍት',
      PARTIAL: 'በከፊል የተከፈለ',
      PAID: 'ተከፍሏል',
      VOID: 'የተሰረዘ',
    },
  },
  reports: {
    collectionTitle: (month) => `የኪራይ አሰባሰብ ማጠቃለያ — ${month}`,
    collectionSubtitle: 'በህንጻ ደረጃ የተጠየቀ እና የተጣራ የተሰበሰበ ንጽጽር',
    collectionHeaders: ['ኮድ', 'ህንጻ', 'የተጠየቀ', 'የተሰበሰበ', 'ያልተከፈለ', 'መጠን %'],
    overdueTitle: 'ያለፈባቸው ቀሪ ሂሳቦች መግለጫ',
    overdueSubtitle: (month) => `እስከ ${month} ድረስ ያልተከፈሉ ክፍት እና ከፊል ክፍያዎች`,
    overduePdfHeaders: ['የውል ቁ.', 'ህንጻ / ክፍል', 'ተከራይ', 'ስልክ', 'ወራት', 'ያለፈበት መጠን'],
    overdueExcelHeaders: ['የውል ቁ.', 'ህንጻ', 'ክፍል', 'ተከራይ', 'ስልክ', 'ወራት', 'የመጀመሪያ መክፈያ ቀን', 'ያለፈበት'],
    occupancyTitle: 'የህንጻ መያዝ ሁኔታ መግለጫ',
    occupancySubtitle: 'የክፍሎች ብዛት እና ንቁ የውል አጠቃቀም',
    occupancyPdfHeaders: ['ኮድ', 'ህንጻ', 'ጠቅላላ', 'የተያዙ', 'ክፍት', 'መጠን %', 'ንቁ ወርሃዊ ኪራይ'],
    occupancyExcelHeaders: [
      'ኮድ',
      'ህንጻ',
      'ጠቅላላ',
      'የተያዙ',
      'ክፍት',
      'ጥገና',
      'የመያዝ %',
      'ሊገኝ የሚችል ኪራይ',
      'ንቁ ኪራይ',
    ],
    expenseTitle: (month) => `የወጪ መግለጫ — ${month}`,
    expenseSubtitle: 'ያልተሰረዙ የተመዘገቡ የስራ ወጪዎች በምድብ',
    expenseHeaders: ['ምድብ', 'መዝገቦች', 'ጠቅላላ መጠን'],
    rosterTitle: 'ንቁ የተከራዮች እና የውሎች ዝርዝር',
    rosterSubtitle: 'ንቁ ውሎች ከክፍያ ውል እና የአሁኑ ቀሪ ሂሳብ ጋር',
    rosterPdfHeaders: ['ተከራይ', 'ስልክ', 'ንብረት / ክፍል', 'የውል ቁ.', 'ኪራይ', 'ቀሪ ሂሳብ', 'ያበቃል'],
    rosterExcelHeaders: ['ተከራይ', 'ስልክ', 'ህንጻ', 'ክፍል', 'የውል ቁ.', 'ወርሃዊ ኪራይ', 'ቀሪ ሂሳብ', 'የመጨረሻ ቀን'],
  },
  word: {
    agreementHeading: 'የንግድ እና የመኖሪያ ቤት የኪራይ ውል ስምምነት',
    contractTermHeader: 'የውል መረጃ',
    valueHeader: 'ዝርዝር',
    leaseNumber: 'የውል ቁጥር',
    buildingAddress: 'ህንጻ እና አድራሻ',
    premisesRoom: 'ንብረት / ክፍል',
    floorLabel: (floor, roomType) => `ወለል ${floor}፣ ${roomType}`,
    tenantName: 'የተከራይ ስም',
    tenantPhone: 'የተከራይ ስልክ',
    idPassportRef: 'መታወቂያ / ፓስፖርት',
    idOnFile: 'በመዝገብ ላይ አለ',
    leaseTerm: 'የውል ጊዜ',
    leaseTermRange: (start, end) => `ከ${start} እስከ ${end}`,
    monthlyRent: 'ወርሃዊ ኪራይ',
    securityDeposit: 'ተቀማጭ ዋስትና',
    monthlyBillingDay: 'ወርሃዊ የክፍያ ቀን',
    billingDayText: (day) => `በየወሩ ቀን ${day}`,
    agreementRef: 'የስምምነት ማጣቀሻ',
    issuedOn: 'የተሰጠበት ቀን',
    agreementPreamble: (buildingName, tenantName, roomNumber) =>
      `ይህ የኪራይ ውል ስምምነት በ${buildingName} አስተዳደር ("አከራይ") እና በ${tenantName} ("ተከራይ") መካከል ክፍል ${roomNumber}ን ለማከራየት የተፈረመ ነው።`,
    covenantsHeading: 'መሠረታዊ የውል ግዴታዎች',
    covenants: (billingDay) => [
      `1. ወርሃዊ ኪራይ በየወሩ እስከ ቀን ${billingDay} ወይም ከዚያ በፊት መከፈል አለበት።`,
      '2. ተከራዩ ንብረቱን በጥንቃቄ መያዝ እና የጥገና ፍላጎት ሲኖር ወዲያውኑ ለአስተዳደሩ ማሳወቅ አለበት።',
      '3. የተቀማጭ ዋስትና ገንዘብ ውሉ ሲጠናቀቅ ከፍተሻ እና ሁሉም ቀሪ ሂሳቦች ከተዘጉ በኋላ ይመለሳል።',
    ],
    preparedBy: 'ያዘጋጀው',
    overdueHeading: 'ያልተከፈለ የኪራይ ቀሪ ሂሳብ ማስታወቂያ',
    noticeDate: 'የማስታወቂያ ቀን',
    tenantLabel: 'ተከራይ',
    premisesLabel: 'ንብረት',
    leaseRefLabel: 'የውል ማጣቀሻ',
    overdueIntro: (tenantName, balanceFormatted) =>
      `ውድ ${tenantName}፣ የሂሳብ መዝገባችን ${balanceFormatted} ያልተከፈለ ቀሪ ሂሳብ ያሳያል። እባክዎ ተጨማሪ የዘገየ ክፍያ እርምጃ እንዳይወሰድ በአፋጣኝ ይክፈሉ።`,
    overdueHeaders: ['ወር', 'መክፈያ ቀን', 'የተጠየቀ', 'የተከፈለ', 'ያልተከፈለ'],
    currentBalanceLabel: 'የአሁኑ ቀሪ ሂሳብ',
    issuedBy: 'የላከው',
  },
};

const TI_DICT: BackendDocumentDictionary = {
  appName: 'ስርዓት ምምሕዳር ክራይ',
  totalLabel: 'ጠቕላላ',
  roomPrefix: 'ክፍሊ',
  printedOfflineFooter: 'ብዘይ ኢንተርነት ካብ ዴስክቶፕ ዝተሓተመ',
  generatedAtLabel: 'ዝተፈጥረሉ ግዜ',
  generatedByLabel: 'ዘዳለዎ',
  preparedByLabel: 'ዘዳለዎ',
  reportLabel: 'ጸብጻብ',
  billingMonthLabel: 'ወርሒ ክፍሊት',
  asOfLabel: 'ክሳብ ዕለት',
  monthLabel: 'ወርሒ',
  noRecordsFilter: 'ንዝተመርጸ መጻረዪ ዝተረኽበ መዝገብ የለን።',
  registeredUsersLabel: 'ዝተመዝገቡ ተጠቀምቲ',
  auditLogEntriesLabel: 'መዝገባት ኦዲት',
  samplePdfTitle: 'ስርዓት ምምሕዳር ክራይ — ናሙና መግለጺ',
  samplePdfSubtitle: 'ካብ መስመር ወጻኢ ዴስክቶፕ PDF ሕትመት ምርግጋጽ',
  samplePdfFooter: 'ብዘይ መምረጺ መስኮት ብጽሩይ ብChromium ዝተሓተመ።',
  statusMap: {
    PAYMENT: 'ክፍሊት',
    ADJUSTMENT: 'ምስትኽኻል',
    REVERSAL: 'ምምላስ',
    CASH: 'ብጥረ ገንዘብ',
    BANK_TRANSFER: 'ብባንክ ምስግጋር',
    CHECK: 'ቸክ',
    CHEQUE: 'ቸክ',
    MOBILE_MONEY: 'ሞባይል ገንዘብ',
    OTHER: 'ካልእ',
  },
  sample: {
    pdfTitle: 'ጽማቕ ኣከባብ ክራይ',
    pdfSubtitle: 'ናሙና A4 ዝሕተም መግለጺ',
    sheetName: 'ጽማቕ ስርዓት',
    wordHeading: 'ስርዓት ምምሕዳር ክራይ — ናሙና ጽማቕ ጸብጻብ',
    databaseStatusLabel: 'ኩነታት ዳታቤዝ',
    dbConnected: (u, a) => `ተራኺቡ (${u} ተጠቀምቲ፣ ${a} መዝገባት ኦዲት)`,
    dbNotConfigured: 'ኣይተዋደደን',
    totalSummaryLabel: 'ጠቕላላ ድምር',
    generatedBySummary: (name) => `ዘዳለዎ: ${name}`,
    headers: ['ምድብ', 'መግለጺ', 'ብዝሒ', 'መጠን (ብር)'],
  },
  receipt: {
    pageTitle: (entryNumber) => `ደረሰኝ ክፍሊት ${entryNumber}`,
    subtitle: 'ወግዓዊ ከባብያዊ ደረሰኝ ሌጀር',
    date: 'ዕለት',
    tenant: 'ተኻራዪ',
    propertyRoom: 'ንብረት / ክፍሊ',
    leaseRef: 'መወከሲ ውዕል',
    paymentMethod: 'ኣገባብ ክፍሊት',
    appliedPeriod: 'ወርሒ ክፍሊት',
    notesReason: 'መዘኻኸሪ / ምኽንያት',
    amount: 'መጠን',
    recordedBy: (user) => `ዝመዝገቦ: ${user}`,
    systemUser: 'ስርዓት',
    appendOnlyFooter: 'ዘይስረዝ መዝገብ ሌጀር',
  },
  invoice: {
    pageTitle: (leaseNumber, periodMonth) => `ደረሰኝ ክራይ ${leaseNumber} (${periodMonth})`,
    subtitle: 'ዝርዝር ወርሓዊ ክራይን ክፍሊት ኣገልግሎትን',
    dueDate: 'መኽፈሊ ዕለት',
    status: 'ኩነታት ክፍሊት',
    lineDescription: 'መግለጺ',
    lineCategory: 'ምድብ',
    lineMeter: 'ፍጆታ / ቆጻሪ',
    lineAmount: 'መጠን',
    baseRent: 'መሰረታዊ ወርሓዊ ክራይ',
    vatLabel: (ratePercent) => `ተ.እ.ታ (${ratePercent}% ኣብ መሰረታዊ ክራይ)`,
    withholdingLabel: (ratePercent) => `ዝተቖርጸ ግብሪ (-${ratePercent}% ኣብ መሰረታዊ ክራይ)`,
    utilitiesTotal: 'ማይ፣ መብራህትን ኣገልግሎታትን',
    lateFeeTotal: 'መቕጻዕቲ ምድንጓይ',
    totalPayable: 'ጠቕላላ ዝኽፈል መጠን',
    paidToDate: 'ክሳብ ሕጂ ዝተኸፈለ',
    outstandingBalance: 'ዝተረፈ ሒሳብ',
    lineTypes: {
      BASE_RENT: 'መሰረታዊ ክራይ',
      UTILITY: 'መገልገሊ',
      SERVICE_FEE: 'ክፍሊት ኣገልግሎት',
      LATE_FEE: 'መቕጻዕቲ ምድንጓይ',
    },
    chargeStatuses: {
      OPEN: 'ክፉት',
      PARTIAL: 'ብኸፊል ዝተኸፈለ',
      PAID: 'ተኸፊሉ',
      VOID: 'ዝተሰረዘ',
    },
  },
  reports: {
    collectionTitle: (month) => `ጽማቕ ኣከባብ ክራይ — ${month}`,
    collectionSubtitle: 'ብደረጃ ህንጻ ዝተሓተተን ጽሩይ ዝተኣከበን ንጽጽር',
    collectionHeaders: ['ኮድ', 'ህንጻ', 'ዝተሓተተ', 'ዝተኣከበ', 'ዝተረፈ', 'መጠን %'],
    overdueTitle: 'መግለጺ ዝተደናጎዩ ሒሳባት',
    overdueSubtitle: (month) => `ክሳብ ${month} ዘይተኸፈሉ ክፉታትን ብኸፊልን ክፍሊታት`,
    overduePdfHeaders: ['ቁጽሪ ውዕል', 'ህንጻ / ክፍሊ', 'ተኻራዪ', 'ተሌፎን', 'እዋናት', 'ዝሓለፎ መጠን'],
    overdueExcelHeaders: ['ቁጽሪ ውዕል', 'ህንጻ', 'ክፍሊ', 'ተኻራዪ', 'ተሌፎን', 'እዋናት', 'ቀዳማይ መኽፈሊ ዕለት', 'ዝሓለፎ'],
    occupancyTitle: 'መግለጺ ምትሓዝ ህንጻታት',
    occupancySubtitle: 'ህሉው ብዝሒ ክፍልታትን ንጡፍ ኣጠቓቕማ ውዕልን',
    occupancyPdfHeaders: ['ኮድ', 'ህንጻ', 'ጠቕላላ', 'ዝተታሕዙ', 'ክፍቲ', 'መጠን %', 'ንጡፍ ወርሓዊ ክራይ'],
    occupancyExcelHeaders: [
      'ኮድ',
      'ህንጻ',
      'ጠቕላላ',
      'ዝተታሕዙ',
      'ክፍቲ',
      'ጽገና',
      'ምትሓዝ %',
      'ክርከብ ዝኽእል ክራይ',
      'ንጡፍ ክራይ',
    ],
    expenseTitle: (month) => `መግለጺ ወጻኢ — ${month}`,
    expenseSubtitle: 'ዘይተሰረዙ ዝተመዝገቡ ወጻኢታት ስራሕ ብምድብ',
    expenseHeaders: ['ምድብ', 'መዝገባት', 'ጠቕላላ መጠን'],
    rosterTitle: 'ዝርዝር ንጡፋት ተኻረይትን ውዕላትን',
    rosterSubtitle: 'ንጡፋት ውዕላት ምስ ቅጥዕታት ክፍሊትን ህሉው ዝተረፈ ሒሳብን',
    rosterPdfHeaders: ['ተኻራዪ', 'ተሌፎን', 'ንብረት / ክፍሊ', 'ቁጽሪ ውዕል', 'ክራይ', 'ዝተረፈ', 'ይውዳእ'],
    rosterExcelHeaders: ['ተኻራዪ', 'ተሌፎን', 'ህንጻ', 'ክፍሊ', 'ቁጽሪ ውዕል', 'ወርሓዊ ክራይ', 'ዝተረፈ', 'መወዳእታ ዕለት'],
  },
  word: {
    agreementHeading: 'ውዕል ስምምዕ ክራይ ንግድን መንበርን',
    contractTermHeader: 'ሓበሬታ ውዕል',
    valueHeader: 'ዝርዝር',
    leaseNumber: 'ቁጽሪ ውዕል',
    buildingAddress: 'ህንጻን ኣድራሻን',
    premisesRoom: 'ንብረት / ክፍሊ',
    floorLabel: (floor, roomType) => `ደርቢ ${floor}፣ ${roomType}`,
    tenantName: 'ስም ተኻራዪ',
    tenantPhone: 'ተሌፎን ተኻራዪ',
    idPassportRef: 'መንነት / ፓስፖርት',
    idOnFile: 'ኣብ መዝገብ ኣሎ',
    leaseTerm: 'እዋን ውዕል',
    leaseTermRange: (start, end) => `ካብ ${start} ክሳብ ${end}`,
    monthlyRent: 'ወርሓዊ ክራይ',
    securityDeposit: 'መትሓዚ ዋሕስ',
    monthlyBillingDay: 'ወርሓዊ መዓልቲ ክፍሊት',
    billingDayText: (day) => `ኣብ ነፍሲ ወከፍ ወርሒ መዓልቲ ${day}`,
    agreementRef: 'መወከሲ ስምምዕ',
    issuedOn: 'ዝተዋህበሉ ዕለት',
    agreementPreamble: (buildingName, tenantName, roomNumber) =>
      `እዚ ውዕል ክራይ ኣብ መንጎ ምምሕዳር ${buildingName} ("ኣካራዪ") ከምኡውን ${tenantName} ("ተኻራዪ") ክፍሊ ${roomNumber} ንምክራይ ዝተፈረመ እዩ።`,
    covenantsHeading: 'መሰረታዊ ግዴታታት ውዕል',
    covenants: (billingDay) => [
      `1. ወርሓዊ ክራይ ኣብ ነፍሲ ወከፍ ወርሒ ክሳብ መዓልቲ ${billingDay} ወይ ቅድሚኡ ክኽፈል ኣለዎ።`,
      '2. ተኻራዪ ነቲ ንብረት ብጽቡቕ ክሕሎ ከምኡውን ጽገና እንተድልዩ ብቕልጡፍ ንምምሕዳር ከፍልጥ ኣለዎ።',
      '3. መትሓዚ ዋሕስ ኣብ መወዳእታ ውዕል ድሕሪ ፍተሻን ምዝዛም ኩሎም ዝተረፉ ሒሳባትን ይምለስ።',
    ],
    preparedBy: 'ዘዳለዎ',
    overdueHeading: 'መጠንቀቕታ ዘይተኸፍለ ዕዳ ክራይ',
    noticeDate: 'ዕለት መጠንቀቕታ',
    tenantLabel: 'ተኻራዪ',
    premisesLabel: 'ንብረት',
    leaseRefLabel: 'መወከሲ ውዕል',
    overdueIntro: (tenantName, balanceFormatted) =>
      `ዝኸበርካ ${tenantName}፣ መዝገብ ሒሳብና ${balanceFormatted} ዘይተኸፍለ ዝተረፈ ሒሳብ የርኢ። ተወሳኺ ስጉምቲ ንኸይውሰድ ብቕልጡፍ ክትከፍል ንሓትት።`,
    overdueHeaders: ['ወርሒ', 'መኽፈሊ ዕለት', 'ዝተሓተተ', 'ዝተኸፍለ', 'ዝተረፈ'],
    currentBalanceLabel: 'ህሉው ዝተረፈ ሒሳብ',
    issuedBy: 'ዝለኣኾ',
  },
};

const DICTIONARIES: Record<AppLanguage, BackendDocumentDictionary> = {
  en: EN_DICT,
  am: AM_DICT,
  ti: TI_DICT,
};

export function getBackendTranslations(
  locale: AppLanguage = DEFAULT_LANGUAGE,
): BackendDocumentDictionary {
  return DICTIONARIES[locale] ?? EN_DICT;
}
