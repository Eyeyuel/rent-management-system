export const APP_LANGUAGES = ['en', 'am', 'ti'] as const;
export type AppLanguage = (typeof APP_LANGUAGES)[number];

export const USER_ROLES = ['ADMIN', 'ACCOUNTANT', 'STAFF'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ROOM_STATUSES = ['VACANT', 'OCCUPIED', 'MAINTENANCE'] as const;
export type RoomStatus = (typeof ROOM_STATUSES)[number];

export const CREATABLE_ROOM_STATUSES = ['VACANT', 'MAINTENANCE'] as const;
export type CreatableRoomStatus = (typeof CREATABLE_ROOM_STATUSES)[number];

export const ROOM_TYPES = [
  'Display',
  'Store',
  'Shop',
  'Office',
  'Guest House',
  'Cafe',
  'Bank',
  'Insurance',
  'Electronic Shop',
  'Boutique Store',
] as const;
export type RoomType = (typeof ROOM_TYPES)[number];

export const ROOM_PRICING_MODES = ['FIXED', 'PER_SQM'] as const;
export type RoomPricingMode = (typeof ROOM_PRICING_MODES)[number];

export const LEASE_STATUSES = ['ACTIVE', 'ENDED', 'TERMINATED'] as const;
export type LeaseStatus = (typeof LEASE_STATUSES)[number];

export const CHARGE_STATUSES = ['OPEN', 'PAID', 'VOID'] as const;
export type ChargeStatus = (typeof CHARGE_STATUSES)[number];

export const CHARGE_FILTER_BUCKETS = [
  'all',
  'overdue',
  'due_today',
  'due_soon',
  'upcoming',
  'paid',
  'void',
] as const;
export type ChargeFilterBucket = (typeof CHARGE_FILTER_BUCKETS)[number];

export const BATCH_NOTICE_CONTEXTS = [
  'due-soon',
  'overdue',
  'due-today',
  'upcoming',
  'selected',
] as const;
export type BatchNoticeContext = (typeof BATCH_NOTICE_CONTEXTS)[number];

export const CHARGE_SORT_KEYS = [
  'priority',
  'dueDateAsc',
  'dueDateDesc',
  'amountDesc',
  'tenantAsc',
] as const;
export type ChargeSortKey = (typeof CHARGE_SORT_KEYS)[number];

export const PAYMENT_SORT_KEYS = ['paidAtDesc', 'paidAtAsc', 'amountDesc'] as const;
export type PaymentSortKey = (typeof PAYMENT_SORT_KEYS)[number];

export const EXPENSE_SORT_KEYS = ['expenseDateDesc', 'expenseDateAsc', 'amountDesc'] as const;
export type ExpenseSortKey = (typeof EXPENSE_SORT_KEYS)[number];

export const EXPENSE_STATUS_FILTERS = ['all', 'active', 'voided'] as const;
export type ExpenseStatusFilter = (typeof EXPENSE_STATUS_FILTERS)[number];

export const UTILITY_BILLING_MODES = ['FIXED', 'PER_SQM'] as const;
export type UtilityBillingMode = (typeof UTILITY_BILLING_MODES)[number];

export const CHARGE_LINE_TYPES = ['BASE_RENT', 'UTILITY', 'SERVICE_FEE'] as const;
export type ChargeLineType = (typeof CHARGE_LINE_TYPES)[number];

export const LEDGER_ENTRY_TYPES = ['PAYMENT', 'REVERSAL', 'ADJUSTMENT', 'DEPOSIT'] as const;
export type LedgerEntryType = (typeof LEDGER_ENTRY_TYPES)[number];

export const PAYMENT_METHODS = ['CASH', 'BANK_TRANSFER', 'MOBILE_MONEY', 'CHECK'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const ETHIOPIAN_BANKS = [
  'Commercial Bank of Ethiopia',
  'Development Bank of Ethiopia',
  'Awash Bank',
  'Dashen Bank',
  'Bank of Abyssinia',
  'Wegagen Bank',
  'Hibret Bank',
  'Nib International Bank',
  'Cooperative Bank of Oromia',
  'Lion International Bank',
  'Oromia Bank',
  'Zemen Bank',
  'Bunna Bank',
  'Berhan Bank',
  'Abay Bank',
  'Addis International Bank',
  'Global Bank Ethiopia',
  'Enat Bank',
  'Amhara Bank',
  'Ahadu Bank',
  'Goh Betoch Bank',
  'Siinqee Bank',
  'Tsedey Bank',
  'Tsehay Bank',
  'Gadaa Bank',
  'Omo Bank',
  'Sidama Bank',
  'Siket Bank',
  'ZamZam Bank',
  'Hijra Bank',
  'Shabelle Bank',
  'Rammis Bank',
] as const;

export const NOTIFICATION_CHANNELS = ['SMS', 'EMAIL', 'IN_APP'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const NOTIFICATION_STATUSES = ['QUEUED', 'SKIPPED_OFFLINE', 'SENT', 'FAILED'] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

export interface AuthUserSummary {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
}

export interface UserRecord extends AuthUserSummary {
  createdAt: string;
  updatedAt: string;
  activeSessionCount: number;
}

export interface AuthSetupStatusResponse {
  needsSetup: boolean;
}

export interface AuthSessionResponse {
  token: string;
  user: AuthUserSummary;
}

export interface HealthStatus {
  status: 'ok';
  timestamp: string;
  uptimeSeconds: number;
  database?: 'connected' | 'not_configured';
}

export interface ApiErrorResponse {
  statusCode: number;
  message: string;
  errors?: Array<{
    path: string;
    message: string;
  }>;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AuditLogRecord {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: string | null;
  performedByUserId: string | null;
  performedByUsername: string | null;
  performedByFullName: string | null;
  createdAt: string;
}

export interface BuildingRecord {
  id: string;
  name: string;
  code: string;
  address: string;
  totalFloors: number;
  defaultVatEnabled: boolean;
  defaultWithholdingRateBps: number;
  notes: string | null;
  roomCount: number;
  occupiedRoomCount: number;
  vacantRoomCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface UtilityTemplateRecord {
  id: string;
  buildingId: string;
  name: string;
  lineType: ChargeLineType;
  billingMode: UtilityBillingMode;
  defaultAmountCents: number;
  unitLabel: string | null;
  unitRateCents: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LeaseUtilityConfigRecord {
  id: string;
  leaseId: string;
  utilityTemplateId: string | null;
  name: string;
  lineType: ChargeLineType;
  billingMode: UtilityBillingMode;
  fixedAmountCents: number;
  unitLabel: string | null;
  unitRateCents: number;
  lastMeterReading: number | null;
  isEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RoomRecord {
  id: string;
  buildingId: string;
  buildingName: string;
  buildingCode: string;
  roomNumber: string;
  floor: number;
  roomType: string;
  sizeSqm: number | null;
  monthlyRateCents: number;
  status: RoomStatus;
  notes: string | null;
  activeTenantName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TenantDocumentRecord {
  id: string;
  tenantId: string;
  fileName: string;
  storedPath: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface TenantRecord {
  id: string;
  buildingId: string;
  buildingName: string;
  fullName: string;
  amharicName: string | null;
  brandName: string | null;
  tinNumber: string | null;
  contactPerson: string | null;
  phone: string;
  secondaryPhone: string | null;
  email: string | null;
  idNumber: string | null;
  emergencyContact: string | null;
  notes: string | null;
  isActive: boolean;
  activeLeaseCount: number;
  documentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface LeaseRenewalRecord {
  id: string;
  leaseId: string;
  previousEndDate: string;
  newEndDate: string;
  previousMonthlyRentCents: number;
  newMonthlyRentCents: number;
  previousPaymentFrequencyMonths: number;
  newPaymentFrequencyMonths: number;
  rentChangeCents: number;
  notes: string | null;
  performedByUserId: string | null;
  performedByName: string | null;
  renewedAt: string;
}

export interface LeaseRecord {
  id: string;
  leaseNumber: string;
  roomId: string;
  roomNumber: string;
  roomSizeSqm?: number | null;
  buildingId: string;
  buildingName: string;
  tenantId: string;
  tenantName: string;
  tenantPhone: string;
  startDate: string;
  endDate: string;
  initialEndDate: string;
  monthlyRentCents: number;
  initialMonthlyRentCents: number;
  depositCents: number;
  depositsCollectedCents?: number;
  billingDay: number;
  paymentFrequencyMonths: number;
  vatEnabled: boolean;
  withholdingRateBps: number;
  utilities: LeaseUtilityConfigRecord[];
  renewals: LeaseRenewalRecord[];
  status: LeaseStatus;
  isUnderLitigation?: boolean;
  litigationSince?: string | null;
  litigationNotes?: string | null;
  notes: string | null;
  terminatedAt: string | null;
  terminationReason: string | null;
  totalChargedCents: number;
  totalPaidCents: number;
  balanceCents: number;
  scheduledChargeCount: number;
  scheduledFutureCents: number;
  createdAt: string;
  updatedAt: string;
}

export interface ChargeLineItemRecord {
  id: string;
  chargeId: string;
  leaseUtilityConfigId: string | null;
  lineType: ChargeLineType;
  label: string;
  quantity: number | null;
  previousReading: number | null;
  currentReading: number | null;
  unitRateCents: number | null;
  amountCents: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RentChargeRecord {
  id: string;
  leaseId: string;
  leaseNumber: string;
  roomNumber: string;
  buildingName: string;
  tenantName: string;
  tenantBrandName: string | null;
  tenantTinNumber: string | null;
  tenantPhone?: string | null;
  periodMonth: string;
  periodStartDate: string | null;
  periodEndDate: string | null;
  cycleMonths: number;
  dueDate: string;
  baseRentCents: number;
  utilitiesTotalCents: number;
  vatRateBps: number;
  vatCents: number;
  withholdingRateBps: number;
  withholdingCents: number;
  amountCents: number;
  paidCents: number;
  outstandingCents: number;
  status: ChargeStatus;
  lineItems: ChargeLineItemRecord[];
  payments?: PaymentEntryRecord[];
  notes: string | null;
  createdAt: string;
}

export interface PaymentEntryRecord {
  id: string;
  entryNumber: string;
  entryType: LedgerEntryType;
  leaseId: string;
  leaseNumber: string;
  roomNumber: string;
  buildingName: string;
  tenantName: string;
  tenantBrandName: string | null;
  tenantTinNumber: string | null;
  tenantPhone?: string | null;
  chargeId: string | null;
  chargePeriodMonth: string | null;
  relatedEntryId: string | null;
  relatedEntryNumber: string | null;
  amountCents: number;
  paymentMethod: PaymentMethod;
  bankName: string | null;
  chequeNumber: string | null;
  referenceNumber: string | null;
  paidAt: string;
  depositDate: string | null;
  reason: string | null;
  recordedByUsername: string | null;
  isReversed: boolean;
  reversalEntryId?: string | null;
  reversalEntryNumber?: string | null;
  createdAt: string;
}

export interface ExpenseRecord {
  id: string;
  expenseNumber: string;
  buildingId: string | null;
  buildingName: string | null;
  title: string;
  category: string;
  amountCents: number;
  expenseDate: string;
  vendor: string | null;
  receiptRef: string | null;
  notes: string | null;
  isVoided: boolean;
  voidReason: string | null;
  voidedAt: string | null;
  recordedByUsername: string | null;
  createdAt: string;
}

export interface FinanceOverview {
  totalBilledCents: number;
  totalCollectedCents: number;
  totalOutstandingCents: number;
  totalExpensesCents: number;
  expenseCount?: number;
  netOperatingCents: number;
  openChargeCount: number;
  scheduledFutureCents: number;
  scheduledChargeCount: number;
}

export interface ChargeFilterCounts {
  all: number;
  overdue: number;
  dueToday: number;
  dueSoon: number;
  upcoming: number;
  paid: number;
  void: number;
}

export interface ChargeListSummary {
  totalBilledCents: number;
  totalPaidCents: number;
  totalOutstandingCents: number;
}

export interface RentChargeListResult extends PaginatedResult<RentChargeRecord> {
  counts?: ChargeFilterCounts;
  summary?: ChargeListSummary;
}

export interface PaymentListSummary {
  totalNetAmountCents: number;
  totalRentCollectedCents?: number;
  totalDepositsHeldCents?: number;
  paymentCount: number;
  depositCount: number;
  reversalCount: number;
}

export interface PaymentEntryListResult extends PaginatedResult<PaymentEntryRecord> {
  summary?: PaymentListSummary;
}

export interface ExpenseListSummary {
  totalActiveAmountCents: number;
  activeCount?: number;
  voidedCount?: number;
}

export interface ExpenseListResult extends PaginatedResult<ExpenseRecord> {
  summary?: ExpenseListSummary;
}

export interface CollectionSummaryRow {
  buildingId: string;
  buildingName: string;
  buildingCode: string;
  roomCount: number;
  baseRentCents: number;
  vatCents: number;
  withholdingCents: number;
  utilitiesTotalCents: number;
  billedCents: number;
  collectedCents: number;
  outstandingCents: number;
  expensesCents: number;
  netOperatingCents: number;
  collectionRatePercent: number | null;
}

export type OverdueAgingBucket = '1-30' | '31-60' | '61-90' | '90+';

export interface OverdueBalanceRow {
  leaseId: string;
  leaseNumber: string;
  buildingName: string;
  floor: number;
  roomNumber: string;
  tenantName: string;
  tenantPhone: string;
  overdueChargeCount: number;
  earliestDueDate: string;
  daysOverdue: number;
  agingBucket: OverdueAgingBucket;
  overdueAmountCents: number;
}

export interface OccupancyReportRow {
  buildingId: string;
  buildingName: string;
  buildingCode: string;
  totalRooms: number;
  occupiedRooms: number;
  vacantRooms: number;
  maintenanceRooms: number;
  occupancyRatePercent: number;
  monthlyPotentialCents: number;
  activeContractRentCents: number;
  totalSizeSqm: number;
  occupiedSizeSqm: number;
}

export interface ExpenseStatementRow {
  category: string;
  expenseCount: number;
  totalAmountCents: number;
}

export interface TenantRosterRow {
  tenantId: string;
  leaseId: string;
  fullName: string;
  phone: string;
  email: string | null;
  buildingName: string;
  floor: number;
  roomNumber: string;
  roomType: string;
  sizeSqm: number | null;
  leaseNumber: string;
  leaseStatus: LeaseStatus;
  startDate: string;
  leaseEndDate: string;
  initialEndDate: string;
  monthlyRentCents: number;
  initialMonthlyRentCents: number;
  renewalCount: number;
  vatEnabled: boolean;
  withholdingRateBps: number;
  utilityCount: number;
  totalBilledCents: number;
  totalPaidCents: number;
  balanceCents: number;
}

export interface LeaseRenewalHistoryRow {
  renewalId: string;
  leaseId: string;
  leaseNumber: string;
  buildingId: string;
  buildingCode: string;
  buildingName: string;
  floor: number;
  roomNumber: string;
  sizeSqm: number | null;
  tenantId: string;
  tenantName: string;
  tenantPhone: string;
  leaseStartDate: string;
  previousEndDate: string;
  newEndDate: string;
  previousMonthlyRentCents: number;
  newMonthlyRentCents: number;
  rentChangeCents: number;
  renewedAt: string;
  notes: string | null;
  performedByName: string | null;
}

export interface UtilityUsageReportRow {
  lineItemId: string;
  periodMonth: string;
  buildingId: string;
  buildingCode: string;
  buildingName: string;
  floor: number;
  roomId: string;
  roomNumber: string;
  tenantId: string;
  tenantName: string;
  leaseId: string;
  leaseNumber: string;
  utilityName: string;
  lineType: ChargeLineType;
  billingMode: UtilityBillingMode | null;
  unitLabel: string | null;
  previousReading: number | null;
  currentReading: number | null;
  quantity: number | null;
  unitRateCents: number | null;
  amountCents: number;
}

export interface UtilitySubtotalRow {
  utilityName: string;
  lineType: ChargeLineType;
  billingMode: UtilityBillingMode | null;
  unitLabel: string | null;
  entryCount: number;
  totalQuantity: number;
  totalAmountCents: number;
}

export interface InvoiceTaxDetailRow {
  chargeId: string;
  periodMonth: string;
  cycleMonths: number;
  dueDate: string;
  buildingId: string;
  buildingCode: string;
  buildingName: string;
  floor: number;
  roomId: string;
  roomNumber: string;
  tenantId: string;
  tenantName: string;
  leaseId: string;
  leaseNumber: string;
  baseRentCents: number;
  vatRateBps: number;
  vatCents: number;
  withholdingRateBps: number;
  withholdingCents: number;
  utilitiesTotalCents: number;
  amountCents: number;
  paidCents: number;
  outstandingCents: number;
  status: ChargeStatus;
}

export interface UnitPerformanceRow {
  roomId: string;
  buildingId: string;
  buildingCode: string;
  buildingName: string;
  floor: number;
  roomNumber: string;
  roomType: string;
  sizeSqm: number | null;
  monthlyRateCents: number;
  ratePerSqmCents: number | null;
  status: RoomStatus;
  activeTenantName: string | null;
  leaseCount: number;
  billedCents: number;
  utilitiesBilledCents: number;
  collectedCents: number;
  outstandingCents: number;
}

export interface AccountStatementRow {
  entryId: string;
  entryDate: string;
  periodOrRef: string;
  entryCategory: 'CHARGE' | LedgerEntryType;
  buildingCode: string;
  buildingName: string;
  floor: number;
  roomNumber: string;
  leaseId: string;
  leaseNumber: string;
  tenantId: string;
  tenantName: string;
  methodOrStatus: string;
  description: string;
  debitCents: number;
  creditCents: number;
  runningBalanceCents: number;
}

export interface ExpenseLedgerRow {
  id: string;
  expenseNumber: string;
  expenseDate: string;
  buildingId: string | null;
  buildingName: string;
  category: string;
  title: string;
  vendor: string | null;
  receiptRef: string | null;
  notes: string | null;
  amountCents: number;
}

export interface ReportsSummaryMetrics {
  totalBaseRentCents: number;
  totalVatCents: number;
  totalWithholdingCents: number;
  totalUtilitiesCents: number;
  totalBilledCents: number;
  totalCollectedCents: number;
  totalOutstandingCents: number;
  totalExpensesCents: number;
  netOperatingCents: number;
  collectionRatePercent: number | null;
  utilityEntryCount: number;
  invoiceCount: number;
  expenseEntryCount: number;
  overdueLeaseCount: number;
}

export interface ReportFilterOptions {
  buildings: Array<{ id: string; code: string; name: string }>;
  floors: number[];
  rooms: Array<{
    id: string;
    buildingId: string;
    floor: number;
    roomNumber: string;
    roomType: string;
  }>;
  tenants: Array<{ id: string; fullName: string; phone: string }>;
  leases: Array<{
    id: string;
    leaseNumber: string;
    buildingId: string;
    floor: number;
    roomId: string;
    roomNumber: string;
    tenantId: string;
    tenantName: string;
    status: LeaseStatus;
  }>;
  utilityNames: string[];
}

export interface ReportAppliedFilters {
  fromMonth: string;
  toMonth: string;
  allTime?: boolean;
  buildingId?: string;
  floor?: number;
  roomId?: string;
  tenantId?: string;
  leaseId?: string;
  utilityName?: string;
  leaseStatus?: LeaseStatus;
}

export interface ReportMonthlyTrendPoint {
  periodMonth: string;
  baseRentCents: number;
  vatCents: number;
  withholdingCents: number;
  utilitiesTotalCents: number;
  billedCents: number;
  collectedCents: number;
  outstandingCents: number;
  expensesCents: number;
  netOperatingCents: number;
  invoiceCount: number;
  expenseCount: number;
}

export interface ReportsOverview {
  generatedAt: string;
  month: string;
  fromMonth: string;
  toMonth: string;
  appliedFilters: ReportAppliedFilters;
  summary: ReportsSummaryMetrics;
  monthlyTrend: ReportMonthlyTrendPoint[];
  filterOptions: ReportFilterOptions;
  collectionSummary: CollectionSummaryRow[];
  utilityUsage: UtilityUsageReportRow[];
  utilitySubtotals: UtilitySubtotalRow[];
  invoiceTaxDetails: InvoiceTaxDetailRow[];
  occupancy: OccupancyReportRow[];
  unitPerformance: UnitPerformanceRow[];
  accountStatement: AccountStatementRow[];
  overdueBalances: OverdueBalanceRow[];
  expenseSummary: ExpenseStatementRow[];
  expenseEntries: ExpenseLedgerRow[];
  tenantRoster: TenantRosterRow[];
  leaseRenewals: LeaseRenewalHistoryRow[];
}

export interface BackupFileEntry {
  fileName: string;
  filePath: string;
  sizeBytes: number;
  modifiedAt: string;
}

export interface BackupResult {
  filePath: string;
  fileName: string;
  sizeBytes: number;
  createdAt: string;
}

export interface RestoreResult {
  restoredFromPath: string;
  safetySnapshotPath: string;
  integrityCheck: string;
  restoredAt: string;
}

export interface NotificationLogRecord {
  id: string;
  channel: NotificationChannel;
  recipient: string;
  subject: string;
  message: string;
  status: NotificationStatus;
  relatedEntity: string | null;
  createdAt: string;
}

export interface DesktopBackendConfig {
  apiBaseUrl: string;
  apiToken: string;
}

export interface GeneratedDocumentResult {
  filePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ExcelInspectionResult {
  fileName: string;
  mimeType: string;
  sheetNames: string[];
  rowCount: number;
}

export interface PdfTemplatePayload {
  html: string;
  defaultFileName: string;
}

export interface BatchPdfPayloadsResult {
  items: PdfTemplatePayload[];
}

export interface BatchGeneratedDocumentsResult {
  items: GeneratedDocumentResult[];
}

export interface SavedDesktopFileResult {
  filePath: string;
  fileName: string;
  sizeBytes: number;
}

export interface SavedDesktopBatchResult {
  folderPath: string;
  files: SavedDesktopFileResult[];
  totalSizeBytes: number;
}

export interface DesktopExportPreferences {
  defaultExportDir: string;
  systemDefaultDir: string;
  isCustomDir: boolean;
  askBeforeSaving: boolean;
}

export interface SaveExportedFileOptions {
  sourcePath: string;
  defaultFileName: string;
  kind: 'excel' | 'word';
  title?: string;
  promptSave?: boolean;
}

export interface SaveBatchExportedFilesOptions {
  items: Array<{
    sourcePath: string;
    defaultFileName: string;
  }>;
  kind: 'excel' | 'word';
  title?: string;
  batchFolderName?: string;
  promptSave?: boolean;
}

export interface ExportBatchPdfsOptions {
  items: Array<{
    html: string;
    fileName: string;
  }>;
  title?: string;
  batchFolderName?: string;
  promptSave?: boolean;
}

export interface UpdateExportPreferencesInput {
  defaultExportDir?: string | null;
  askBeforeSaving?: boolean;
}

export interface DesktopApi {
  getBackendConfig: () => Promise<DesktopBackendConfig>;
  selectSavePath: (options: {
    title?: string;
    defaultPath?: string;
    filters?: Array<{ name: string; extensions: string[] }>;
  }) => Promise<string | null>;
  selectOpenPath: (options: {
    title?: string;
    filters?: Array<{ name: string; extensions: string[] }>;
  }) => Promise<string | null>;
  selectDirectory: (options?: { title?: string }) => Promise<string | null>;
  openPath: (targetPath: string) => Promise<string>;
  showItemInFolder: (targetPath: string) => Promise<void>;
  saveExportedFile: (options: SaveExportedFileOptions) => Promise<SavedDesktopFileResult | null>;
  saveBatchExportedFiles?: (
    options: SaveBatchExportedFilesOptions,
  ) => Promise<SavedDesktopBatchResult | null>;
  getExportPreferences: () => Promise<DesktopExportPreferences>;
  updateExportPreferences: (
    patch: UpdateExportPreferencesInput,
  ) => Promise<DesktopExportPreferences>;
  openExportFolder: () => Promise<string>;
  exportPdfFromHtml: (options: {
    html: string;
    fileName: string;
    promptSave?: boolean;
    title?: string;
  }) => Promise<SavedDesktopFileResult | null>;
  exportBatchPdfsFromHtml?: (
    options: ExportBatchPdfsOptions,
  ) => Promise<SavedDesktopBatchResult | null>;
}

export interface BuildingMonthlyTrendPoint {
  month: string;
  billedCents: number;
  collectedCents: number;
  expensesCents: number;
}

export interface BuildingRoomStatusBreakdown {
  occupied: number;
  vacant: number;
  maintenance: number;
}

export type PaymentReminderUrgency = 'DUE_TODAY' | 'DUE_SOON' | 'UPCOMING';

export interface UpcomingPaymentReminderRecord {
  id: string;
  chargeId: string;
  leaseId: string;
  leaseNumber: string;
  buildingId: string;
  buildingName: string;
  roomId: string;
  roomNumber: string;
  tenantId: string;
  tenantName: string;
  tenantPhone: string;
  periodMonth: string;
  periodStartDate: string | null;
  periodEndDate: string | null;
  cycleMonths: number;
  dueDate: string;
  billingDay: number;
  daysUntilDue: number;
  urgency: PaymentReminderUrgency;
  expectedAmountCents: number;
  paidCents: number;
  outstandingCents: number;
  chargeStatus: ChargeStatus;
}

export interface BuildingDashboardOverview {
  building: BuildingRecord;
  finance: FinanceOverview;
  occupancyRatePercent: number;
  activeLeaseCount: number;
  tenantCount: number;
  overdueLeaseCount: number;
  roomStatusBreakdown: BuildingRoomStatusBreakdown;
  monthlyTrend: BuildingMonthlyTrendPoint[];
  sparklineDates: string[];
  dailyOccupancySparkline: number[];
  dailyCollectedSparkline: number[];
  dailyBilledSparkline: number[];
  dailyExpenseSparkline: number[];
  overdueBalances: OverdueBalanceRow[];
  upcomingPaymentReminders: UpcomingPaymentReminderRecord[];
  recentPayments: PaymentEntryRecord[];
  recentExpenses: ExpenseRecord[];
}

export const MANAGEMENT_REPORT_KINDS = [
  'uncollected-accrual',
  'rent-collected',
  'expected-vs-collected',
] as const;
export type ManagementReportKind = (typeof MANAGEMENT_REPORT_KINDS)[number];

export interface UncollectedAccrualRow {
  leaseId: string;
  leaseNumber: string;
  buildingId: string;
  buildingName: string;
  roomNumber: string;
  tenantName: string;
  tenantBrandName: string | null;
  areaSqm: number | null;
  unitPricePerSqmWithVatCents: number | null;
  overdueMonths: number;
  monthlyRentBeforeVatCents: number;
  monthlyRentWithVatCents: number;
  daysOverdue: number;
  isUnderLitigation: boolean;
  litigationSince: string | null;
  litigationNotes: string | null;
  unpaidCents: number;
  underLitigationCents: number;
  totalCents: number;
}

export interface UncollectedBuildingGroup {
  buildingId: string;
  buildingName: string;
  buildingCode: string;
  rows: UncollectedAccrualRow[];
  unpaidCents: number;
  underLitigationCents: number;
  totalCents: number;
  tenantCount: number;
  litigationCount: number;
}

export interface RentCollectedRow {
  paymentId: string;
  entryNumber: string;
  leaseId: string;
  leaseNumber: string;
  buildingId: string;
  buildingName: string;
  roomNumber: string;
  tenantName: string;
  tenantBrandName: string | null;
  rentCollectedCents: number;
  guaranteeCents: number;
  totalCents: number;
  paidAt: string;
  depositDate: string | null;
  paymentMethod: PaymentMethod;
  bankName: string | null;
  bankOrMethodLabel: string;
  referenceNumber: string | null;
}

export interface RentCollectedBuildingGroup {
  buildingId: string;
  buildingName: string;
  buildingCode: string;
  rows: RentCollectedRow[];
  rentCollectedCents: number;
  guaranteeCents: number;
  totalCents: number;
  entryCount: number;
}

export interface BankDepositSummaryRow {
  bankName: string;
  paymentCount: number;
  rentCollectedCents: number;
  guaranteeCents: number;
  totalCents: number;
}

export interface ExpectedVsCollectedRow {
  chargeId: string;
  leaseId: string;
  leaseNumber: string;
  buildingId: string;
  buildingName: string;
  roomNumber: string;
  tenantName: string;
  tenantBrandName: string | null;
  areaSqm: number | null;
  contractStartDate: string;
  contractEndDate: string;
  lastPaymentStartDate: string | null;
  lastPaymentEndDate: string | null;
  cycleMonths: number;
  monthlyRentBeforeVatCents: number;
  expectedTotalCents: number;
  collectedCents: number;
  remainingUncollectedCents: number;
  dueDate: string;
  status: ChargeStatus;
  referenceNumber: string | null;
}

export interface ExpectedBuildingGroup {
  buildingId: string;
  buildingName: string;
  buildingCode: string;
  rows: ExpectedVsCollectedRow[];
  expectedTotalCents: number;
  collectedCents: number;
  remainingUncollectedCents: number;
  collectionRatePercent: number | null;
  tenantCount: number;
  collectedCount: number;
}

export interface UncollectedStatusCounts {
  all: number;
  unpaid: number;
  litigation: number;
}

export interface ExpectedStatusCounts {
  all: number;
  pending: number;
  collected: number;
}

export interface ManagementReportsOverview {
  generatedAt: string;
  asOfDate: string;
  collectedFromDate: string;
  collectedToDate: string;
  expectedMonth: string;
  selectedBuildingId: string | null;
  availableBuildings: Array<{ id: string; code: string; name: string }>;
  uncollected: {
    buildings: UncollectedBuildingGroup[];
    totalUnpaidCents: number;
    totalUnderLitigationCents: number;
    grandTotalCents: number;
    overdueTenantCount: number;
    litigationCount: number;
    statusCounts?: UncollectedStatusCounts;
  };
  collected: {
    buildings: RentCollectedBuildingGroup[];
    bankBreakdown: BankDepositSummaryRow[];
    totalRentCollectedCents: number;
    totalGuaranteeCents: number;
    grandTotalCents: number;
    entryCount: number;
  };
  expected: {
    buildings: ExpectedBuildingGroup[];
    totalExpectedCents: number;
    totalCollectedCents: number;
    totalRemainingCents: number;
    collectionRatePercent: number | null;
    totalCount: number;
    collectedCount: number;
    statusCounts?: ExpectedStatusCounts;
  };
}

export const ACCRUAL_CALENDAR_MODES = ['ec', 'gc', 'dual'] as const;
export type AccrualCalendarMode = (typeof ACCRUAL_CALENDAR_MODES)[number];

export const ACCRUAL_LITIGATION_SCOPES = ['all', 'exclude', 'only'] as const;
export type AccrualLitigationScope = (typeof ACCRUAL_LITIGATION_SCOPES)[number];

export const ACCRUAL_SORT_KEYS = [
  'daysOverdueDesc',
  'accrualDesc',
  'nextTotalDesc',
  'roomAsc',
  'tenantAsc',
] as const;
export type AccrualSortKey = (typeof ACCRUAL_SORT_KEYS)[number];

export interface DetailedAccrualRow {
  leaseId: string;
  leaseNumber: string;
  buildingId: string;
  buildingName: string;
  buildingCode: string;
  floor: number;
  roomNumber: string;
  tenantName: string;
  tenantBrandName: string | null;
  sqmPriceCents: number | null;
  areaSqm: number | null;
  pricePerMonthCents: number;
  monthlyRentBeforeVatCents: number;
  vatEnabled: boolean;
  serviceChargeMonthlyCents: number;
  contractStartDate: string;
  contractEndDate: string;
  daysOverdue: number;
  accrualCents: number;
  rawAccrualCents: number;
  nextInvoiceMonths: number;
  paymentDurationStart: string;
  paymentDurationEnd: string;
  nextInvoicesTotalCents: number;
  unearnedBilledCents: number;
  isUnderLitigation: boolean;
  litigationSince: string | null;
  litigationNotes: string | null;
}

export interface DetailedAccrualBuildingGroup {
  buildingId: string;
  buildingName: string;
  buildingCode: string;
  rows: DetailedAccrualRow[];
  rowCount: number;
  litigationCount: number;
  totalAreaSqm: number;
  totalPricePerMonthCents: number;
  totalServiceChargeCents: number;
  totalAccrualCents: number;
  totalNextInvoicesCents: number;
  totalUnearnedCents: number;
}

export interface DetailedAccrualReport {
  generatedAt: string;
  asOfDate: string;
  selectedBuildingId: string | null;
  selectedFloor: number | null;
  litigationScope: AccrualLitigationScope;
  minDaysOverdue: number;
  includeServiceChargeInAccrual: boolean;
  capAccrualAtUnpaidTotal: boolean;
  calendarMode: AccrualCalendarMode;
  sortBy: AccrualSortKey;
  availableBuildings: Array<{ id: string; code: string; name: string }>;
  availableFloors: number[];
  buildings: DetailedAccrualBuildingGroup[];
  totals: {
    rowCount: number;
    litigationCount: number;
    totalAreaSqm: number;
    totalPricePerMonthCents: number;
    totalServiceChargeCents: number;
    totalAccrualCents: number;
    totalNextInvoicesCents: number;
    totalUnearnedCents: number;
  };
}
