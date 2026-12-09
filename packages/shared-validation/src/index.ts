import {
  ACCRUAL_CALENDAR_MODES,
  ACCRUAL_LITIGATION_SCOPES,
  ACCRUAL_SORT_KEYS,
  BATCH_NOTICE_CONTEXTS,
  CHARGE_FILTER_BUCKETS,
  CHARGE_LINE_TYPES,
  CHARGE_SORT_KEYS,
  CHARGE_STATUSES,
  CREATABLE_ROOM_STATUSES,
  EXPENSE_SORT_KEYS,
  EXPENSE_STATUS_FILTERS,
  LEASE_STATUSES,
  LEDGER_ENTRY_TYPES,
  MANAGEMENT_REPORT_KINDS,
  NOTIFICATION_CHANNELS,
  PAYMENT_METHODS,
  PAYMENT_SORT_KEYS,
  type PaymentMethod,
  ROOM_STATUSES,
  ROOM_TYPES,
  USER_ROLES,
  UTILITY_BILLING_MODES,
} from '@rent/shared-types';
import { z } from 'zod';

export const userRoleSchema = z.enum(USER_ROLES);
export const roomStatusSchema = z.enum(ROOM_STATUSES);
export const creatableRoomStatusSchema = z.enum(CREATABLE_ROOM_STATUSES);
export const roomTypeSchema = z.enum(ROOM_TYPES, {
  message: 'Please select a valid room type',
});
export const leaseStatusSchema = z.enum(LEASE_STATUSES);
export const paymentMethodSchema = z.enum(PAYMENT_METHODS);
export const notificationChannelSchema = z.enum(NOTIFICATION_CHANNELS);
export const utilityBillingModeSchema = z.enum(UTILITY_BILLING_MODES);
export const chargeLineTypeSchema = z.enum(CHARGE_LINE_TYPES);
export const extraChargeLineTypeSchema = z.enum(['UTILITY', 'SERVICE_FEE']);

const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters')
  .max(50, 'Username must be at most 50 characters')
  .regex(/^[a-zA-Z0-9._-]+$/, 'Username may only contain letters, numbers, ., _, and -');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long');

export const setupAdminSchema = z.object({
  username: usernameSchema,
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  password: passwordSchema,
});

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

export const createUserSchema = z.object({
  username: usernameSchema,
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  role: userRoleSchema,
  password: passwordSchema,
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  role: userRoleSchema.optional(),
  isActive: z.boolean().optional(),
});

export const resetUserPasswordSchema = z.object({
  newPassword: passwordSchema,
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  search: z.string().trim().optional(),
  buildingId: z.string().trim().optional(),
});

export const auditLogQuerySchema = paginationQuerySchema.extend({
  entityType: z.string().trim().optional(),
  action: z.string().trim().optional(),
});

export const createBuildingSchema = z.object({
  name: z.string().trim().min(2, 'Building name is required').max(120),
  code: z
    .string()
    .trim()
    .min(2, 'Building code is required')
    .max(20)
    .regex(/^[A-Za-z0-9_-]+$/, 'Code may only contain letters, numbers, -, and _'),
  address: z.string().trim().min(2, 'Address is required').max(250),
  totalFloors: z.coerce.number().int().min(0).max(100).default(1),
  defaultVatEnabled: z.boolean().default(false),
  defaultWithholdingRatePercent: z.coerce.number().min(0).max(50).default(0),
  notes: z.string().trim().max(500).optional(),
});

export const updateBuildingSchema = createBuildingSchema.partial();

export const createUtilityTemplateSchema = z.object({
  name: z.string().trim().min(2, 'Utility name is required').max(100),
  lineType: extraChargeLineTypeSchema.default('UTILITY'),
  billingMode: utilityBillingModeSchema.default('FIXED'),
  defaultAmount: z.coerce.number().min(0).default(0),
  unitLabel: z.string().trim().max(30).optional(),
  unitRate: z.coerce.number().min(0).default(0),
  isActive: z.boolean().default(true),
  applyToActiveLeases: z.boolean().default(false),
});

