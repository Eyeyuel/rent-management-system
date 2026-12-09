import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from '@rent/shared-config';
import type { AppLanguage } from '@rent/shared-types';
import { formatFloorDisplayName } from '@rent/shared-utils';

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
  periodRangeLabel: string;
  allTimeLabel: string;
  noRecordsFilter: string;
  registeredUsersLabel: string;
  auditLogEntriesLabel: string;
  samplePdfTitle: string;
  samplePdfSubtitle: string;
  samplePdfFooter: string;
  statusMap: Record<string, string>;
  roomTypeMap: Record<string, string>;
  scopeFilters: {
    allLabel: string;
    building: string;
    floor: string;
    room: string;
    tenant: string;
    lease: string;
    utility: string;
    leaseStatus: string;
  };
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
    tin: string;
    propertyRoom: string;
    leaseRef: string;
    paymentMethod: string;
    bank: string;
    chequeNumber: string;
    referenceNumber: string;
    depositDate: string;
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
    letterTitle: string;
    paidLetterTitle: string;
    dateLabel: string;
    refLabel: string;
    toLabel: string;
    subjectLabel: string;
    subjectOpen: (roomNumber: string, periodRange: string) => string;
    subjectPaid: (roomNumber: string, periodRange: string) => string;
    salutation: (tenantName: string) => string;
    noticeBodyOpen: (params: {
      buildingName: string;
      roomNumber: string;
      periodRange: string;
      dueDate: string;
    }) => string;
    noticeBodyPaid: (params: {
      buildingName: string;
      roomNumber: string;
      periodRange: string;
    }) => string;
    detailsLead: string;
    colNo: string;
    colPaymentType: string;
    colQuantity: string;
    colSubTotal: string;
    colVat: string;
    colTotal: string;
    grossTotal: string;
    periodFromTo: (from: string, to: string) => string;
    closingNote: string;
    sincerely: string;
    managementOffice: (buildingName: string) => string;
    signatureLabel: string;
    receivedByLabel: string;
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
    totalPayable: string;
    paidToDate: string;
    outstandingBalance: string;
    paymentDetailsTitle: string;
    receiptEntryNumber: string;
    paidDate: string;
    paidClosingNote: string;
    lineTypes: Record<string, string>;
    chargeStatuses: Record<string, string>;
  };
  reports: {
    collectionTitle: (period: string) => string;
    collectionSubtitle: string;
    collectionHeaders: [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    utilityTitle: (period: string) => string;
    utilitySubtitle: string;
    utilityHeaders: [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    utilitySummaryTitle: string;
    utilitySummaryHeaders: [string, string, string, string, string, string, string];
    invoiceTaxTitle: (period: string) => string;
    invoiceTaxSubtitle: string;
    invoiceTaxHeaders: [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    overdueTitle: string;
    overdueSubtitle: (period: string) => string;
    overduePdfHeaders: [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    overdueExcelHeaders: [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    occupancyTitle: string;
    occupancySubtitle: string;
    occupancyPdfHeaders: [string, string, string, string, string, string, string, string, string];
    occupancyExcelHeaders: [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    unitPerformanceTitle: string;
    unitPerformanceHeaders: [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    statementTitle: (period: string) => string;
    statementSubtitle: string;
    statementHeaders: [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    expenseTitle: (period: string) => string;
    expenseSubtitle: string;
    expenseHeaders: [string, string, string];
    expenseLedgerTitle: string;
    expenseLedgerHeaders: [string, string, string, string, string, string, string, string];
    rosterTitle: string;
    rosterSubtitle: string;
    rosterPdfHeaders: [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    rosterExcelHeaders: [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    renewalHistoryTitle: string;
    renewalHistoryHeaders: [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    noRenewalsNote: string;
    kpis: {
      totalBilled: string;
      collected: string;
      outstanding: string;
      collectionRate: string;
      baseRent: string;
      vat: string;
      withholding: string;
      utilities: string;
      expenses: string;
      netOperating: string;
      records: string;
    };
  };
  word: {
    agreementHeading: string;
    contractTermHeader: string;
    valueHeader: string;
    leaseNumber: string;
    buildingAddress: string;
    premisesRoom: string;
    floorLabel: (floor: number, roomType: string, sizeSqm?: number | null) => string;
    taxTermsLabel: string;
    taxTermsValue: (vatEnabled: boolean, whtBps: number) => string;
    tenantName: string;
    tenantAmharicName: string;
    tenantBrandName: string;
    tenantTinNumber: string;
    tenantContactPerson: string;
    tenantPhone: string;
    idPassportRef: string;
    idOnFile: string;
    leaseTerm: string;
    leaseTermRange: (start: string, end: string) => string;
    initialMonthlyRent: string;
    monthlyRent: string;
    renewalHistoryHeading: string;
    renewalHistoryHeaders: [string, string, string, string, string];
    securityDeposit: string;
    paymentCycleLabel: string;
    paymentCycleText: (months: number) => string;
    monthlyBillingDay: string;
    billingDayText: (day: number) => string;
    utilitiesHeading: string;
    utilitiesHeaders: [string, string, string, string, string];
    noUtilitiesNote: string;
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
    overdueSummaryLabel: string;
    issuedBy: string;
  };
  managementReports: {
    summarySheetName: string;
    bankSummarySheetName: string;
    allBuildingsScope: string;
    asOfLabel: string;
    collectionWindowLabel: string;
    targetMonthLabel: string;
    daysValue: (days: number) => string;
    uncollectedTitle: string;
    uncollectedSubtitle: (asOfDate: string) => string;
    uncollectedHeaders: [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    uncollectedSummaryHeaders: [string, string, string, string, string, string, string];
    collectedTitle: string;
    collectedSubtitle: (fromDate: string, toDate: string) => string;
    collectedHeaders: [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    collectedSummaryHeaders: [string, string, string, string, string, string];
    bankSummaryTitle: string;
    bankSummaryHeaders: [string, string, string, string, string];
    expectedTitle: (month: string) => string;
    expectedSubtitle: string;
    expectedHeaders: [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    expectedSummaryHeaders: [string, string, string, string, string, string, string, string];
    kpis: {
      unpaid: string;
      underLitigation: string;
      totalArrears: string;
      overdueCases: string;
      rentCollected: string;
      guaranteeDeposit: string;
      totalCollected: string;
      paymentEntries: string;
      expectedTotal: string;
      collectedAmount: string;
      remainingBalance: string;
      collectionRate: string;
    };
    approvedBy: string;
  };
  detailedAccrual: {
    allBuildingsTitle: string;
    reportUntil: (dateText: string) => string;
    accrualGroupLabel: string;
    nextInvoicesGroupLabel: string;
    headers: [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    summaryHeaders: [string, string, string, string, string, string, string, string];
    summarySheetName: string;
    daysSuffix: (days: number) => string;
    kpis: {
      totalAccrual: string;
      nextInvoicesTotal: string;
      unearnedBilled: string;
      monthlyRentTotal: string;
      serviceChargeTotal: string;
      overdueAccounts: string;
    };
    meta: {
      building: string;
      floor: string;
      allFloors: string;
      litigation: string;
      litigationLabels: Record<'all' | 'exclude' | 'only', string>;
      minDaysOverdue: string;
      calendarMode: string;
      calendarLabels: Record<'ec' | 'gc' | 'dual', string>;
      serviceChargeInAccrual: string;
      capAtUnpaid: string;
      yes: string;
      no: string;
      formulaNote: string;
    };
  };
}

const EN_ROOM_TYPES: Record<string, string> = {
  Display: 'Display',
  Store: 'Store',
  Shop: 'Shop',
  Office: 'Office',
  'Guest House': 'Guest House',
  Cafe: 'Cafe',
  Bank: 'Bank',
  Insurance: 'Insurance',
  'Electronic Shop': 'Electronic Shop',
  'Boutique Store': 'Boutique Store',
};

const AM_ROOM_TYPES: Record<string, string> = {
  Display: 'ማሳያ (Display)',
  Store: 'መጋዘን / ስቶር',
  Shop: 'ሱቅ',
  Office: 'ቢሮ',
  'Guest House': 'የእንግዳ ማረፊያ',
  Cafe: 'ካፌ',
  Bank: 'ባንክ',
  Insurance: 'ኢንሹራንስ',
  'Electronic Shop': 'የኤሌክትሮኒክስ ሱቅ',
  'Boutique Store': 'ቡቲክ ሱቅ',
};

const TI_ROOM_TYPES: Record<string, string> = {
  Display: 'መርኣዪ (Display)',
  Store: 'መኽዚን / ስቶር',
  Shop: 'ድኳን',
  Office: 'ቤት ጽሕፈት',
  'Guest House': 'መዕረፊ ኣጋይሽ',
  Cafe: 'ካፌ',
  Bank: 'ባንኪ',
  Insurance: 'ኢንሹራንስ',
  'Electronic Shop': 'ድኳን ኤሌክትሮኒክስ',
  'Boutique Store': 'ቡቲክ ድኳን',
};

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
  periodRangeLabel: 'Reporting Period',
  allTimeLabel: 'All Time',
  noRecordsFilter: 'No records for selected filter.',
  registeredUsersLabel: 'Registered Users',
  auditLogEntriesLabel: 'Audit Log Entries',
  samplePdfTitle: 'Rent Management System — Sample Statement',
  samplePdfSubtitle: 'Offline Desktop PDF Pipeline Verification',
  samplePdfFooter: 'Printed cleanly via hidden Chromium window without navigation chrome.',
  statusMap: {
    CHARGE: 'Invoice Charge',
    PAYMENT: 'Payment',
    ADJUSTMENT: 'Adjustment',
    DEPOSIT: 'Security Deposit',
    REVERSAL: 'Reversal',
    CASH: 'Cash',
    BANK_TRANSFER: 'Bank Transfer',
    CHECK: 'Check',
    CHEQUE: 'Cheque',
    MOBILE_MONEY: 'Mobile Money',
    OTHER: 'Other',
    FIXED: 'Fixed',
    PER_SQM: 'Per m²',
    BASE_RENT: 'Base Rent',
    UTILITY: 'Utility',
    SERVICE_FEE: 'Service Fee',
    OPEN: 'Unpaid',
    PAID: 'Paid',
    VOID: 'Void',
    ACTIVE: 'Active',
    ENDED: 'Ended',
    TERMINATED: 'Terminated',
    OCCUPIED: 'Occupied',
    VACANT: 'Vacant',
    MAINTENANCE: 'Maintenance',
  },
  roomTypeMap: EN_ROOM_TYPES,
  scopeFilters: {
    allLabel: 'All',
    building: 'Building',
    floor: 'Floor',
    room: 'Room',
    tenant: 'Tenant',
    lease: 'Lease',
    utility: 'Utility / Service',
    leaseStatus: 'Lease Status',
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
    tin: 'TIN',
    propertyRoom: 'Property / Room',
    leaseRef: 'Lease Reference',
    paymentMethod: 'Payment Method',
    bank: 'Bank',
    chequeNumber: 'Cheque Number',
    referenceNumber: 'Reference / Slip #',
    depositDate: 'Date of Deposit',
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
    letterTitle: 'RENT PAYMENT NOTICE',
    paidLetterTitle: 'RENT & UTILITY STATEMENT (PAID)',
    dateLabel: 'Date',
    refLabel: 'Ref / Lease No.',
    toLabel: 'To',
    subjectLabel: 'Subject',
    subjectOpen: (roomNumber, periodRange) =>
      `Rent & Utility Payment Notice — Space ${roomNumber} (${periodRange})`,
    subjectPaid: (roomNumber, periodRange) =>
      `Paid Rent & Utility Statement — Space ${roomNumber} (${periodRange})`,
    salutation: (tenantName) => `Dear ${tenantName},`,
    noticeBodyOpen: ({ buildingName, roomNumber, periodRange, dueDate }) =>
      `This letter is to notify you that rent and associated charges are due for the space currently under your lease at ${buildingName}, Space/Room ${roomNumber}, covering ${periodRange} (due on ${dueDate}). Please arrange payment 5 to 10 days prior to the deadline, as stipulated in our lease contract.`,
    noticeBodyPaid: ({ buildingName, roomNumber, periodRange }) =>
      `This statement confirms that all rent and associated utility charges for your leased space at ${buildingName}, Space/Room ${roomNumber}, covering ${periodRange}, have been paid in full.`,
    detailsLead: 'The details are as follows:',
    colNo: 'No.',
    colPaymentType: 'Payment Type',
    colQuantity: 'Quantity / Basis',
    colSubTotal: 'Sub-Total',
    colVat: 'VAT',
    colTotal: 'Total',
    grossTotal: 'Gross Total (Incl. VAT)',
    periodFromTo: (from, to) => `from ${from} to ${to}`,
    closingNote: 'Thank you for your prompt attention and continued cooperation.',
    sincerely: 'Sincerely,',
    managementOffice: (buildingName) => `${buildingName} Property Management`,
    signatureLabel: 'Authorized Signature & Stamp',
    receivedByLabel: 'Received By (Tenant Signature & Date)',
    dueDate: 'Due Date',
    status: 'Charge Status',
    lineDescription: 'Description',
    lineCategory: 'Category',
    lineMeter: 'Calculation / Basis',
    lineAmount: 'Amount',
    baseRent: 'Base Monthly Rent',
    vatLabel: (ratePercent) => `VAT (${ratePercent}% on Base Rent)`,
    withholdingLabel: (ratePercent) => `Withholding Tax (-${ratePercent}% on Base Rent)`,
    utilitiesTotal: 'Utilities & Service Fees',
    totalPayable: 'Net Collectible Total',
    paidToDate: 'Paid to Date',
    outstandingBalance: 'Outstanding Balance',
    paymentDetailsTitle: 'Payment & Settlement Details',
    receiptEntryNumber: 'Payment / Receipt #',
    paidDate: 'Paid Date',
    paidClosingNote:
      'Thank you for your timely payment. Please retain this statement for your records.',
    lineTypes: {
      BASE_RENT: 'Base Rent',
      UTILITY: 'Utility',
      SERVICE_FEE: 'Service Fee',
    },
    chargeStatuses: {
      OPEN: 'Unpaid',
      PAID: 'Paid',
      VOID: 'Void',
    },
  },
  reports: {
    collectionTitle: (period) => `Rent Collection Summary — ${period}`,
    collectionSubtitle: 'Building-level rent, taxes, utilities, expenses & net collections',
    collectionHeaders: [
      'Code',
      'Building',
      'Rooms',
      'Base Rent',
      'VAT',
      'WHT',
      'Utilities',
      'Billed',
      'Collected',
      'Outstanding',
      'Expenses',
      'Net Operating',
      'Rate %',
    ],
    utilityTitle: (period) => `Utility & Area Billing Report — ${period}`,
    utilitySubtitle:
      'Itemized per-m² calculations, fixed fees & service charges per unit and lease',
    utilityHeaders: [
      'Period',
      'Building',
      'Floor',
      'Room',
      'Tenant',
      'Lease #',
      'Utility / Service',
      'Type',
      'Mode',
      'Area (m²)',
      'Price / m²',
      'Amount',
    ],
    utilitySummaryTitle: 'Utility Summary by Service',
    utilitySummaryHeaders: [
      'Utility / Service',
      'Category',
      'Mode',
      'Unit',
      'Entries',
      'Total Area (m²)',
      'Total Amount',
    ],
    invoiceTaxTitle: (period) => `Invoices, Taxes & Breakdown — ${period}`,
    invoiceTaxSubtitle:
      'Per-invoice base rent, VAT (15%), withholding tax, utilities & payment status',
    invoiceTaxHeaders: [
      'Period',
      'Due Date',
      'Building',
      'Floor',
      'Room',
      'Tenant',
      'Lease #',
      'Base Rent',
      'VAT',
      'WHT',
      'Utilities',
      'Net Payable',
      'Paid',
      'Outstanding',
      'Status',
    ],
    overdueTitle: 'Overdue Balances & Aging Statement',
    overdueSubtitle: (period) => `Unpaid overdue charges as of ${period}`,
    overduePdfHeaders: [
      'Lease #',
      'Building',
      'Floor',
      'Room',
      'Tenant',
      'Phone',
      'Periods',
      'Earliest Due',
      'Days',
      'Bucket',
      'Overdue',
    ],
    overdueExcelHeaders: [
      'Lease #',
      'Building',
      'Floor',
      'Room',
      'Tenant',
      'Phone',
      'Periods',
      'Earliest Due',
      'Days Overdue',
      'Aging Bucket',
      'Overdue Amount',
      'Unit Scope',
    ],
    occupancyTitle: 'Building Occupancy & Unit Performance',
    occupancySubtitle: 'Portfolio capacity, floor area (m²), rent per m² & unit-level revenue',
    occupancyPdfHeaders: [
      'Code',
      'Building',
      'Rooms',
      'Occupied',
      'Vacant',
      'Rate %',
      'Total m²',
      'Potential Rent',
      'Active Rent',
    ],
    occupancyExcelHeaders: [
      'Code',
      'Building',
      'Total Rooms',
      'Occupied',
      'Vacant',
      'Maint.',
      'Occupancy %',
      'Total m²',
      'Occupied m²',
      'Potential Rent',
      'Active Rent',
    ],
    unitPerformanceTitle: 'Room & Floor Performance',
    unitPerformanceHeaders: [
      'Code',
      'Building',
      'Floor',
      'Room',
      'Type',
      'Size (m²)',
      'Monthly Rate',
      'Rate / m²',
      'Status',
      'Active Tenant',
      'Leases',
      'Billed',
      'Utilities',
      'Collected',
      'Outstanding',
    ],
    statementTitle: (period) => `Tenant & Lease Account Statement — ${period}`,
    statementSubtitle: 'Chronological charges, payments, adjustments & running balance ledger',
    statementHeaders: [
      'Date',
      'Ref / Period',
      'Type',
      'Building',
      'Floor',
      'Room',
      'Lease #',
      'Tenant',
      'Method / Status',
      'Description',
      'Debit',
      'Credit',
      'Balance',
    ],
    expenseTitle: (period) => `Expense Statement & P&L — ${period}`,
    expenseSubtitle: 'Posted non-voided operating expenses by category and individual vouchers',
    expenseHeaders: ['Category', 'Entries', 'Total Amount'],
    expenseLedgerTitle: 'Expense Voucher Ledger',
    expenseLedgerHeaders: [
      'Expense #',
      'Date',
      'Building',
      'Category',
      'Title',
      'Vendor',
      'Receipt #',
      'Amount',
    ],
    rosterTitle: 'Tenant & Lease Roster',
    rosterSubtitle:
      'Tenant leases, initial vs current rent, renewals, unit specifications (m²) & ledger balance',
    rosterPdfHeaders: [
      'Tenant',
      'Phone',
      'Building',
      'Floor',
      'Room',
      'm²',
      'Lease #',
      'Status',
      'Renewals',
      'Initial Rent',
      'Current Rent',
      'Balance',
      'Ends',
    ],
    rosterExcelHeaders: [
      'Tenant',
      'Phone',
      'Email',
      'Building',
      'Floor',
      'Room',
      'Room Type',
      'Size (m²)',
      'Lease #',
      'Status',
      'Start Date',
      'End Date',
      'Renewals',
      'Initial Rent',
      'Current Rent',
      'VAT',
      'WHT %',
      'Utilities',
      'Total Billed',
      'Total Paid',
      'Balance',
    ],
    renewalHistoryTitle: 'Lease Renewal & Rent Adjustment History',
    renewalHistoryHeaders: [
      'Lease #',
      'Building',
      'Room',
      'Tenant',
      'Renewed On',
      'Previous End',
      'New End',
      'Previous Rent',
      'New Rent',
      'Rent Change',
      'Notes / Recorded By',
    ],
    noRenewalsNote: 'No lease renewals recorded for the selected filters.',
    kpis: {
      totalBilled: 'Total Billed',
      collected: 'Collected',
      outstanding: 'Outstanding',
      collectionRate: 'Collection Rate',
      baseRent: 'Base Rent',
      vat: 'VAT (15%)',
      withholding: 'Withholding Tax',
      utilities: 'Utilities & Fees',
      expenses: 'Expenses',
      netOperating: 'Net Operating',
      records: 'Records',
    },
  },
  word: {
    agreementHeading: 'COMMERCIAL & RESIDENTIAL RENTAL LEASE AGREEMENT',
    contractTermHeader: 'Contract Term',
    valueHeader: 'Value',
    leaseNumber: 'Lease Number',
    buildingAddress: 'Building & Address',
    premisesRoom: 'Premises / Room',
    floorLabel: (floor, roomType, sizeSqm) =>
      `${formatFloorDisplayName(floor, 'en')}, ${EN_ROOM_TYPES[roomType] ?? roomType}${sizeSqm ? `, ${sizeSqm} m²` : ''}`,
    taxTermsLabel: 'Tax & Withholding Terms',
    taxTermsValue: (vatEnabled, whtBps) =>
      `VAT: ${vatEnabled ? '15% Applicable' : 'Exempt'} | WHT: ${(whtBps / 100).toFixed(2).replace(/\.?0+$/, '')}%`,
    tenantName: 'Tenant Name',
    tenantAmharicName: 'Tenant / Organization (Amharic)',
    tenantBrandName: 'Brand / Company Name',
    tenantTinNumber: 'TIN Number',
    tenantContactPerson: 'Contact Person',
    tenantPhone: 'Tenant Phone',
    idPassportRef: 'ID / Passport Ref',
    idOnFile: 'On file',
    leaseTerm: 'Lease Term',
    leaseTermRange: (start, end) => `${start} to ${end}`,
    initialMonthlyRent: 'Initial Monthly Rent',
    monthlyRent: 'Current Monthly Rent',
    renewalHistoryHeading: 'Renewal & Rent Adjustment History',
    renewalHistoryHeaders: [
      'Renewed On',
      'Extended Term',
      'Previous Rent',
      'New Rent / Change',
      'Notes',
    ],
    securityDeposit: 'Security Deposit',
    paymentCycleLabel: 'Payment Cycle',
    paymentCycleText: (months) =>
      months <= 1 ? 'Every 1 month (Monthly)' : `Every ${months} months`,
    monthlyBillingDay: 'Monthly Billing Day',
    billingDayText: (day) => `Day ${day} of each month`,
    utilitiesHeading: 'Utilities & Service Fees Schedule',
    utilitiesHeaders: ['Utility / Service', 'Category', 'Billing Mode', 'Fixed / Rate', 'Unit'],
    noUtilitiesNote: 'No recurring utilities configured; usage fees billed as recorded.',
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
    overdueSummaryLabel: 'TOTAL LEDGER SUMMARY',
    issuedBy: 'Issued By',
  },
  managementReports: {
    summarySheetName: 'Summary',
    bankSummarySheetName: 'Bank Deposit Summary',
    allBuildingsScope: 'All Buildings',
    asOfLabel: 'As Of',
    collectionWindowLabel: 'Collection Period',
    targetMonthLabel: 'Target Month',
    daysValue: (days) => `${days} days`,
    uncollectedTitle: 'Uncollected / Accrual Arrears Report',
    uncollectedSubtitle: (asOfDate) =>
      `Accrual report as of ${asOfDate} — normal unpaid arrears vs. accounts under litigation`,
    uncollectedHeaders: [
      'No.',
      'Tenant',
      'Room No.',
      'Area (m²)',
      'Unit Price/m² (Incl. VAT)',
      'Months',
      'Monthly Rent (Excl. VAT)',
      'Monthly Rent (Incl. VAT)',
      'Overdue',
      'Unpaid',
      'Under Litigation',
      'Total',
    ],
    uncollectedSummaryHeaders: [
      'Code',
      'Building',
      'Overdue Tenants',
      'Litigation Cases',
      'Unpaid',
      'Under Litigation',
      'Total Arrears',
    ],
    collectedTitle: 'Rent Collected & Guarantee Report',
    collectedSubtitle: (fromDate, toDate) =>
      `Collected rent and security deposits from ${fromDate} to ${toDate} by bank`,
    collectedHeaders: [
      'No.',
      'Tenant',
      'Room No.',
      'Lease #',
      'Rent Collected',
      'Guarantee / Deposit',
      'Total',
      'Payment Date',
      'Deposited Bank',
      'Reference #',
    ],
    collectedSummaryHeaders: [
      'Code',
      'Building',
      'Entries',
      'Rent Collected',
      'Guarantee / Deposit',
      'Total Collected',
    ],
    bankSummaryTitle: 'Deposited Bank Summary',
    bankSummaryHeaders: [
      'Deposited Bank / Method',
      'Entries',
      'Rent Collected',
      'Guarantee / Deposit',
      'Total Collected',
    ],
    expectedTitle: (month) => `Expected vs. Collected Report — ${month}`,
    expectedSubtitle: 'Monthly expected receivables, collected receipts, and remaining balance',
    expectedHeaders: [
      'No.',
      'Tenant',
      'Room No.',
      'Area (m²)',
      'Contract Period',
      'Last Payment Duration',
      'Months',
      'Monthly Rent (Excl. VAT)',
      'Expected Total',
      'Collected',
      'Remaining Uncollected',
      'Reference #',
    ],
    expectedSummaryHeaders: [
      'Code',
      'Building',
      'Scheduled Tenants',
      'Collected Count',
      'Expected Total',
      'Collected',
      'Remaining Uncollected',
      'Collection Rate %',
    ],
    kpis: {
      unpaid: 'Unpaid Arrears',
      underLitigation: 'Under Litigation',
      totalArrears: 'Total Uncollected',
      overdueCases: 'Overdue Tenants',
      rentCollected: 'Rent Collected',
      guaranteeDeposit: 'Guarantee / Deposit',
      totalCollected: 'Total Collected',
      paymentEntries: 'Payment Entries',
      expectedTotal: 'Expected Collection',
      collectedAmount: 'Collected Amount',
      remainingBalance: 'Remaining Uncollected',
      collectionRate: 'Collection Rate',
    },
    approvedBy: 'Approved By',
  },
  detailedAccrual: {
    allBuildingsTitle: 'All Buildings — Detailed Accrual Statement',
    reportUntil: (dateText) => `Accrual Report Until ${dateText}`,
    accrualGroupLabel: 'Accrued Arrears Breakdown (30-Day Basis)',
    nextInvoicesGroupLabel: 'Unpaid Billed Invoices',
    headers: [
      'No.',
      'Tenant',
      'Room No',
      'SQ.M Price',
      'Area',
      'Price/Month',
      'Service Charge',
      'Contract Period',
      'Overdue by',
      'Accrual',
      'Months',
      'Payment Duration',
      'Total Price',
    ],
    summaryHeaders: [
      'Code',
      'Building',
      'Accounts',
      'Area (m²)',
      'Price/Month',
      'Service Charge',
      'Accrual',
      'Total Price',
    ],
    summarySheetName: 'Summary',
    daysSuffix: (days) => `${days} days`,
    kpis: {
      totalAccrual: 'Total Accrued',
      nextInvoicesTotal: 'Unpaid Billed Total',
      unearnedBilled: 'Unearned Billed',
      monthlyRentTotal: 'Monthly Rent Total',
      serviceChargeTotal: 'Monthly Service Charge',
      overdueAccounts: 'Overdue Accounts',
    },
    meta: {
      building: 'Building',
      floor: 'Floor',
      allFloors: 'All Floors',
      litigation: 'Litigation Filter',
      litigationLabels: {
        all: 'All Accounts',
        exclude: 'Exclude Litigation',
        only: 'Litigation Only',
      },
      minDaysOverdue: 'Min Overdue Days',
      calendarMode: 'Calendar',
      calendarLabels: {
        ec: 'Ethiopian (E.C.)',
        gc: 'Gregorian (G.C.)',
        dual: 'Dual (E.C. / G.C.)',
      },
      serviceChargeInAccrual: 'Service Charge in Accrual',
      capAtUnpaid: 'Capped at Unpaid Balance',
      yes: 'Included',
      no: 'Excluded',
      formulaNote: 'Daily accrual computed on a 30-day commercial month basis',
    },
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
  periodRangeLabel: 'የሪፖርት ጊዜ',
  allTimeLabel: 'ሁሉም ጊዜ',
  noRecordsFilter: 'ለተመረጠው ማጣሪያ ምንም መዝገብ የለም።',
  registeredUsersLabel: 'የተመዘገቡ ተጠቃሚዎች',
  auditLogEntriesLabel: 'የኦዲት መዝገቦች',
  samplePdfTitle: 'የኪራይ አስተዳደር ስርዓት — ናሙና መግለጫ',
  samplePdfSubtitle: 'ከመስመር ውጭ ዴስክቶፕ PDF ህትመት ማረጋገጫ',
  samplePdfFooter: 'ያለ ዳሰሳ አሞሌ በድብቅ የChromium መስኮት በንጽህና የታተመ።',
  statusMap: {
    CHARGE: 'የክፍያ ደረሰኝ',
    PAYMENT: 'ክፍያ',
    ADJUSTMENT: 'ማስተካከያ',
    DEPOSIT: 'ተቀማጭ ዋስትና',
    REVERSAL: 'ተመላሽ',
    CASH: 'በጥሬ ገንዘብ',
    BANK_TRANSFER: 'የባንክ ዝውውር',
    CHECK: 'ቼክ',
    CHEQUE: 'ቼክ',
    MOBILE_MONEY: 'ሞባይል ገንዘብ',
    OTHER: 'ሌላ',
    FIXED: 'ቋሚ',
    PER_SQM: 'በካሬ ሜትር',
    BASE_RENT: 'መሰረታዊ ኪራይ',
    UTILITY: 'መገልገያ',
    SERVICE_FEE: 'የአገልግሎት ክፍያ',
    OPEN: 'ያልተከፈለ',
    PAID: 'ተከፍሏል',
    VOID: 'የተሰረዘ',
    ACTIVE: 'ንቁ',
    ENDED: 'የተጠናቀቀ',
    TERMINATED: 'የተቋረጠ',
    OCCUPIED: 'የተያዘ',
    VACANT: 'ክፍት',
    MAINTENANCE: 'በጥገና ላይ',
  },
  roomTypeMap: AM_ROOM_TYPES,
  scopeFilters: {
    allLabel: 'ሁሉም',
    building: 'ህንጻ',
    floor: 'ወለል',
    room: 'ክፍል',
    tenant: 'ተከራይ',
    lease: 'ውል',
    utility: 'መገልገያ / አገልግሎት',
    leaseStatus: 'የውል ሁኔታ',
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
    tin: 'የግብር ከፋይ መለያ (TIN)',
    propertyRoom: 'ንብረት / ክፍል',
    leaseRef: 'የውል ማጣቀሻ',
    paymentMethod: 'የክፍያ ዘዴ',
    bank: 'ባንክ',
    chequeNumber: 'የቼክ ቁጥር',
    referenceNumber: 'ማጣቀሻ / ደረሰኝ ቁጥር',
    depositDate: 'የተቀመጠበት ቀን',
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
    letterTitle: 'የኪራይ ክፍያ ማሳሰቢያ',
    paidLetterTitle: 'የኪራይ እና አገልግሎት ክፍያ መግለጫ (ተከፍሏል)',
    dateLabel: 'ቀን',
    refLabel: 'ማጣቀሻ / የውል ቁጥር',
    toLabel: 'ለ',
    subjectLabel: 'ጉዳዩ',
    subjectOpen: (roomNumber, periodRange) =>
      `የኪራይ እና የአገልግሎት ክፍያ ማሳሰቢያ — ክፍል ${roomNumber} (${periodRange})`,
    subjectPaid: (roomNumber, periodRange) =>
      `የተከፈለ ኪራይ እና አገልግሎት መግለጫ — ክፍል ${roomNumber} (${periodRange})`,
    salutation: (tenantName) => `ውድ ${tenantName}፣`,
    noticeBodyOpen: ({ buildingName, roomNumber, periodRange, dueDate }) =>
      `ይህ ደብዳቤ በ${buildingName} ክፍል ${roomNumber} በውልዎ ስር ላለው ቦታ (${periodRange}) የኪራይ እና ተያያዥ አገልግሎቶች ክፍያ መድረሱን ለማሳወቅ የተጻፈ ነው። በኪራይ ውላችን መሠረት ክፍያውን ከመክፈያ ቀኑ (${dueDate}) ከ5 እስከ 10 ቀናት አስቀድመው እንዲፈጽሙ በትህትና እናሳስባለን።`,
    noticeBodyPaid: ({ buildingName, roomNumber, periodRange }) =>
      `በ${buildingName} ክፍል ${roomNumber} (${periodRange}) የነበረው የኪራይ እና የአገልግሎት ክፍያ ሙሉ በሙሉ መከፈሉን በዚህ መግለጫ እናረጋግጣለን።`,
    detailsLead: 'ዝርዝሩ እንደሚከተለው ነው፡',
    colNo: 'ተ.ቁ',
    colPaymentType: 'የክፍያ አይነት',
    colQuantity: 'ብዛት / መሠረት',
    colSubTotal: 'ንዑስ ድምር',
    colVat: 'ተ.እ.ታ',
    colTotal: 'ጠቅላላ',
    grossTotal: 'ጠቅላላ ድምር (ተ.እ.ታ ጨምሮ)',
    periodFromTo: (from, to) => `ከ${from} እስከ ${to}`,
    closingNote: 'ለፈጣን ትብብርዎ እና መልካም አጋርነትዎ እናመሰግናለን።',
    sincerely: 'ከሰላምታ ጋር፣',
    managementOffice: (buildingName) => `የ${buildingName} ንብረት አስተዳደር`,
    signatureLabel: 'የተፈቀደ ፊርማ እና ማህተም',
    receivedByLabel: 'የተቀባይ (የተከራይ) ፊርማ እና ቀን',
    dueDate: 'የመክፈያ ቀን',
    status: 'የክፍያ ሁኔታ',
    lineDescription: 'መግለጫ',
    lineCategory: 'ምድብ',
    lineMeter: 'ስሌት / መሰረት',
    lineAmount: 'መጠን',
    baseRent: 'መሰረታዊ ወርሃዊ ኪራይ',
    vatLabel: (ratePercent) => `ተ.እ.ታ (${ratePercent}% በመሰረታዊ ኪራይ ላይ)`,
    withholdingLabel: (ratePercent) => `የተቀነሰ ግብር (-${ratePercent}% በመሰረታዊ ኪራይ ላይ)`,
    utilitiesTotal: 'ውሃ፣ መብራት እና አገልግሎቶች',
    totalPayable: 'ጠቅላላ የሚከፈል መጠን',
    paidToDate: 'እስካሁን የተከፈለ',
    outstandingBalance: 'ቀሪ ሂሳብ',
    paymentDetailsTitle: 'የክፍያ እና ማጠናቀቂያ ዝርዝሮች',
    receiptEntryNumber: 'የክፍያ / ደረሰኝ ቁ.',
    paidDate: 'የተከፈለበት ቀን',
    paidClosingNote: 'ስለ ወቅታዊ ክፍያዎ እናመሰግናለን። እባክዎ ይህን መግለጫ ለመዝገብዎ ያስቀምጡ።',
    lineTypes: {
      BASE_RENT: 'መሰረታዊ ኪራይ',
      UTILITY: 'መገልገያ',
      SERVICE_FEE: 'የአገልግሎት ክፍያ',
    },
    chargeStatuses: {
      OPEN: 'ያልተከፈለ',
      PAID: 'ተከፍሏል',
      VOID: 'የተሰረዘ',
    },
  },
  reports: {
    collectionTitle: (period) => `የኪራይ አሰባሰብ ማጠቃለያ — ${period}`,
    collectionSubtitle: 'በህንጻ ደረጃ ኪራይ፣ ግብር፣ መገልገያዎች፣ ወጪዎች እና የተጣራ አሰባሰብ',
    collectionHeaders: [
      'ኮድ',
      'ህንጻ',
      'ክፍሎች',
      'መሰረታዊ ኪራይ',
      'ተ.እ.ታ',
      'ዊዝሆልዲንግ',
      'መገልገያዎች',
      'የተጠየቀ',
      'የተሰበሰበ',
      'ያልተከፈለ',
      'ወጪዎች',
      'የተጣራ ገቢ',
      'መጠን %',
    ],
    utilityTitle: (period) => `የመገልገያ እና የስፋት (m²) ክፍያ ሪፖርት — ${period}`,
    utilitySubtitle: 'በክፍል ስፋት (m²) የተሰሉ ክፍያዎች፣ ቋሚ ክፍያዎች እና የአገልግሎት ክፍያዎች በክፍል እና በውል',
    utilityHeaders: [
      'ወር',
      'ህንጻ',
      'ወለል',
      'ክፍል',
      'ተከራይ',
      'የውል ቁ.',
      'መገልገያ / አገልግሎት',
      'አይነት',
      'ስሌት',
      'ስፋት (m²)',
      'ዋጋ / m²',
      'መጠን',
    ],
    utilitySummaryTitle: 'የመገልገያ ማጠቃለያ በአገልግሎት አይነት',
    utilitySummaryHeaders: [
      'መገልገያ / አገልግሎት',
      'ምድብ',
      'ስሌት',
      'መለኪያ',
      'መዝገቦች',
      'ጠቅላላ ስፋት (m²)',
      'ጠቅላላ መጠን',
    ],
    invoiceTaxTitle: (period) => `የደረሰኝ፣ የግብር እና የክፍያ ዝርዝር — ${period}`,
    invoiceTaxSubtitle: 'በየደረሰኙ መሰረታዊ ኪራይ፣ ተ.እ.ታ (15%)፣ ዊዝሆልዲንግ ግብር፣ መገልገያ እና ሁኔታ',
    invoiceTaxHeaders: [
      'ወር',
      'መክፈያ ቀን',
      'ህንጻ',
      'ወለል',
      'ክፍል',
      'ተከራይ',
      'የውል ቁ.',
      'መሰረታዊ ኪራይ',
      'ተ.እ.ታ',
      'ዊዝሆልዲንግ',
      'መገልገያ',
      'የሚከፈል ድምር',
      'የተከፈለ',
      'ቀሪ',
      'ሁኔታ',
    ],
    overdueTitle: 'ያለፈባቸው ቀሪ ሂሳቦች እና የዕድሜ መግለጫ',
    overdueSubtitle: (period) => `እስከ ${period} ድረስ ያልተከፈሉ ክፍያዎች`,
    overduePdfHeaders: [
      'የውል ቁ.',
      'ህንጻ',
      'ወለል',
      'ክፍል',
      'ተከራይ',
      'ስልክ',
      'ወራት',
      'መክፈያ ቀን',
      'ቀናት',
      'ምድብ',
      'ያለፈበት',
    ],
    overdueExcelHeaders: [
      'የውል ቁ.',
      'ህንጻ',
      'ወለል',
      'ክፍል',
      'ተከራይ',
      'ስልክ',
      'ወራት',
      'የመጀመሪያ መክፈያ ቀን',
      'ያለፉ ቀናት',
      'የዕድሜ ምድብ',
      'ያለፈበት መጠን',
      'ክፍል',
    ],
    occupancyTitle: 'የህንጻ መያዝ እና የክፍሎች አፈጻጸም',
    occupancySubtitle: 'የክፍሎች አቅም፣ ስፋት (m²)፣ የአንድ m² ዋጋ እና በክፍል የተሰበሰበ ገቢ',
    occupancyPdfHeaders: [
      'ኮድ',
      'ህንጻ',
      'ክፍሎች',
      'የተያዙ',
      'ክፍት',
      'መጠን %',
      'ጠቅላላ m²',
      'ሊገኝ የሚችል ኪራይ',
      'ንቁ ኪራይ',
    ],
    occupancyExcelHeaders: [
      'ኮድ',
      'ህንጻ',
      'ጠቅላላ',
      'የተያዙ',
      'ክፍት',
      'ጥገና',
      'የመያዝ %',
      'ጠቅላላ m²',
      'የተያዘ m²',
      'ሊገኝ የሚችል ኪራይ',
      'ንቁ ኪራይ',
    ],
    unitPerformanceTitle: 'የክፍል እና የወለል አፈጻጸም',
    unitPerformanceHeaders: [
      'ኮድ',
      'ህንጻ',
      'ወለል',
      'ክፍል',
      'አይነት',
      'ስፋት (m²)',
      'ወርሃዊ ዋጋ',
      'ዋጋ / m²',
      'ሁኔታ',
      'ንቁ ተከራይ',
      'ውሎች',
      'የተጠየቀ',
      'መገልገያ',
      'የተሰበሰበ',
      'ቀሪ',
    ],
    statementTitle: (period) => `የተከራይ እና የውል ሂሳብ መግለጫ — ${period}`,
    statementSubtitle: 'በቅደም ተከተል የተመዘገቡ ደረሰኞች፣ ክፍያዎች፣ ማስተካከያዎች እና ቀሪ ሂሳብ',
    statementHeaders: [
      'ቀን',
      'ማጣቀሻ / ወር',
      'አይነት',
      'ህንጻ',
      'ወለል',
      'ክፍል',
      'የውል ቁ.',
      'ተከራይ',
      'ዘዴ / ሁኔታ',
      'መግለጫ',
      'ዴቢት',
      'ክሬዲት',
      'ቀሪ ሂሳብ',
    ],
    expenseTitle: (period) => `የወጪ መግለጫ እና ትርፍ/ኪሳራ — ${period}`,
    expenseSubtitle: 'ያልተሰረዙ የተመዘገቡ የስራ ወጪዎች በምድብ እና በደረሰኝ',
    expenseHeaders: ['ምድብ', 'መዝገቦች', 'ጠቅላላ መጠን'],
    expenseLedgerTitle: 'የወጪ መዝገብ ዝርዝር',
    expenseLedgerHeaders: ['የወጪ ቁ.', 'ቀን', 'ህንጻ', 'ምድብ', 'ርዕስ', 'አቅራቢ', 'ደረሰኝ ቁ.', 'መጠን'],
    rosterTitle: 'የተከራዮች እና የውሎች ዝርዝር',
    rosterSubtitle: 'ውሎች፣ የመነሻ እና የአሁን ኪራይ፣ እድሳቶች፣ የክፍል መለኪያ (m²) እና የሌጀር ቀሪ ሂሳብ',
    rosterPdfHeaders: [
      'ተከራይ',
      'ስልክ',
      'ህንጻ',
      'ወለል',
      'ክፍል',
      'm²',
      'የውል ቁ.',
      'ሁኔታ',
      'እድሳቶች',
      'መነሻ ኪራይ',
      'አሁን ኪራይ',
      'ቀሪ ሂሳብ',
      'ያበቃል',
    ],
    rosterExcelHeaders: [
      'ተከራይ',
      'ስልክ',
      'ኢሜይል',
      'ህንጻ',
      'ወለል',
      'ክፍል',
      'አይነት',
      'ስፋት (m²)',
      'የውል ቁ.',
      'ሁኔታ',
      'መጀመሪያ ቀን',
      'መጨረሻ ቀን',
      'እድሳቶች',
      'መነሻ ኪራይ',
      'አሁን ኪራይ',
      'ተ.እ.ታ',
      'ዊዝሆልዲንግ %',
      'መገልገያዎች',
      'ጠቅላላ የተጠየቀ',
      'የተከፈለ',
      'ቀሪ ሂሳብ',
    ],
    renewalHistoryTitle: 'የውል እድሳት እና የኪራይ ለውጥ ታሪክ',
    renewalHistoryHeaders: [
      'የውል ቁ.',
      'ህንጻ',
      'ክፍል',
      'ተከራይ',
      'የታደሰበት ቀን',
      'ቀዳሚ መጨረሻ',
      'አዲስ መጨረሻ',
      'ቀዳሚ ኪራይ',
      'አዲስ ኪራይ',
      'የኪራይ ልዩነት',
      'ማስታወሻ / ያጸደቀው',
    ],
    noRenewalsNote: 'ለተመረጡት ማጣሪያዎች የተመዘገበ የውል እድሳት የለም።',
    kpis: {
      totalBilled: 'ጠቅላላ የተጠየቀ',
      collected: 'የተሰበሰበ',
      outstanding: 'ቀሪ ሂሳብ',
      collectionRate: 'የአሰባሰብ ምጣኔ',
      baseRent: 'መሰረታዊ ኪራይ',
      vat: 'ተ.እ.ታ (15%)',
      withholding: 'ዊዝሆልዲንግ ግብር',
      utilities: 'መገልገያዎች',
      expenses: 'ወጪዎች',
      netOperating: 'የተጣራ ትርፍ',
      records: 'መዝገቦች',
    },
  },
  word: {
    agreementHeading: 'የንግድ እና የመኖሪያ ቤት የኪራይ ውል ስምምነት',
    contractTermHeader: 'የውል መረጃ',
    valueHeader: 'ዝርዝር',
    leaseNumber: 'የውል ቁጥር',
    buildingAddress: 'ህንጻ እና አድራሻ',
    premisesRoom: 'ንብረት / ክፍል',
    floorLabel: (floor, roomType, sizeSqm) =>
      `${formatFloorDisplayName(floor, 'am')}፣ ${AM_ROOM_TYPES[roomType] ?? roomType}${sizeSqm ? `፣ ${sizeSqm} m²` : ''}`,
    taxTermsLabel: 'የግብር እና የተቀናሽ ግብር ውል',
    taxTermsValue: (vatEnabled, whtBps) =>
      `ተ.እ.ታ: ${vatEnabled ? '15% ይታሰባል' : 'ነጻ'} | ዊዝሆልዲንግ: ${(whtBps / 100).toFixed(2).replace(/\.?0+$/, '')}%`,
    tenantName: 'የተከራይ ስም',
    tenantAmharicName: 'የተከራይ / የድርጅት ስም (አማርኛ)',
    tenantBrandName: 'የንግድ ስም / ድርጅት',
    tenantTinNumber: 'የግብር ከፋይ መለያ (TIN)',
    tenantContactPerson: 'ተጠሪ ሰው',
    tenantPhone: 'የተከራይ ስልክ',
    idPassportRef: 'መታወቂያ / ፓስፖርት',
    idOnFile: 'በመዝገብ ላይ አለ',
    leaseTerm: 'የውል ጊዜ',
    leaseTermRange: (start, end) => `ከ${start} እስከ ${end}`,
    initialMonthlyRent: 'የመነሻ ወርሃዊ ኪራይ',
    monthlyRent: 'የአሁን ወርሃዊ ኪራይ',
    renewalHistoryHeading: 'የውል እድሳት እና የኪራይ ማሻሻያ ታሪክ',
    renewalHistoryHeaders: ['የታደሰበት ቀን', 'የተራዘመ ጊዜ', 'ቀዳሚ ኪራይ', 'አዲስ ኪራይ / ለውጥ', 'ማስታወሻ'],
    securityDeposit: 'ተቀማጭ ዋስትና',
    paymentCycleLabel: 'የክፍያ ዑደት',
    paymentCycleText: (months) => (months <= 1 ? 'በየወሩ (1 ወር)' : `በየ${months} ወራት`),
    monthlyBillingDay: 'ወርሃዊ የክፍያ ቀን',
    billingDayText: (day) => `በየወሩ ቀን ${day}`,
    utilitiesHeading: 'የመገልገያ እና የአገልግሎት ክፍያ ሰንጠረዥ',
    utilitiesHeaders: ['መገልገያ / አገልግሎት', 'ምድብ', 'የስሌት ዘዴ', 'ቋሚ / ተመን', 'መለኪያ'],
    noUtilitiesNote: 'ተደጋጋሚ መገልገያ አልተዋቀረም፤ የአጠቃቀም ክፍያ እንደተመዘገበ ይከፈላል።',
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
    overdueSummaryLabel: 'ጠቅላላ የሌጀር ማጠቃለያ',
    issuedBy: 'የላከው',
  },
  managementReports: {
    summarySheetName: 'ማጠቃለያ',
    bankSummarySheetName: 'የባንክ ተቀማጭ ማጠቃለያ',
    allBuildingsScope: 'ሁሉም ህንጻዎች',
    asOfLabel: 'እስከ ቀን',
    collectionWindowLabel: 'የአሰባሰብ ጊዜ',
    targetMonthLabel: 'የዒላማ ወር',
    daysValue: (days) => `${days} ቀን`,
    uncollectedTitle: 'ያልተሰበሰበ / የዘገየ ኪራይ ሪፖርት',
    uncollectedSubtitle: (asOfDate) => `እስከ ${asOfDate} ያለ ሪፖርት — መደበኛ ያልተከፈለ እና በክስ/ህግ ሂደት ያሉ`,
    uncollectedHeaders: [
      'ተ.ቁ',
      'ተከራይ',
      'ክፍል',
      'ስፋት (m²)',
      'ዋጋ/m² (ከተ.እ.ታ)',
      'ወራት',
      'ወርሃዊ ኪራይ (ከተ.እ.ታ በፊት)',
      'ወርሃዊ ኪራይ (ከተ.እ.ታ ጋር)',
      'የዘገየበት ጊዜ',
      'ያልተከፈለ',
      'በህግ ክስ ያለ',
      'ጠቅላላ',
    ],
    uncollectedSummaryHeaders: [
      'ኮድ',
      'ህንጻ',
      'የዘገዩ ተከራዮች',
      'በክስ ያሉ',
      'ያልተከፈለ',
      'በህግ ክስ ያለ',
      'ጠቅላላ ቀሪ',
    ],
    collectedTitle: 'የተሰበሰበ ኪራይ እና ዋስትና ሪፖርት',
    collectedSubtitle: (fromDate, toDate) =>
      `ከ${fromDate} እስከ ${toDate} የተሰበሰበ ኪራይ እና ተቀማጭ ዋስትና በባንክ`,
    collectedHeaders: [
      'ተ.ቁ',
      'ተከራይ',
      'ክፍል',
      'ውል #',
      'የተሰበሰበ ኪራይ',
      'ዋስትና / ተቀማጭ',
      'ጠቅላላ',
      'የክፍያ ቀን',
      'የተቀመጠበት ባንክ',
      'ማጣቀሻ #',
    ],
    collectedSummaryHeaders: ['ኮድ', 'ህንጻ', 'ክፍያዎች', 'የተሰበሰበ ኪራይ', 'ዋስትና / ተቀማጭ', 'ጠቅላላ የተሰበሰበ'],
    bankSummaryTitle: 'የባንክ ተቀማጭ ማጠቃለያ',
    bankSummaryHeaders: ['ባንክ / የክፍያ ዘዴ', 'መዝገቦች', 'የተሰበሰበ ኪራይ', 'ዋስትና / ተቀማጭ', 'ጠቅላላ የተሰበሰበ'],
    expectedTitle: (month) => `የሚጠበቅ እና የተሰበሰበ ሪፖርት — ${month}`,
    expectedSubtitle: 'የወሩ የሚጠበቅ ገቢ፣ የተሰበሰበ ክፍያ እና ቀሪ ያልተሰበሰበ ሂሳብ',
    expectedHeaders: [
      'ተ.ቁ',
      'ተከራይ',
      'ክፍል',
      'ስፋት (m²)',
      'የውል ጊዜ',
      'የመጨረሻ ክፍያ ጊዜ',
      'ወራት',
      'ወርሃዊ ኪራይ (ከተ.እ.ታ በፊት)',
      'ጠቅላላ የሚጠበቅ',
      'የተሰበሰበ',
      'ቀሪ ያልተሰበሰበ',
      'ማጣቀሻ #',
    ],
    expectedSummaryHeaders: [
      'ኮድ',
      'ህንጻ',
      'የታቀዱ ተከራዮች',
      'የተሰበሰበ ብዛት',
      'ጠቅላላ የሚጠበቅ',
      'የተሰበሰበ',
      'ቀሪ ያልተሰበሰበ',
      'የአሰባሰብ %',
    ],
    kpis: {
      unpaid: 'መደበኛ ያልተከፈለ',
      underLitigation: 'በህግ ክስ ያለ',
      totalArrears: 'ጠቅላላ ያልተሰበሰበ',
      overdueCases: 'የዘገዩ ተከራዮች',
      rentCollected: 'የተሰበሰበ ኪራይ',
      guaranteeDeposit: 'ዋስትና / ተቀማጭ',
      totalCollected: 'ጠቅላላ የተሰበሰበ',
      paymentEntries: 'የክፍያ መዝገቦች',
      expectedTotal: 'የሚጠበቅ ጠቅላላ',
      collectedAmount: 'የተሰበሰበ',
      remainingBalance: 'ቀሪ ያልተሰበሰበ',
      collectionRate: 'የአሰባሰብ መጠን',
    },
    approvedBy: 'ያጸደቀው',
  },
  detailedAccrual: {
    allBuildingsTitle: 'ሁሉም ህንጻዎች — ዝርዝር የዕለት ክምችት (Accrual) ሪፖርት',
    reportUntil: (dateText) => `እስከ ${dateText} ድረስ የተሰላ የኪራይ ክምችት ሪፖርት`,
    accrualGroupLabel: 'የዕለት ክምችት ዝርዝር (በ30 ቀን ወር ስሌት)',
    nextInvoicesGroupLabel: 'ያልተከፈሉ ደረሰኞች (Unpaid Billed)',
    headers: [
      'ተ.ቁ',
      'ተከራይ',
      'ክፍል',
      'ዋጋ/m²',
      'ስፋት (m²)',
      'ወርሃዊ ዋጋ',
      'የአገልግሎት ክፍያ',
      'የውል ጊዜ',
      'የዘገየበት',
      'ክምችት (Accrual)',
      'ወራት',
      'የክፍያ ጊዜ',
      'ጠቅላላ ዋጋ',
    ],
    summaryHeaders: ['ኮድ', 'ህንጻ', 'ብዛት', 'ስፋት (m²)', 'ወርሃዊ ዋጋ', 'አገልግሎት', 'ክምችት', 'ጠቅላላ ዋጋ'],
    summarySheetName: 'ማጠቃለያ',
    daysSuffix: (days) => `${days} ቀን`,
    kpis: {
      totalAccrual: 'ጠቅላላ ክምችት',
      nextInvoicesTotal: 'ጠቅላላ ያልተከፈሉ ደረሰኞች',
      unearnedBilled: 'ያልተከማቸ የደረሰኝ ቀሪ',
      monthlyRentTotal: 'ወርሃዊ ኪራይ ድምር',
      serviceChargeTotal: 'ወርሃዊ የአገልግሎት ክፍያ',
      overdueAccounts: 'የዘገዩ ውሎች',
    },
    meta: {
      building: 'ህንጻ',
      floor: 'ወለል',
      allFloors: 'ሁሉም ወለሎች',
      litigation: 'የክስ ማጣሪያ',
      litigationLabels: {
        all: 'ሁሉም',
        exclude: 'ክስ ያልተመሰረተባቸው',
        only: 'በህግ ክስ ያሉ ብቻ',
      },
      minDaysOverdue: 'ዝቅተኛ የዘገዩ ቀናት',
      calendarMode: 'የቀን አቆጣጠር',
      calendarLabels: {
        ec: 'ኢትዮጵያዊ (ዓ.ም)',
        gc: 'ግሪጎሪያን (G.C.)',
        dual: 'ሁለቱም (ዓ.ም / G.C.)',
      },
      serviceChargeInAccrual: 'አገልግሎት በክምችት ስሌት',
      capAtUnpaid: 'በቀሪ ዕዳ የተገደበ',
      yes: 'ይካተታል',
      no: 'አይካተትም',
      formulaNote: 'የዕለት ክምችት በ30 ቀን የንግድ ወር መሰረት ይሰላል',
    },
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
  periodRangeLabel: 'ግዜ ጸብጻብ',
  allTimeLabel: 'ኩሉ ግዜ',
  noRecordsFilter: 'ንዝተመርጸ መጻረዪ ዝተረኽበ መዝገብ የለን።',
  registeredUsersLabel: 'ዝተመዝገቡ ተጠቀምቲ',
  auditLogEntriesLabel: 'መዝገባት ኦዲት',
  samplePdfTitle: 'ስርዓት ምምሕዳር ክራይ — ናሙና መግለጺ',
  samplePdfSubtitle: 'ካብ መስመር ወጻኢ ዴስክቶፕ PDF ሕትመት ምርግጋጽ',
  samplePdfFooter: 'ብዘይ መምረጺ መስኮት ብጽሩይ ብChromium ዝተሓተመ።',
  statusMap: {
    CHARGE: 'ደረሰኝ ክፍሊት',
    PAYMENT: 'ክፍሊት',
    ADJUSTMENT: 'ምስትኽኻል',
    DEPOSIT: 'መትሓዚ ዋሕስ',
    REVERSAL: 'ምምላስ',
    CASH: 'ብጥረ ገንዘብ',
    BANK_TRANSFER: 'ብባንክ ምስግጋር',
    CHECK: 'ቸክ',
    CHEQUE: 'ቸክ',
    MOBILE_MONEY: 'ሞባይል ገንዘብ',
    OTHER: 'ካልእ',
    FIXED: 'ቀዋሚ',
    PER_SQM: 'ብካሬ ሜትር',
    BASE_RENT: 'መሰረታዊ ክራይ',
    UTILITY: 'መገልገሊ',
    SERVICE_FEE: 'ክፍሊት ኣገልግሎት',
    OPEN: 'ዘይተኸፈለ',
    PAID: 'ተኸፊሉ',
    VOID: 'ዝተሰረዘ',
    ACTIVE: 'ንጡፍ',
    ENDED: 'ዝተዛዘመ',
    TERMINATED: 'ዝተቋረጸ',
    OCCUPIED: 'ዝተታሕዘ',
    VACANT: 'ክፍቲ',
    MAINTENANCE: 'ኣብ ጽገና',
  },
  roomTypeMap: TI_ROOM_TYPES,
  scopeFilters: {
    allLabel: 'ኩሉ',
    building: 'ህንጻ',
    floor: 'ደርቢ',
    room: 'ክፍሊ',
    tenant: 'ተኻራዪ',
    lease: 'ውዕል',
    utility: 'መገልገሊ / ኣገልግሎት',
    leaseStatus: 'ኩነታት ውዕል',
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
    tin: 'መለለዪ ግብሪ (TIN)',
    propertyRoom: 'ንብረት / ክፍሊ',
    leaseRef: 'መወከሲ ውዕል',
    paymentMethod: 'ኣገባብ ክፍሊት',
    bank: 'ባንኪ',
    chequeNumber: 'ቁጽሪ ቼክ',
    referenceNumber: 'መወከሲ / ቁጽሪ ደረሰኝ',
    depositDate: 'ዕለት ኣታዊ',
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
    letterTitle: 'መዘኻኸሪ ክፍሊት ክራይ',
    paidLetterTitle: 'መግለጺ ክፍሊት ክራይን ኣገልግሎትን (ተኸፊሉ)',
    dateLabel: 'ዕለት',
    refLabel: 'መወከሲ / ቁጽሪ ውዕል',
    toLabel: 'ን',
    subjectLabel: 'ጉዳዩ',
    subjectOpen: (roomNumber, periodRange) =>
      `መዘኻኸሪ ክፍሊት ክራይን ኣገልግሎትን — ክፍሊ ${roomNumber} (${periodRange})`,
    subjectPaid: (roomNumber, periodRange) =>
      `ዝተኸፈለ መግለጺ ክራይን ኣገልግሎትን — ክፍሊ ${roomNumber} (${periodRange})`,
    salutation: (tenantName) => `ዝኸበርኩም ${tenantName}፣`,
    noticeBodyOpen: ({ buildingName, roomNumber, periodRange, dueDate }) =>
      `እዚ ደብዳቤ ኣብ ${buildingName} ክፍሊ ${roomNumber} ብውዕልኩም ንዝርከብ ቦታ (${periodRange}) ክፍሊት ክራይን ኣገልግሎትን ከምዝበጽሐ ንምሕባር እዩ። ብመሰረት ውዕልና ነቲ ክፍሊት ቅድሚ መወዳእታ ዕለት ክፍሊት (${dueDate}) ካብ 5 ክሳብ 10 መዓልታት ኣቐዲምኩም ክትፍጽሙ ብትሕትና ነዘኻኽር።`,
    noticeBodyPaid: ({ buildingName, roomNumber, periodRange }) =>
      `ኣብ ${buildingName} ክፍሊ ${roomNumber} (${periodRange}) ዝነበረ ክፍሊት ክራይን ኣገልግሎትን ምሉእ ብምሉእ ከምዝተኸፈለ በዚ መግለጺ ነረጋግጽ።`,
    detailsLead: 'ዝርዝሩ ከምዚ ዝስዕብ እዩ፡',
    colNo: 'ተ.ቁ',
    colPaymentType: 'ዓይነት ክፍሊት',
    colQuantity: 'ብዝሒ / መሰረት',
    colSubTotal: 'ንኡስ ድምር',
    colVat: 'ተ.እ.ታ',
    colTotal: 'ጠቕላላ',
    grossTotal: 'ጠቕላላ ድምር (ተ.እ.ታ ሓዊሱ)',
    periodFromTo: (from, to) => `ካብ ${from} ክሳብ ${to}`,
    closingNote: 'ንቕልጡፍ ምትሕብባርኩምን ቀጻሊ ሽርክነትኩምን ነመስግን።',
    sincerely: 'ብሰላምታ፣',
    managementOffice: (buildingName) => `ምምሕዳር ንብረት ${buildingName}`,
    signatureLabel: 'ዝተፈቐደ ፊርማን ማሕተምን',
    receivedByLabel: 'ተቐባሊ (ፊርማ ተኻራይን ዕለትን)',
    dueDate: 'መኽፈሊ ዕለት',
    status: 'ኩነታት ክፍሊት',
    lineDescription: 'መግለጺ',
    lineCategory: 'ምድብ',
    lineMeter: 'ስሌት / መሰረት',
    lineAmount: 'መጠን',
    baseRent: 'መሰረታዊ ወርሓዊ ክራይ',
    vatLabel: (ratePercent) => `ተ.እ.ታ (${ratePercent}% ኣብ መሰረታዊ ክራይ)`,
    withholdingLabel: (ratePercent) => `ዝተቖርጸ ግብሪ (-${ratePercent}% ኣብ መሰረታዊ ክራይ)`,
    utilitiesTotal: 'ማይ፣ መብራህትን ኣገልግሎታትን',
    totalPayable: 'ጠቕላላ ዝኽፈል መጠን',
    paidToDate: 'ክሳብ ሕጂ ዝተኸፈለ',
    outstandingBalance: 'ዝተረፈ ሒሳብ',
    paymentDetailsTitle: 'ዝርዝር ክፍሊትን መፈጸምታን',
    receiptEntryNumber: 'ቁጽሪ ክፍሊት / ደረሰኝ',
    paidDate: 'ዝተኸፈለሉ ዕለት',
    paidClosingNote: 'ንእዋናዊ ክፍሊትኩም ነመስግን። በጃኹም ነዚ መግለጺ ንመዝገብኩም ዓቅብዎ።',
    lineTypes: {
      BASE_RENT: 'መሰረታዊ ክራይ',
      UTILITY: 'መገልገሊ',
      SERVICE_FEE: 'ክፍሊት ኣገልግሎት',
    },
    chargeStatuses: {
      OPEN: 'ዘይተኸፈለ',
      PAID: 'ተኸፊሉ',
      VOID: 'ዝተሰረዘ',
    },
  },
  reports: {
    collectionTitle: (period) => `ጽማቕ ኣከባብ ክራይ — ${period}`,
    collectionSubtitle: 'ብደረጃ ህንጻ ክራይ፣ ግብሪ፣ መገልገልቲ፣ ወጻኢታትን ጽሩይ ኣታውን',
    collectionHeaders: [
      'ኮድ',
      'ህንጻ',
      'ክፍልታት',
      'መሰረታዊ ክራይ',
      'ተ.እ.ታ',
      'ዊዝሆልዲንግ',
      'መገልገልቲ',
      'ዝተሓተተ',
      'ዝተኣከበ',
      'ዝተረፈ',
      'ወጻኢታት',
      'ጽሩይ ኣታዊ',
      'መጠን %',
    ],
    utilityTitle: (period) => `ጸብጻብ መገልገልትን ስፍሓት (m²) ክፍሊትን — ${period}`,
    utilitySubtitle: 'ብስፍሓት ክፍሊ (m²) ዝተሰልዑ ክፍሊታት፣ ቀዋሚ ክፍሊታትን ኣገልግሎታትን ብክፍልን ብውዕልን',
    utilityHeaders: [
      'ወርሒ',
      'ህንጻ',
      'ደርቢ',
      'ክፍሊ',
      'ተኻራዪ',
      'ቁጽሪ ውዕል',
      'መገልገሊ / ኣገልግሎት',
      'ዓይነት',
      'ኣገባብ',
      'ስፍሓት (m²)',
      'ዋጋ / m²',
      'መጠን',
    ],
    utilitySummaryTitle: 'ጽማቕ መገልገልቲ ብዓይነት ኣገልግሎት',
    utilitySummaryHeaders: [
      'መገልገሊ / ኣገልግሎት',
      'ምድብ',
      'ኣገባብ',
      'መለክዒ',
      'መዝገባት',
      'ጠቕላላ ስፍሓት (m²)',
      'ጠቕላላ መጠን',
    ],
    invoiceTaxTitle: (period) => `ዝርዝር ደረሰኛት፣ ግብርን ክፍሊትን — ${period}`,
    invoiceTaxSubtitle: 'ብነፍሲ ወከፍ ደረሰኝ መሰረታዊ ክራይ፣ ተ.እ.ታ (15%)፣ ዊዝሆልዲንግ፣ መገልገልትን ኩነታትን',
    invoiceTaxHeaders: [
      'ወርሒ',
      'መኽፈሊ ዕለት',
      'ህንጻ',
      'ደርቢ',
      'ክፍሊ',
      'ተኻራዪ',
      'ቁጽሪ ውዕል',
      'መሰረታዊ ክራይ',
      'ተ.እ.ታ',
      'ዊዝሆልዲንግ',
      'መገልገልቲ',
      'ጠቕላላ ዝኽፈል',
      'ዝተኸፈለ',
      'ዝተረፈ',
      'ኩነታት',
    ],
    overdueTitle: 'መግለጺ ዝተደናጎዩ ሒሳባትን ዕድመኦምን',
    overdueSubtitle: (period) => `ክሳብ ${period} ዘይተኸፈሉ ክፍሊታት`,
    overduePdfHeaders: [
      'ቁጽሪ ውዕል',
      'ህንጻ',
      'ደርቢ',
      'ክፍሊ',
      'ተኻራዪ',
      'ተሌፎን',
      'እዋናት',
      'መኽፈሊ ዕለት',
      'መዓልታት',
      'ምድብ',
      'ዝሓለፎ',
    ],
    overdueExcelHeaders: [
      'ቁጽሪ ውዕል',
      'ህንጻ',
      'ደርቢ',
      'ክፍሊ',
      'ተኻራዪ',
      'ተሌፎን',
      'እዋናት',
      'ቀዳማይ መኽፈሊ ዕለት',
      'ዝሓለፉ መዓልታት',
      'ምድብ ዕድመ',
      'ዝሓለፎ መጠን',
      'ክፍሊ',
    ],
    occupancyTitle: 'ምትሓዝ ህንጻታትን ኣፈጻጽማ ክፍልታትን',
    occupancySubtitle: 'ዓቕሚ ክፍልታት፣ ስፍሓት (m²)፣ ዋጋ ሓደ m²ን ኣታዊ ብክፍልን',
    occupancyPdfHeaders: [
      'ኮድ',
      'ህንጻ',
      'ክፍልታት',
      'ዝተታሕዙ',
      'ክፍቲ',
      'መጠን %',
      'ጠቕላላ m²',
      'ክርከብ ዝኽእል ክራይ',
      'ንጡፍ ክራይ',
    ],
    occupancyExcelHeaders: [
      'ኮድ',
      'ህንጻ',
      'ጠቕላላ',
      'ዝተታሕዙ',
      'ክፍቲ',
      'ጽገና',
      'ምትሓዝ %',
      'ጠቕላላ m²',
      'ዝተታሕዘ m²',
      'ክርከብ ዝኽእል ክራይ',
      'ንጡፍ ክራይ',
    ],
    unitPerformanceTitle: 'ኣፈጻጽማ ክፍልታትን ደርብታትን',
    unitPerformanceHeaders: [
      'ኮድ',
      'ህንጻ',
      'ደርቢ',
      'ክፍሊ',
      'ዓይነት',
      'ስፍሓት (m²)',
      'ወርሓዊ ዋጋ',
      'ዋጋ / m²',
      'ኩነታት',
      'ንጡፍ ተኻራዪ',
      'ውዕላት',
      'ዝተሓተተ',
      'መገልገልቲ',
      'ዝተኣከበ',
      'ዝተረፈ',
    ],
    statementTitle: (period) => `መግለጺ ሒሳብ ተኻራዪን ውዕልን — ${period}`,
    statementSubtitle: 'ብቅደም ተኸተል ዕለት ዝተመዝገቡ ደረሰኛት፣ ክፍሊታት፣ ምስትኽኻላትን ዝተረፈ ሒሳብን',
    statementHeaders: [
      'ዕለት',
      'መወከሲ / ወርሒ',
      'ዓይነት',
      'ህንጻ',
      'ደርቢ',
      'ክፍሊ',
      'ቁጽሪ ውዕል',
      'ተኻራዪ',
      'ኣገባብ / ኩነታት',
      'መግለጺ',
      'ዴቢት',
      'ክሬዲት',
      'ዝተረፈ ሒሳብ',
    ],
    expenseTitle: (period) => `መግለጺ ወጻኢን ትርፊ/ክሳራን — ${period}`,
    expenseSubtitle: 'ዘይተሰረዙ ዝተመዝገቡ ወጻኢታት ስራሕ ብምድብን ብደረሰኝን',
    expenseHeaders: ['ምድብ', 'መዝገባት', 'ጠቕላላ መጠን'],
    expenseLedgerTitle: 'ዝርዝር መዝገብ ወጻኢታት',
    expenseLedgerHeaders: ['ቁጽሪ ወጻኢ', 'ዕለት', 'ህንጻ', 'ምድብ', 'ኣርእስቲ', 'ሸያጣይ', 'ደረሰኝ ቁ.', 'መጠን'],
    rosterTitle: 'ዝርዝር ተኻረይትን ውዕላትን',
    rosterSubtitle: 'ውዕላት፣ መጀመርን ህሉውን ክራይ፣ ዕደሳት፣ መለክዒ ክፍሊ (m²)ን ዝተረፈ ሒሳብን',
    rosterPdfHeaders: [
      'ተኻራዪ',
      'ተሌፎን',
      'ህንጻ',
      'ደርቢ',
      'ክፍሊ',
      'm²',
      'ቁጽሪ ውዕል',
      'ኩነታት',
      'ዕደሳት',
      'መጀመሪ ክራይ',
      'ህሉው ክራይ',
      'ዝተረፈ',
      'ይውዳእ',
    ],
    rosterExcelHeaders: [
      'ተኻራዪ',
      'ተሌፎን',
      'ኢሜይል',
      'ህንጻ',
      'ደርቢ',
      'ክፍሊ',
      'ዓይነት',
      'ስፍሓት (m²)',
      'ቁጽሪ ውዕል',
      'ኩነታት',
      'መጀመሪ ዕለት',
      'መወዳእታ ዕለት',
      'ዕደሳት',
      'መጀመሪ ክራይ',
      'ህሉው ክራይ',
      'ተ.እ.ታ',
      'ዊዝሆልዲንግ %',
      'መገልገልቲ',
      'ጠቕላላ ዝተሓተተ',
      'ዝተኸፈለ',
      'ዝተረፈ',
    ],
    renewalHistoryTitle: 'ታሪኽ ዕደሳ ውዕልን ለውጢ ክራይን',
    renewalHistoryHeaders: [
      'ቁጽሪ ውዕል',
      'ህንጻ',
      'ክፍሊ',
      'ተኻራዪ',
      'ዝተሐደሰሉ ዕለት',
      'ቅድሚ መወዳእታ',
      'ሓድሽ መወዳእታ',
      'ቅድሚ ክራይ',
      'ሓድሽ ክራይ',
      'ለውጢ ክራይ',
      'መዘኻኸሪ / ዝመዝገቦ',
    ],
    noRenewalsNote: 'ንዝተመርጹ መጻረዪታት ዝተመዝገበ ዕደሳ ውዕል የለን።',
    kpis: {
      totalBilled: 'ጠቕላላ ዝተሓተተ',
      collected: 'ዝተኣከበ',
      outstanding: 'ዝተረፈ ሒሳብ',
      collectionRate: 'መጠን ኣከባብ',
      baseRent: 'መሰረታዊ ክራይ',
      vat: 'ተ.እ.ታ (15%)',
      withholding: 'ዊዝሆልዲንግ ግብሪ',
      utilities: 'መገልገልቲ',
      expenses: 'ወጻኢታት',
      netOperating: 'ጽሩይ ትርፊ',
      records: 'መዝገባት',
    },
  },
  word: {
    agreementHeading: 'ውዕል ስምምዕ ክራይ ንግድን መንበርን',
    contractTermHeader: 'ሓበሬታ ውዕል',
    valueHeader: 'ዝርዝር',
    leaseNumber: 'ቁጽሪ ውዕል',
    buildingAddress: 'ህንጻን ኣድራሻን',
    premisesRoom: 'ንብረት / ክፍሊ',
    floorLabel: (floor, roomType, sizeSqm) =>
      `${formatFloorDisplayName(floor, 'ti')}፣ ${TI_ROOM_TYPES[roomType] ?? roomType}${sizeSqm ? `፣ ${sizeSqm} m²` : ''}`,
    taxTermsLabel: 'ቅጥዒ ግብርን ተቀናሽን',
    taxTermsValue: (vatEnabled, whtBps) =>
      `ተ.እ.ታ: ${vatEnabled ? '15% ይሕሰብ' : 'ናጻ'} | ዊዝሆልዲንግ: ${(whtBps / 100).toFixed(2).replace(/\.?0+$/, '')}%`,
    tenantName: 'ስም ተኻራዪ',
    tenantAmharicName: 'ስም ተኻራዪ / ትካል (ብኣምሓርኛ)',
    tenantBrandName: 'ናይ ንግዲ ስም / ትካል',
    tenantTinNumber: 'ቁጽሪ መለለዪ ግብሪ (TIN)',
    tenantContactPerson: 'ተወካሊ ሰብ',
    tenantPhone: 'ተሌፎን ተኻራዪ',
    idPassportRef: 'መንነት / ፓስፖርት',
    idOnFile: 'ኣብ መዝገብ ኣሎ',
    leaseTerm: 'እዋን ውዕል',
    leaseTermRange: (start, end) => `ካብ ${start} ክሳብ ${end}`,
    initialMonthlyRent: 'መጀመሪ ወርሓዊ ክራይ',
    monthlyRent: 'ህሉው ወርሓዊ ክራይ',
    renewalHistoryHeading: 'ታሪኽ ዕደሳ ውዕልን ምምሕያሽ ክራይን',
    renewalHistoryHeaders: ['ዝተሐደሰሉ ዕለት', 'ዝተናውሐ እዋን', 'ቅድሚ ክራይ', 'ሓድሽ ክራይ / ለውጢ', 'መዘኻኸሪ'],
    securityDeposit: 'መትሓዚ ዋሕስ',
    paymentCycleLabel: 'ዑደት ክፍሊት',
    paymentCycleText: (months) =>
      months <= 1 ? 'ኣብ ነፍሲ ወከፍ ወርሒ (1 ወርሒ)' : `ኣብ ነፍሲ ወከፍ ${months} ወርሒ`,
    monthlyBillingDay: 'ወርሓዊ መዓልቲ ክፍሊት',
    billingDayText: (day) => `ኣብ ነፍሲ ወከፍ ወርሒ መዓልቲ ${day}`,
    utilitiesHeading: 'ሰንጠረዥ መገልገልትን ክፍሊት ኣገልግሎትን',
    utilitiesHeaders: ['መገልገሊ / ኣገልግሎት', 'ምድብ', 'ኣገባብ ስሌት', 'ቀዋሚ / ተመን', 'መለክዒ'],
    noUtilitiesNote: 'ቀዋሚ መገልገሊ ኣይተዋቀረን፤ ክፍሊት ኣጠቓቕማ ከምዝተመዝገበ ይኽፈል።',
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
    overdueSummaryLabel: 'ጠቕላላ ጽማቕ ሌጀር',
    issuedBy: 'ዝለኣኾ',
  },
  managementReports: {
    summarySheetName: 'ጽማቕ',
    bankSummarySheetName: 'ጽማቕ ኣታዊ ባንኪ',
    allBuildingsScope: 'ኩሎም ህንጻታት',
    asOfLabel: 'ክሳብ ዕለት',
    collectionWindowLabel: 'እዋን ኣከባብ',
    targetMonthLabel: 'ዕላማ ወርሒ',
    daysValue: (days) => `${days} መዓልቲ`,
    uncollectedTitle: 'ዘይተኣከበ / ዝተጸንሐ ክራይ ጸብጻብ',
    uncollectedSubtitle: (asOfDate) => `ክሳብ ${asOfDate} ዘሎ ጸብጻብ — ስሩዕ ዘይተኸፈለን ኣብ ሕጋዊ ክሲ ዘሎን`,
    uncollectedHeaders: [
      'ተ.ቁ',
      'ተኻራዪ',
      'ክፍሊ',
      'ስፍሓት (m²)',
      'ዋጋ/m² (ምስ ተ.እ.ታ)',
      'ኣዋርሕ',
      'ወርሓዊ ክራይ (ብዘይ ተ.እ.ታ)',
      'ወርሓዊ ክራይ (ምስ ተ.እ.ታ)',
      'ዝደንጎየ',
      'ዘይተኸፈለ',
      'ኣብ ሕጋዊ ክሲ',
      'ጠቕላላ',
    ],
    uncollectedSummaryHeaders: [
      'ኮድ',
      'ህንጻ',
      'ዝደንጎዩ ተኻረይቲ',
      'ጉዳያት ክሲ',
      'ዘይተኸፈለ',
      'ኣብ ሕጋዊ ክሲ',
      'ጠቕላላ ዕዳ',
    ],
    collectedTitle: 'ዝተኣከበ ክራይን ዋሕስን ጸብጻብ',
    collectedSubtitle: (fromDate, toDate) =>
      `ካብ ${fromDate} ክሳብ ${toDate} ዝተኣከበ ክራይን መትሓዚ ዋሕስን ብባንኪ`,
    collectedHeaders: [
      'ተ.ቁ',
      'ተኻራዪ',
      'ክፍሊ',
      'ውዕል #',
      'ዝተኣከበ ክራይ',
      'ዋሕስ / መትሓዚ',
      'ጠቕላላ',
      'ዕለት ክፍሊት',
      'ዝኣተወሉ ባንኪ',
      'መወከሲ #',
    ],
    collectedSummaryHeaders: ['ኮድ', 'ህንጻ', 'መዝገባት', 'ዝተኣከበ ክራይ', 'ዋሕስ / መትሓዚ', 'ጠቕላላ ዝተኣከበ'],
    bankSummaryTitle: 'ጽማቕ ዝኣተወ ባንኪ',
    bankSummaryHeaders: ['ባንኪ / ኣገባብ ክፍሊት', 'መዝገባት', 'ዝተኣከበ ክራይ', 'ዋሕስ / መትሓዚ', 'ጠቕላላ ዝተኣከበ'],
    expectedTitle: (month) => `ዝጽበን ዝተኣከበን ጸብጻብ — ${month}`,
    expectedSubtitle: 'ናይ ወርሒ ዝጽበ ኣታዊ፣ ዝተኣከበ ክፍሊትን ዝተረፈ ዘይተኣከበን',
    expectedHeaders: [
      'ተ.ቁ',
      'ተኻራዪ',
      'ክፍሊ',
      'ስፍሓት (m²)',
      'እዋን ውዕል',
      'እዋን መወዳእታ ክፍሊት',
      'ኣዋርሕ',
      'ወርሓዊ ክራይ (ብዘይ ተ.እ.ታ)',
      'ዝጽበ ጠቕላላ',
      'ዝተኣከበ',
      'ዝተረፈ ዘይተኣከበ',
      'መወከሲ #',
    ],
    expectedSummaryHeaders: [
      'ኮድ',
      'ህንጻ',
      'ዝተመደቡ ተኻረይቲ',
      'ብዝሒ ዝተኸፈለ',
      'ዝጽበ ጠቕላላ',
      'ዝተኣከበ',
      'ዝተረፈ ዘይተኣከበ',
      'መጠን ኣከባብ %',
    ],
    kpis: {
      unpaid: 'ስሩዕ ዘይተኸፈለ',
      underLitigation: 'ኣብ ሕጋዊ ክሲ',
      totalArrears: 'ጠቕላላ ዘይተኣከበ',
      overdueCases: 'ዝደንጎዩ ተኻረይቲ',
      rentCollected: 'ዝተኣከበ ክራይ',
      guaranteeDeposit: 'ዋሕስ / መትሓዚ',
      totalCollected: 'ጠቕላላ ዝተኣከበ',
      paymentEntries: 'መዝገባት ክፍሊት',
      expectedTotal: 'ዝጽበ ጠቕላላ',
      collectedAmount: 'ዝተኣከበ',
      remainingBalance: 'ዝተረፈ ዘይተኣከበ',
      collectionRate: 'መጠን ኣከባብ',
    },
    approvedBy: 'ዘጽደቖ',
  },
  detailedAccrual: {
    allBuildingsTitle: 'ኩሎም ህንጻታት — ዝርዝር ዕለታዊ ክምችት (Accrual) ጸብጻብ',
    reportUntil: (dateText) => `ክሳብ ${dateText} ዝተጸብጸበ ጸብጻብ ክምችት ክራይ`,
    accrualGroupLabel: 'ዝርዝር ዕለታዊ ክምችት (ብ30 መዓልቲ ወርሒ)',
    nextInvoicesGroupLabel: 'ዘይተኸፈሉ ደረሰኛት (Unpaid Billed)',
    headers: [
      'ተ.ቁ',
      'ተኻራዪ',
      'ክፍሊ',
      'ዋጋ/m²',
      'ስፍሓት (m²)',
      'ወርሓዊ ዋጋ',
      'ክፍሊት ኣገልግሎት',
      'እዋን ውዕል',
      'ዝደንጎዮ',
      'ክምችት (Accrual)',
      'ኣዋርሕ',
      'እዋን ክፍሊት',
      'ጠቕላላ ዋጋ',
    ],
    summaryHeaders: ['ኮድ', 'ህንጻ', 'ብዝሒ', 'ስፍሓት (m²)', 'ወርሓዊ ዋጋ', 'ኣገልግሎት', 'ክምችት', 'ጠቕላላ ዋጋ'],
    summarySheetName: 'ጽማቕ',
    daysSuffix: (days) => `${days} መዓልቲ`,
    kpis: {
      totalAccrual: 'ጠቕላላ ክምችት',
      nextInvoicesTotal: 'ድምር ዘይተኸፈሉ ደረሰኛት',
      unearnedBilled: 'ዝተረፈ ዘይተኣከበ ደረሰኝ',
      monthlyRentTotal: 'ድምር ወርሓዊ ክራይ',
      serviceChargeTotal: 'ወርሓዊ ክፍሊት ኣገልግሎት',
      overdueAccounts: 'ዝደንጎዩ ውዕላት',
    },
    meta: {
      building: 'ህንጻ',
      floor: 'ደርቢ',
      allFloors: 'ኩሎም ደርብታት',
      litigation: 'መጻረዪ ክሲ',
      litigationLabels: {
        all: 'ኩሎም',
        exclude: 'ብዘይ ኣብ ክሲ ዘለዉ',
        only: 'ኣብ ሕጋዊ ክሲ ጥራይ',
      },
      minDaysOverdue: 'ዝተሓተ ዝሓለፉ መዓልታት',
      calendarMode: 'ዓውደ ኣዋርሕ',
      calendarLabels: {
        ec: 'ኢትዮጵያዊ (E.C.)',
        gc: 'ግሪጎርያን (G.C.)',
        dual: 'ክልቲኡ (E.C. / G.C.)',
      },
      serviceChargeInAccrual: 'ኣገልግሎት ኣብ ሕሳብ ክምችት',
      capAtUnpaid: 'ብዘይተኸፈለ መጠን ዝተገደበ',
      yes: 'ይካተት',
      no: 'ኣይካተትን',
      formulaNote: 'ዕለታዊ ክምችት ብ30 መዓልቲ ንግዳዊ ወርሒ ይጽብጸብ',
    },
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
