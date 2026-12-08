import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type {
  AppLanguage,
  AuthUserSummary,
  BatchPdfPayloadsResult,
  ExpenseListResult,
  ExpenseRecord,
  FinanceOverview,
  PaymentEntryListResult,
  PaymentEntryRecord,
  PdfTemplatePayload,
  RentChargeListResult,
  RentChargeRecord,
  UpcomingPaymentReminderRecord,
} from '@rent/shared-types';
import {
  batchInvoiceNoticesSchema,
  batchPaymentReceiptsSchema,
  chargesQuerySchema,
  createAdjustmentSchema,
  createChargeLineItemSchema,
  createExpenseSchema,
  expensesQuerySchema,
  financeOverviewQuerySchema,
  paymentsQuerySchema,
  recordDepositSchema,
  recordPaymentSchema,
  reversePaymentSchema,
  upcomingRemindersQuerySchema,
  updateChargeLineItemSchema,
  voidExpenseSchema,
} from '@rent/shared-validation';
import { createZodDto } from 'nestjs-zod';
import { RequestLocale } from '../../common/i18n/request-locale.decorator.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { FinanceService } from './finance.service.js';

class FinanceOverviewQueryDto extends createZodDto(financeOverviewQuerySchema) {}
class UpcomingRemindersQueryDto extends createZodDto(upcomingRemindersQuerySchema) {}
class ChargesQueryDto extends createZodDto(chargesQuerySchema) {}
class PaymentsQueryDto extends createZodDto(paymentsQuerySchema) {}
class ExpensesQueryDto extends createZodDto(expensesQuerySchema) {}
class BatchInvoiceNoticesDto extends createZodDto(batchInvoiceNoticesSchema) {}
class BatchPaymentReceiptsDto extends createZodDto(batchPaymentReceiptsSchema) {}
class CreateChargeLineItemDto extends createZodDto(createChargeLineItemSchema) {}
class UpdateChargeLineItemDto extends createZodDto(updateChargeLineItemSchema) {}
class RecordPaymentDto extends createZodDto(recordPaymentSchema) {}
class RecordDepositDto extends createZodDto(recordDepositSchema) {}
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
  listCharges(@Query() query: ChargesQueryDto): Promise<RentChargeListResult> {
    return this.financeService.listCharges(query);
  }

  @Post('charges/batch-invoice-html')
  @HttpCode(HttpStatus.OK)
  getBatchInvoicesHtml(
    @Body() body: BatchInvoiceNoticesDto,
    @RequestLocale() locale: AppLanguage,
  ): Promise<PdfTemplatePayload> {
    return this.financeService.getBatchInvoicesHtml(body.chargeIds, locale, body.context);
  }

  @Post('charges/batch-invoice-items')
  @HttpCode(HttpStatus.OK)
  getBatchInvoiceItems(
    @Body() body: BatchInvoiceNoticesDto,
    @RequestLocale() locale: AppLanguage,
  ): Promise<BatchPdfPayloadsResult> {
    return this.financeService.getBatchInvoiceItems(body.chargeIds, locale);
  }

  @Get('charges/:id')
  getChargeById(@Param('id') id: string): Promise<RentChargeRecord> {
    return this.financeService.getChargeById(id);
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

  @Patch('charges/:id/line-items/:itemId')
  @Roles('ADMIN', 'ACCOUNTANT')
  updateChargeLineItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: UpdateChargeLineItemDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<RentChargeRecord> {
    return this.financeService.updateChargeLineItem(id, itemId, body, user.id);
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

  @Get('upcoming-reminders')
  listUpcomingReminders(
    @Query() query: UpcomingRemindersQueryDto,
  ): Promise<UpcomingPaymentReminderRecord[]> {
    return this.financeService.listUpcomingPaymentReminders(query.buildingId, query.days);
  }

  @Get('charges/:id/invoice-html')
  getInvoiceHtml(
    @Param('id') id: string,
    @RequestLocale() locale: AppLanguage,
  ): Promise<PdfTemplatePayload> {
    return this.financeService.getInvoiceHtml(id, locale);
  }

  @Get('payments')
  listPayments(@Query() query: PaymentsQueryDto): Promise<PaymentEntryListResult> {
    return this.financeService.listPayments(query);
  }

  @Get('payments/:id')
  getPaymentById(@Param('id') id: string): Promise<PaymentEntryRecord> {
    return this.financeService.getPaymentById(id);
  }

  @Post('payments')
  recordPayment(
    @Body() body: RecordPaymentDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<PaymentEntryRecord> {
    return this.financeService.recordPayment(body, user.id);
  }

  @Post('deposits')
  recordDeposit(
    @Body() body: RecordDepositDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<PaymentEntryRecord> {
    return this.financeService.recordDeposit(body, user.id);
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

  @Post('payments/batch-receipt-html')
  @HttpCode(HttpStatus.OK)
  getBatchReceiptsHtml(
    @Body() body: BatchPaymentReceiptsDto,
    @RequestLocale() locale: AppLanguage,
  ): Promise<PdfTemplatePayload> {
    return this.financeService.getBatchReceiptsHtml(body.paymentIds, locale);
  }

  @Post('payments/batch-receipt-items')
  @HttpCode(HttpStatus.OK)
  getBatchReceiptItems(
    @Body() body: BatchPaymentReceiptsDto,
    @RequestLocale() locale: AppLanguage,
  ): Promise<BatchPdfPayloadsResult> {
    return this.financeService.getBatchReceiptItems(body.paymentIds, locale);
  }

  @Get('expenses')
  listExpenses(@Query() query: ExpensesQueryDto): Promise<ExpenseListResult> {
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