export const updateUtilityTemplateSchema = z.object({
  name: z.string().trim().min(2, 'Utility name is required').max(100).optional(),
  lineType: extraChargeLineTypeSchema.optional(),
  billingMode: utilityBillingModeSchema.optional(),
  defaultAmount: z.coerce.number().min(0).optional(),
  unitLabel: z.string().trim().max(30).optional(),
  unitRate: z.coerce.number().min(0).optional(),
  isActive: z.boolean().optional(),
  applyToActiveLeases: z.boolean().optional(),
});

const ROOM_FORMAT_ERROR = 'Room number must match floor format (e.g. 001, 101, 1001, B101)';

function parseStrictRoomNumber(raw: string): { floor: number; unitNumber: number } | null {
  const normalized = raw.trim().toUpperCase();
  const basement = /^B([1-5])(0[1-9]|[1-9]\d)$/.exec(normalized);
  if (basement) {
    return { floor: -Number(basement[1]), unitNumber: Number(basement[2]) };
  }
  const ground = /^0(0[1-9]|[1-9]\d)$/.exec(normalized);
  if (ground) {
    return { floor: 0, unitNumber: Number(ground[1]) };
  }
  const upper = /^([1-9]\d{0,2})(0[1-9]|[1-9]\d)$/.exec(normalized);
  if (upper) {
    const floor = Number(upper[1]);
    if (floor >= 1 && floor <= 100) {
      return { floor, unitNumber: Number(upper[2]) };
    }
  }
  return null;
}

const roomEditableFields = {
  roomNumber: z
    .string()
    .trim()
    .min(1, 'Room number is required')
    .max(40)
    .transform((value) => value.toUpperCase()),
  floor: z.coerce
    .number()
    .int()
    .min(-5, 'Floor must be between -5 and 100')
    .max(100, 'Floor must be between -5 and 100'),
  roomType: roomTypeSchema,
  sizeSqm: z.preprocess(
    (value) => (value === '' || value === undefined ? null : value),
    z.coerce
      .number()
      .positive('Room size must be greater than 0')
      .max(100000, 'Room size is too large')
      .nullable(),
  ),
  monthlyRate: z.coerce.number().positive('Monthly rate must be greater than 0'),
  status: roomStatusSchema,
  notes: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    z.string().trim().max(1000).nullable(),
  ),
};

const roomFormBaseShape = {
  buildingId: z.string().trim().min(1, 'Building is required'),
  roomNumber: roomEditableFields.roomNumber,
  floor: roomEditableFields.floor.default(1),
  roomType: roomEditableFields.roomType.default('Office'),
  sizeSqm: roomEditableFields.sizeSqm.optional(),
  monthlyRate: roomEditableFields.monthlyRate,
  notes: roomEditableFields.notes.optional(),
};

function refineRoomNumberFloor(data: { roomNumber: string; floor: number }, ctx: z.RefinementCtx) {
  const parsed = parseStrictRoomNumber(data.roomNumber);
  if (!parsed || parsed.floor !== data.floor) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['roomNumber'],
      message: ROOM_FORMAT_ERROR,
    });
  }
}

export const createRoomSchema = z
  .object({
    ...roomFormBaseShape,
    status: creatableRoomStatusSchema.default('VACANT'),
  })
  .superRefine(refineRoomNumberFloor);

export const editRoomFormSchema = z
  .object({
    ...roomFormBaseShape,
    status: roomStatusSchema.default('VACANT'),
  })
  .superRefine(refineRoomNumberFloor);

export const updateRoomSchema = z
  .object(roomEditableFields)
  .partial()
  .superRefine((data, ctx) => {
    if (data.roomNumber !== undefined) {
      const parsed = parseStrictRoomNumber(data.roomNumber);
      if (!parsed || (data.floor !== undefined && parsed.floor !== data.floor)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['roomNumber'],
          message: ROOM_FORMAT_ERROR,
        });
      }
    }
  });

