import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import type {
  AppLanguage,
  AuthUserSummary,
  ExpenseRecord,
  FinanceOverview,
  MonthlyBillingPreviewLeaseRow,
  OverdueChargePromptRecord,
  PaginatedResult,
  PaymentEntryRecord,
  PdfTemplatePayload,
  RentChargeRecord,
} from '@rent/shared-types';
import {
  applyLateFeeSchema,
  createAdjustmentSchema,
  createChargeLineItemSchema,
  createExpenseSchema,
  financeOverviewQuerySchema,
  generateChargesSchema,
  ledgerQuerySchema,
  paginationQuerySchema,
  recordPaymentSchema,
  reversePaymentSchema,
  skipLateFeeSchema,
  voidExpenseSchema,
} from '@rent/shared-validation';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { RequestLocale } from '../../common/i18n/request-locale.decorator.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { FinanceService } from './finance.service.js';

const chargesPreviewQuerySchema = z.object({
  periodMonth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}$/, 'Period month must be YYYY-MM'),
  buildingId: z.string().trim().optional(),
});

class FinanceOverviewQueryDto extends createZodDto(financeOverviewQuerySchema) {}
class LedgerQueryDto extends createZodDto(ledgerQuerySchema) {}
class PaginationQueryDto extends createZodDto(paginationQuerySchema) {}
class ChargesPreviewQueryDto extends createZodDto(chargesPreviewQuerySchema) {}
class GenerateChargesDto extends createZodDto(generateChargesSchema) {}
class CreateChargeLineItemDto extends createZodDto(createChargeLineItemSchema) {}
class ApplyLateFeeDto extends createZodDto(applyLateFeeSchema) {}
class SkipLateFeeDto extends createZodDto(skipLateFeeSchema) {}
class RecordPaymentDto extends createZodDto(recordPaymentSchema) {}
class ReversePaymentDto extends createZodDto(reversePaymentSchema) {}
class CreateAdjustmentDto extends createZodDto(createAdjustmentSchema) {}
class CreateExpenseDto extends createZodDto(createExpenseSchema) {}
class VoidExpenseDto extends createZodDto(voidExpenseSchema) {}

@Controller('finance')
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('overview')
  getOverview(@Query() query: FinanceOverviewQueryDto): Promise<FinanceOverview> {
    return this.financeService.getOverview(query.buildingId);
  }

  @Get('charges')
  listCharges(@Query() query: LedgerQueryDto): Promise<PaginatedResult<RentChargeRecord>> {
    return this.financeService.listCharges(query);
  }

  @Get('charges/preview')
  previewMonthlyBilling(
    @Query() query: ChargesPreviewQueryDto,
  ): Promise<MonthlyBillingPreviewLeaseRow[]> {
    return this.financeService.previewMonthlyBilling(query.periodMonth, query.buildingId);
  }

  @Post('charges/generate')
  @HttpCode(HttpStatus.OK)
  generateCharges(
    @Body() body: GenerateChargesDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<{ createdCount: number; skippedCount: number }> {
    return this.financeService.generateCharges(body, user.id);
  }

  @Post('charges/:id/line-items')
  @Roles('ADMIN', 'ACCOUNTANT')
  addChargeLineItem(
    @Param('id') id: string,
    @Body() body: CreateChargeLineItemDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<RentChargeRecord> {
    return this.financeService.addChargeLineItem(id, body, user.id);
  }

  @Delete('charges/:id/line-items/:itemId')
  @Roles('ADMIN', 'ACCOUNTANT')
  removeChargeLineItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<RentChargeRecord> {
    return this.financeService.removeChargeLineItem(id, itemId, user.id);
  }

  @Get('overdue-prompts')
  listOverduePrompts(
    @Query() query: FinanceOverviewQueryDto,
  ): Promise<OverdueChargePromptRecord[]> {
    return this.financeService.listOverduePrompts(query.buildingId);
  }

  @Post('charges/:id/late-fee')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'ACCOUNTANT')
  applyLateFee(
    @Param('id') id: string,
    @Body() body: ApplyLateFeeDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<RentChargeRecord> {
    return this.financeService.applyLateFee(id, body, user.id);
  }

  @Post('charges/:id/late-fee/skip')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'ACCOUNTANT')
  skipLateFee(
    @Param('id') id: string,
    @Body() body: SkipLateFeeDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<RentChargeRecord> {
    return this.financeService.skipLateFee(id, body, user.id);
  }

  @Get('charges/:id/invoice-html')
  getInvoiceHtml(
    @Param('id') id: string,
    @RequestLocale() locale: AppLanguage,
  ): Promise<PdfTemplatePayload> {
    return this.financeService.getInvoiceHtml(id, locale);
  }

  @Get('payments')
  listPayments(@Query() query: LedgerQueryDto): Promise<PaginatedResult<PaymentEntryRecord>> {
    return this.financeService.listPayments(query);
  }

  @Post('payments')
  recordPayment(
    @Body() body: RecordPaymentDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<PaymentEntryRecord> {
    return this.financeService.recordPayment(body, user.id);
  }

  @Post('payments/:id/reverse')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'ACCOUNTANT')
  reversePayment(
    @Param('id') id: string,
    @Body() body: ReversePaymentDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<PaymentEntryRecord> {
    return this.financeService.reversePayment(id, body, user.id);
  }

  @Post('adjustments')
  @Roles('ADMIN', 'ACCOUNTANT')
  createAdjustment(
    @Body() body: CreateAdjustmentDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<PaymentEntryRecord> {
    return this.financeService.createAdjustment(body, user.id);
  }

  @Get('payments/:id/receipt-html')
  getReceiptHtml(
    @Param('id') id: string,
    @RequestLocale() locale: AppLanguage,
  ): Promise<PdfTemplatePayload> {
    return this.financeService.getReceiptHtml(id, locale);
  }

  @Get('expenses')
  listExpenses(@Query() query: PaginationQueryDto): Promise<PaginatedResult<ExpenseRecord>> {
    return this.financeService.listExpenses(query);
  }

  @Post('expenses')
  createExpense(
    @Body() body: CreateExpenseDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<ExpenseRecord> {
    return this.financeService.createExpense(body, user.id);
  }

  @Post('expenses/:id/void')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'ACCOUNTANT')
  voidExpense(
    @Param('id') id: string,
    @Body() body: VoidExpenseDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<ExpenseRecord> {
    return this.financeService.voidExpense(id, body, user.id);
  }
}
