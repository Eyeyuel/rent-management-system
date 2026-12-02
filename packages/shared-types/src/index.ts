export const APP_LANGUAGES = ['en', 'am', 'ti'] as const;
export type AppLanguage = (typeof APP_LANGUAGES)[number];

export const USER_ROLES = ['ADMIN', 'ACCOUNTANT', 'STAFF'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ROOM_STATUSES = ['VACANT', 'OCCUPIED', 'MAINTENANCE'] as const;
export type RoomStatus = (typeof ROOM_STATUSES)[number];

export const LEASE_STATUSES = ['ACTIVE', 'ENDED', 'TERMINATED'] as const;
export type LeaseStatus = (typeof LEASE_STATUSES)[number];

export const CHARGE_STATUSES = ['OPEN', 'PARTIAL', 'PAID', 'VOID'] as const;
export type ChargeStatus = (typeof CHARGE_STATUSES)[number];

export const UTILITY_BILLING_MODES = ['FIXED', 'VARIABLE', 'METERED'] as const;
export type UtilityBillingMode = (typeof UTILITY_BILLING_MODES)[number];

export const CHARGE_LINE_TYPES = ['BASE_RENT', 'UTILITY', 'SERVICE_FEE', 'LATE_FEE'] as const;
export type ChargeLineType = (typeof CHARGE_LINE_TYPES)[number];

export const LATE_FEE_DECISION_STATUSES = ['PENDING', 'APPLIED', 'SKIPPED'] as const;
export type LateFeeDecisionStatus = (typeof LATE_FEE_DECISION_STATUSES)[number];

export const LEDGER_ENTRY_TYPES = ['PAYMENT', 'REVERSAL', 'ADJUSTMENT'] as const;
export type LedgerEntryType = (typeof LEDGER_ENTRY_TYPES)[number];

export const PAYMENT_METHODS = ['CASH', 'BANK_TRANSFER', 'MOBILE_MONEY', 'CHECK'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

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
  phone: string;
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

export interface LeaseRecord {
  id: string;
  leaseNumber: string;
  roomId: string;
  roomNumber: string;
  buildingId: string;
  buildingName: string;
  tenantId: string;
  tenantName: string;
  tenantPhone: string;
  startDate: string;
  endDate: string;
  monthlyRentCents: number;
  depositCents: number;
  billingDay: number;
  vatEnabled: boolean;
  withholdingRateBps: number;
  utilities: LeaseUtilityConfigRecord[];
  status: LeaseStatus;
  notes: string | null;
  terminatedAt: string | null;
  terminationReason: string | null;
  totalChargedCents: number;
  totalPaidCents: number;
  balanceCents: number;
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
  periodMonth: string;
  dueDate: string;
  baseRentCents: number;
  utilitiesTotalCents: number;
  lateFeeCents: number;
  vatRateBps: number;
  vatCents: number;
  withholdingRateBps: number;
  withholdingCents: number;
  amountCents: number;
  paidCents: number;
  outstandingCents: number;
  status: ChargeStatus;
  lateFeeDecision: LateFeeDecisionStatus;
  lateFeeDecisionAt: string | null;
  lateFeeNote: string | null;
  lineItems: ChargeLineItemRecord[];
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
  chargeId: string | null;
  chargePeriodMonth: string | null;
  relatedEntryId: string | null;
  relatedEntryNumber: string | null;
  amountCents: number;
  paymentMethod: PaymentMethod;
  referenceNumber: string | null;
  paidAt: string;
  reason: string | null;
  recordedByUsername: string | null;
  isReversed: boolean;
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
  netOperatingCents: number;
  openChargeCount: number;
}

export interface CollectionSummaryRow {
  buildingId: string;
  buildingName: string;
  buildingCode: string;
  billedCents: number;
  collectedCents: number;
  outstandingCents: number;
  collectionRatePercent: number;
}

export interface OverdueBalanceRow {
  leaseId: string;
  leaseNumber: string;
  buildingName: string;
  roomNumber: string;
  tenantName: string;
  tenantPhone: string;
  overdueChargeCount: number;
  earliestDueDate: string;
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
}

export interface ExpenseStatementRow {
  category: string;
  expenseCount: number;
  totalAmountCents: number;
}

export interface TenantRosterRow {
  tenantId: string;
  fullName: string;
  phone: string;
  email: string | null;
  buildingName: string;
  roomNumber: string;
  leaseNumber: string;
  monthlyRentCents: number;
  balanceCents: number;
  leaseEndDate: string;
}

export interface ReportsOverview {
  generatedAt: string;
  month: string;
  collectionSummary: CollectionSummaryRow[];
  overdueBalances: OverdueBalanceRow[];
  occupancy: OccupancyReportRow[];
  expenseSummary: ExpenseStatementRow[];
  tenantRoster: TenantRosterRow[];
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
  exportPdfFromHtml: (options: {
    html: string;
    fileName: string;
    promptSave?: boolean;
  }) => Promise<{ filePath: string; sizeBytes: number } | null>;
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

export interface OverdueChargePromptRecord {
  chargeId: string;
  leaseId: string;
  leaseNumber: string;
  buildingId: string;
  buildingName: string;
  roomNumber: string;
  tenantName: string;
  tenantPhone: string;
  periodMonth: string;
  dueDate: string;
  daysOverdue: number;
  totalAmountCents: number;
  paidCents: number;
  outstandingCents: number;
  lateFeeCents: number;
  lateFeeDecision: LateFeeDecisionStatus;
}

export interface MonthlyBillingPreviewUtilityRow {
  leaseUtilityConfigId: string;
  name: string;
  lineType: ChargeLineType;
  billingMode: UtilityBillingMode;
  fixedAmountCents: number;
  unitLabel: string | null;
  unitRateCents: number;
  lastMeterReading: number | null;
}

export interface MonthlyBillingPreviewLeaseRow {
  leaseId: string;
  leaseNumber: string;
  roomNumber: string;
  tenantName: string;
  alreadyGenerated: boolean;
  baseRentCents: number;
  vatEnabled: boolean;
  vatRateBps: number;
  vatCents: number;
  withholdingRateBps: number;
  withholdingCents: number;
  utilities: MonthlyBillingPreviewUtilityRow[];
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
  pendingLateFeePrompts: OverdueChargePromptRecord[];
  recentPayments: PaymentEntryRecord[];
  recentExpenses: ExpenseRecord[];
}