export const roomQuerySchema = paginationQuerySchema.extend({
  buildingId: z.string().trim().optional(),
  status: roomStatusSchema.optional(),
});

function optionalNullableString(maxLength: number) {
  return z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    z.string().trim().max(maxLength).nullable().optional(),
  );
}

export const createTenantSchema = z.object({
  buildingId: z.string().trim().min(1, 'Building is required'),
  fullName: z.string().trim().min(2, 'Tenant full name is required').max(140),
  amharicName: optionalNullableString(140),
  brandName: optionalNullableString(140),
  tinNumber: z.string().trim().min(1, 'TIN number is required').max(30),
  contactPerson: optionalNullableString(120),
  phone: z.string().trim().min(5, 'Phone number is required').max(40),
  secondaryPhone: optionalNullableString(40),
  email: z.string().trim().email('Invalid email').or(z.literal('')).optional(),
  idNumber: optionalNullableString(80),
  emergencyContact: optionalNullableString(140),
  notes: optionalNullableString(500),
});

export const updateTenantSchema = createTenantSchema.partial().omit({ buildingId: true }).extend({
  isActive: z.boolean().optional(),
});

export const uploadTenantDocumentSchema = z.object({
  fileName: z.string().trim().min(1, 'File name is required').max(200),
  base64Data: z.string().min(1, 'File content is required'),
});

export const leaseUtilityItemSchema = z.object({
  utilityTemplateId: z.string().trim().optional(),
  name: z.string().trim().min(2, 'Utility name is required').max(100),
  lineType: extraChargeLineTypeSchema.default('UTILITY'),
  billingMode: utilityBillingModeSchema.default('FIXED'),
  fixedAmount: z.coerce.number().min(0).default(0),
  unitLabel: z.string().trim().max(30).optional(),
  unitRate: z.coerce.number().min(0).default(0),
  lastMeterReading: z.coerce.number().min(0).optional(),
  isEnabled: z.boolean().default(true),
});

export const createLeaseSchema = z
  .object({
    roomId: z.string().trim().min(1, 'Room is required'),
    tenantId: z.string().trim().min(1, 'Tenant is required'),
    startDate: z.string().trim().min(4, 'Start date is required'),
    endDate: z.string().trim().min(4, 'End date is required'),
    monthlyRent: z.coerce.number().positive('Monthly rent must be positive').optional(),
    deposit: z.coerce.number().min(0).default(0),
    billingDay: z.coerce
      .number()
      .int()
      .min(1, 'Billing day must be between 1 and 31')
      .max(31, 'Billing day must be between 1 and 31')
      .default(1),
    paymentFrequencyMonths: z.coerce
      .number()
      .int()
      .min(1, 'Payment cycle must be between 1 and 60 months')
      .max(60, 'Payment cycle must be between 1 and 60 months')
      .default(1),
    vatEnabled: z.boolean().default(false),
    withholdingRatePercent: z.coerce.number().min(0).max(50).default(0),
    utilities: z.array(leaseUtilityItemSchema).optional(),
    notes: z.string().trim().max(500).optional(),
    markFirstInvoicePaid: z.boolean().default(false),
    initialPaymentMethod: paymentMethodSchema.default('CASH'),
    initialBankName: optionalNullableString(120),
    initialChequeNumber: optionalNullableString(80),
    initialPaymentReference: optionalNullableString(120),
    initialDepositDate: optionalNullableString(40),
  })
  .superRefine((data, ctx) => {
    if (!data.markFirstInvoicePaid) return;
    validatePaymentSettlementFields(
      {
        paymentMethod: data.initialPaymentMethod,
        bankName: data.initialBankName,
        chequeNumber: data.initialChequeNumber,
        referenceNumber: data.initialPaymentReference,
        depositDate: data.initialDepositDate,
      },
      ctx,
      {
        bankName: 'initialBankName',
        chequeNumber: 'initialChequeNumber',
        referenceNumber: 'initialPaymentReference',
        depositDate: 'initialDepositDate',
      },
    );
  });

export const updateLeaseBillingSchema = z.object({
  vatEnabled: z.boolean(),
  withholdingRatePercent: z.coerce.number().min(0).max(50).default(0),
  utilities: z.array(leaseUtilityItemSchema),
});

export const renewLeaseSchema = z.object({
  newEndDate: z.string().trim().min(4, 'New end date is required'),
  newMonthlyRent: z.coerce.number().positive().optional(),
  newPaymentFrequencyMonths: z.coerce
    .number()
    .int()
    .min(1, 'Payment cycle must be between 1 and 60 months')
    .max(60, 'Payment cycle must be between 1 and 60 months')
    .optional(),
  notes: z.string().trim().max(500).optional(),
});

export const terminateLeaseSchema = z.object({
  reason: z.string().trim().min(2, 'Termination reason is required').max(300),
  terminatedAt: z.string().trim().optional(),
});

export const updateLeaseLitigationSchema = z.object({
  isUnderLitigation: z.boolean(),
  litigationSince: optionalNullableString(40),
  litigationNotes: optionalNullableString(500),
});

export const leaseQuerySchema = paginationQuerySchema.extend({
  status: leaseStatusSchema.optional(),
  buildingId: z.string().trim().optional(),
});

export const createChargeLineItemSchema = z.object({
  label: z.string().trim().min(2, 'Line description is required').max(120),
  lineType: extraChargeLineTypeSchema.default('UTILITY'),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  previousReading: z.coerce.number().min(0).optional(),
  currentReading: z.coerce.number().min(0).optional(),
  unitRate: z.coerce.number().min(0).optional(),
  notes: z.string().trim().max(300).optional(),
});

export const updateChargeLineItemSchema = z.object({
  label: z.string().trim().min(2, 'Line description is required').max(120),
  lineType: extraChargeLineTypeSchema.default('UTILITY'),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  notes: optionalNullableString(300),
});

export const financeOverviewQuerySchema = z.object({
  buildingId: z.string().trim().optional(),
});

export const upcomingRemindersQuerySchema = z.object({
  buildingId: z.string().trim().optional(),
  days: z.coerce.number().int().min(1).max(30).default(10),
});

function validatePaymentSettlementFields(
  values: {
    paymentMethod: PaymentMethod;
    bankName?: string | null;
    chequeNumber?: string | null;
    referenceNumber?: string | null;
    depositDate?: string | null;
  },
  ctx: z.RefinementCtx,
  paths: {
    bankName: string;
    chequeNumber: string;
    referenceNumber: string;
    depositDate: string;
  },
): void {
  const hasText = (v: string | null | undefined) => Boolean(v && v.trim().length > 0);
  if (values.paymentMethod === 'BANK_TRANSFER') {
    if (!hasText(values.bankName)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [paths.bankName],
        message: 'Bank name is required',
      });
    }
    if (!hasText(values.referenceNumber)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [paths.referenceNumber],
        message: 'Payment reference is required',
      });
    }
  } else if (values.paymentMethod === 'CHECK') {
    if (!hasText(values.bankName)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [paths.bankName],
        message: 'Bank name is required',
      });
    }
    if (!hasText(values.chequeNumber)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [paths.chequeNumber],
        message: 'Cheque number is required',
      });
    }
    if (!hasText(values.referenceNumber)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [paths.referenceNumber],
        message: 'Payment reference is required',
      });
    }
    if (!hasText(values.depositDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [paths.depositDate],
        message: 'Deposit date is required',
      });
    }
  } else if (values.paymentMethod === 'MOBILE_MONEY') {
    if (!hasText(values.referenceNumber)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [paths.referenceNumber],
        message: 'Transaction reference is required',
      });
    }
    if (!hasText(values.bankName)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [paths.bankName],
        message: 'Provider or bank name is required',
      });
    }
  } else if (values.paymentMethod === 'CASH') {
    if (!hasText(values.referenceNumber)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [paths.referenceNumber],
        message: 'Payment reference is required',
      });
    }
  }
}

export const recordPaymentSchema = z
  .object({
    leaseId: z.string().trim().min(1, 'Lease is required'),
    chargeId: z.string().trim().min(1, 'Invoice is required'),
    amount: z.coerce.number().positive('Payment amount must be greater than 0'),
    paymentMethod: paymentMethodSchema.default('CASH'),
    bankName: optionalNullableString(120),
    chequeNumber: optionalNullableString(80),
    referenceNumber: optionalNullableString(100),
    paidAt: z.string().trim().min(4, 'Paid date is required'),
    depositDate: optionalNullableString(40),
    reason: optionalNullableString(300),
  })
  .superRefine((data, ctx) =>
    validatePaymentSettlementFields(data, ctx, {
      bankName: 'bankName',
      chequeNumber: 'chequeNumber',
      referenceNumber: 'referenceNumber',
      depositDate: 'depositDate',
    }),
  );

export const recordDepositSchema = z
  .object({
    leaseId: z.string().trim().min(1, 'Lease is required'),
    amount: z.coerce.number().positive('Deposit amount must be greater than 0'),
    paymentMethod: paymentMethodSchema.default('BANK_TRANSFER'),
    bankName: optionalNullableString(120),
    chequeNumber: optionalNullableString(80),
    referenceNumber: optionalNullableString(100),
    paidAt: z.string().trim().min(4, 'Paid date is required'),
    depositDate: optionalNullableString(40),
    reason: optionalNullableString(240),
  })
  .superRefine((data, ctx) =>
    validatePaymentSettlementFields(data, ctx, {
      bankName: 'bankName',
      chequeNumber: 'chequeNumber',
      referenceNumber: 'referenceNumber',
      depositDate: 'depositDate',
    }),
  );

export const reversePaymentSchema = z.object({
  reason: z.string().trim().min(3, 'Reversal reason is required').max(300),
});

export const createAdjustmentSchema = z.object({
  leaseId: z.string().trim().min(1, 'Lease is required'),
  chargeId: z.string().trim().optional(),
  amount: z.coerce.number().refine((val) => val !== 0, 'Adjustment amount cannot be zero'),
  reason: z.string().trim().min(3, 'Adjustment reason is required').max(300),
});

export const createExpenseSchema = z.object({
  buildingId: z.string().trim().optional(),
  title: z.string().trim().min(2, 'Expense title is required').max(140),
  category: z.string().trim().min(2, 'Category is required').max(80),
  amount: z.coerce.number().positive('Expense amount must be positive'),
  expenseDate: z.string().trim().min(4, 'Expense date is required'),
  vendor: z.string().trim().max(120).optional(),
  receiptRef: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const voidExpenseSchema = z.object({
  reason: z.string().trim().min(3, 'Void reason is required').max(300),
});

export const ledgerQuerySchema = paginationQuerySchema.extend({
  leaseId: z.string().trim().optional(),
});

export const chargesQuerySchema = paginationQuerySchema.extend({
  leaseId: z.string().trim().optional(),
  bucket: z.enum(CHARGE_FILTER_BUCKETS).default('all'),
  status: z.enum(CHARGE_STATUSES).optional(),
  dueSoonDays: z.coerce.number().int().min(1).max(60).default(10),
  periodMonth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}$/, 'Period month must be YYYY-MM')
    .optional(),
  dueFrom: z.string().trim().optional(),
  dueTo: z.string().trim().optional(),
  sortBy: z.enum(CHARGE_SORT_KEYS).default('priority'),
});

export const paymentsQuerySchema = paginationQuerySchema.extend({
  leaseId: z.string().trim().optional(),
  chargeId: z.string().trim().optional(),
  entryType: z.enum(LEDGER_ENTRY_TYPES).optional(),
  paymentMethod: paymentMethodSchema.optional(),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  sortBy: z.enum(PAYMENT_SORT_KEYS).default('paidAtDesc'),
});

export const expensesQuerySchema = paginationQuerySchema.extend({
  category: z.string().trim().optional(),
  status: z.enum(EXPENSE_STATUS_FILTERS).default('all'),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  sortBy: z.enum(EXPENSE_SORT_KEYS).default('expenseDateDesc'),
});

export const batchInvoiceNoticesSchema = z.object({
  chargeIds: z.array(z.string().trim().min(1)).min(1).max(100),
  context: z.enum(BATCH_NOTICE_CONTEXTS).optional(),
});

export const batchPaymentReceiptsSchema = z.object({
  paymentIds: z.array(z.string().trim().min(1)).min(1).max(100),
});

export const batchLeaseDocumentsSchema = z.object({
  leaseIds: z.array(z.string().trim().min(1)).min(1).max(100),
});

function booleanParam(defaultValue: boolean) {
  return z.preprocess((val) => {
    if (val === undefined || val === null || val === '') {
      return defaultValue;
    }
    if (typeof val === 'boolean') {
      return val;
    }
    if (typeof val === 'string') {
      const lowered = val.trim().toLowerCase();
      if (lowered === 'true' || lowered === '1') return true;
      if (lowered === 'false' || lowered === '0') return false;
    }
    return val;
  }, z.boolean());
}

export const reportFilterSchema = z.object({
  allTime: booleanParam(false),
  month: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  fromMonth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  toMonth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  buildingId: z.string().trim().optional(),
  floor: z.coerce.number().int().min(-5).max(100).optional(),
  roomId: z.string().trim().optional(),
  tenantId: z.string().trim().optional(),
  leaseId: z.string().trim().optional(),
  utilityName: z.string().trim().max(100).optional(),
  leaseStatus: z.enum(['ACTIVE', 'ENDED', 'TERMINATED']).optional(),
});

export const reportKindSchema = z.enum([
  'collection-summary',
  'utility-usage',
  'invoice-tax-detail',
  'building-occupancy',
  'account-statement',
  'overdue-balances',
  'expense-statement',
  'tenant-roster',
]);

export const exportDomainReportSchema = reportFilterSchema.extend({
  kind: reportKindSchema,
});

export const managementReportKindSchema = z.enum(MANAGEMENT_REPORT_KINDS);

export const managementReportFilterSchema = z.object({
  buildingId: z.string().trim().optional(),
  asOfDate: z.string().trim().optional(),
  fromDate: z.string().trim().optional(),
  toDate: z.string().trim().optional(),
  expectedMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  bankName: z.string().trim().optional(),
  uncollectedStatus: z.enum(['all', 'unpaid', 'litigation']).default('all'),
  expectedStatus: z.enum(['all', 'pending', 'collected']).default('all'),
});

export const exportManagementReportSchema = managementReportFilterSchema.extend({
  kind: managementReportKindSchema,
});

export const detailedAccrualFilterSchema = z.object({
  asOfDate: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z.string().trim().optional(),
  ),
  buildingId: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z.string().trim().optional(),
  ),
  floor: z.preprocess(
    (val) => (val === '' || val === undefined || val === null ? undefined : val),
    z.coerce.number().int().min(-5).max(100).optional(),
  ),
  litigationScope: z.enum(ACCRUAL_LITIGATION_SCOPES).default('all'),
  minDaysOverdue: z.preprocess(
    (val) => (val === '' || val === undefined || val === null ? 0 : val),
    z.coerce.number().int().min(0).max(10000),
  ),
  includeServiceChargeInAccrual: booleanParam(false),
  capAccrualAtUnpaidTotal: booleanParam(true),
  calendarMode: z.enum(ACCRUAL_CALENDAR_MODES).default('ec'),
  sortBy: z.enum(ACCRUAL_SORT_KEYS).default('daysOverdueDesc'),
});

export const leaseDocumentSchema = z.object({
  leaseId: z.string().trim().min(1, 'Lease ID is required'),
});

export const createBackupSchema = z.object({
  targetDirectory: z.string().trim().optional(),
});

export const restoreBackupSchema = z.object({
  sourcePath: z.string().trim().min(1, 'Backup file path is required'),
});

export const sendNotificationPreviewSchema = z.object({
  channel: notificationChannelSchema,
  recipient: z.string().trim().min(2).max(160),
  subject: z.string().trim().min(2).max(160),
  message: z.string().trim().min(2).max(1000),
  relatedEntity: z.string().trim().max(120).optional(),
});

export type SetupAdminInput = z.infer<typeof setupAdminSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type ResetUserPasswordInput = z.infer<typeof resetUserPasswordSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
export type CreateBuildingInput = z.infer<typeof createBuildingSchema>;
export type UpdateBuildingInput = z.infer<typeof updateBuildingSchema>;
export type CreateUtilityTemplateInput = z.infer<typeof createUtilityTemplateSchema>;
export type UpdateUtilityTemplateInput = z.infer<typeof updateUtilityTemplateSchema>;
export type LeaseUtilityItemInput = z.infer<typeof leaseUtilityItemSchema>;
export type UpdateLeaseBillingInput = z.infer<typeof updateLeaseBillingSchema>;
export type CreateChargeLineItemInput = z.infer<typeof createChargeLineItemSchema>;
export type UpdateChargeLineItemInput = z.infer<typeof updateChargeLineItemSchema>;
export type UpcomingRemindersQuery = z.infer<typeof upcomingRemindersQuerySchema>;
export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;
export type RoomQuery = z.infer<typeof roomQuerySchema>;
export type CreateTenantInput = z.infer<typeof createTenantSchema>;
export type UpdateTenantInput = z.infer<typeof updateTenantSchema>;
export type UploadTenantDocumentInput = z.infer<typeof uploadTenantDocumentSchema>;
export type CreateLeaseInput = z.infer<typeof createLeaseSchema>;
export type RenewLeaseInput = z.infer<typeof renewLeaseSchema>;
export type TerminateLeaseInput = z.infer<typeof terminateLeaseSchema>;
export type UpdateLeaseLitigationInput = z.infer<typeof updateLeaseLitigationSchema>;
export type LeaseQuery = z.infer<typeof leaseQuerySchema>;
export type FinanceOverviewQuery = z.infer<typeof financeOverviewQuerySchema>;
export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
export type RecordDepositInput = z.infer<typeof recordDepositSchema>;
export type ReversePaymentInput = z.infer<typeof reversePaymentSchema>;
export type CreateAdjustmentInput = z.infer<typeof createAdjustmentSchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type VoidExpenseInput = z.infer<typeof voidExpenseSchema>;
export type LedgerQuery = z.infer<typeof ledgerQuerySchema>;
export type ChargesQuery = z.infer<typeof chargesQuerySchema>;
export type PaymentsQuery = z.infer<typeof paymentsQuerySchema>;
export type ExpensesQuery = z.infer<typeof expensesQuerySchema>;
export type BatchInvoiceNoticesInput = z.infer<typeof batchInvoiceNoticesSchema>;
export type BatchPaymentReceiptsInput = z.infer<typeof batchPaymentReceiptsSchema>;
export type BatchLeaseDocumentsInput = z.infer<typeof batchLeaseDocumentsSchema>;
export type ReportFilterInput = z.infer<typeof reportFilterSchema>;
export type ReportKind = z.infer<typeof reportKindSchema>;
export type ExportDomainReportInput = z.infer<typeof exportDomainReportSchema>;
export type ManagementReportFilterInput = z.infer<typeof managementReportFilterSchema>;
export type ExportManagementReportInput = z.infer<typeof exportManagementReportSchema>;
export type DetailedAccrualFilterInput = z.infer<typeof detailedAccrualFilterSchema>;
export type LeaseDocumentInput = z.infer<typeof leaseDocumentSchema>;
export type CreateBackupInput = z.infer<typeof createBackupSchema>;
export type RestoreBackupInput = z.infer<typeof restoreBackupSchema>;
export type SendNotificationPreviewInput = z.infer<typeof sendNotificationPreviewSchema>;
