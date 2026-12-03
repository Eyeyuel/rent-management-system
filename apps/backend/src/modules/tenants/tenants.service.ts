import { mkdir, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PaginatedResult, TenantDocumentRecord, TenantRecord } from '@rent/shared-types';
import type {
  CreateTenantInput,
  PaginationQuery,
  UpdateTenantInput,
  UploadTenantDocumentInput,
} from '@rent/shared-validation';
import { fileTypeFromBuffer } from 'file-type';
import { getBackendConfig } from '../../config/env.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const BLOCKED_ATTACHMENT_EXTENSION_RE =
  /\.(exe|dll|bat|cmd|ps1|sh|msi|vbs|js|mjs|cjs|htm|html|svg|jar|appimage|com|scr)$/i;
const ALLOWED_BINARY_ATTACHMENT_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);
const ALLOWED_PLAIN_TEXT_EXTENSIONS = new Set(['.txt', '.csv']);

function sanitizeAttachmentName(fileName: string): string {
  const base = path.basename(fileName.trim() || 'attachment');
  return base.replaceAll(/[^a-zA-Z0-9._-]/g, '-');
}

async function resolveVerifiedAttachmentMime(buffer: Buffer, safeName: string): Promise<string> {
  if (BLOCKED_ATTACHMENT_EXTENSION_RE.test(safeName)) {
    throw new BadRequestException('Executable or script attachments are not allowed');
  }

  const detected = await fileTypeFromBuffer(new Uint8Array(buffer));
  if (detected) {
    if (!ALLOWED_BINARY_ATTACHMENT_MIMES.has(detected.mime)) {
      throw new BadRequestException(`Unsupported attachment file type: ${detected.mime}`);
    }
    return detected.mime;
  }

  const ext = path.extname(safeName).toLowerCase();
  if (!ALLOWED_PLAIN_TEXT_EXTENSIONS.has(ext) || buffer.includes(0)) {
    throw new BadRequestException(
      'Unsupported attachment format. Allowed: PDF, PNG, JPG, WEBP, DOCX, XLSX, TXT, or CSV.',
    );
  }

  const textSample = buffer.subarray(0, 8192).toString('utf8');
  if (/<(?:script|iframe|object|embed|svg)\b/i.test(textSample)) {
    throw new BadRequestException('Executable or embedded script content is not allowed');
  }

  return ext === '.csv' ? 'text/csv' : 'text/plain';
}

@Injectable()
export class TenantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private resolveDocumentsRoot(): string {
    const config = getBackendConfig();
    if (config.userDataPath) {
      return path.join(config.userDataPath, 'documents', 'tenants');
    }
    return path.join(os.tmpdir(), 'rent-management-documents', 'tenants');
  }

  private toTenantRecord(t: {
    id: string;
    buildingId: string;
    building: { name: string };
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
    leases?: Array<{ id: string }>;
    documents?: Array<{ id: string }>;
    createdAt: Date;
    updatedAt: Date;
  }): TenantRecord {
    return {
      id: t.id,
      buildingId: t.buildingId,
      buildingName: t.building.name,
      fullName: t.fullName,
      amharicName: t.amharicName,
      brandName: t.brandName,
      tinNumber: t.tinNumber,
      contactPerson: t.contactPerson,
      phone: t.phone,
      secondaryPhone: t.secondaryPhone,
      email: t.email,
      idNumber: t.idNumber,
      emergencyContact: t.emergencyContact,
      notes: t.notes,
      isActive: t.isActive,
      activeLeaseCount: t.leases?.length ?? 0,
      documentCount: t.documents?.length ?? 0,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    };
  }

  async listTenants(query: PaginationQuery): Promise<PaginatedResult<TenantRecord>> {
    const where: {
      deletedAt: null;
      buildingId?: string;
      OR?: Array<Record<string, unknown>>;
    } = { deletedAt: null };

    if (query.buildingId) {
      where.buildingId = query.buildingId;
    }

    if (query.search) {
      where.OR = [
        { fullName: { contains: query.search } },
        { amharicName: { contains: query.search } },
        { brandName: { contains: query.search } },
        { tinNumber: { contains: query.search } },
        { contactPerson: { contains: query.search } },
        { phone: { contains: query.search } },
        { secondaryPhone: { contains: query.search } },
        { email: { contains: query.search } },
        { idNumber: { contains: query.search } },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;
    const [rows, total] = await Promise.all([
      this.prisma.tenant.findMany({
        where,
        include: {
          building: { select: { name: true } },
          leases: { where: { status: 'ACTIVE', deletedAt: null }, select: { id: true } },
          documents: { select: { id: true } },
        },
        orderBy: [{ fullName: 'asc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.tenant.count({ where }),
    ]);

    return {
      items: rows.map((t) => this.toTenantRecord(t)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async createTenant(input: CreateTenantInput, actorId: string): Promise<TenantRecord> {
    const building = await this.prisma.building.findFirst({
      where: { id: input.buildingId, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!building) {
      throw new NotFoundException('Building not found');
    }

    const roomCount = await this.prisma.room.count({
      where: { buildingId: input.buildingId, deletedAt: null },
    });
    if (roomCount === 0) {
      throw new BadRequestException(
        'Cannot register a tenant until the building has at least one room',
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          buildingId: input.buildingId,
          fullName: input.fullName,
          amharicName: input.amharicName ?? null,
          brandName: input.brandName ?? null,
          tinNumber: input.tinNumber ?? null,
          contactPerson: input.contactPerson ?? null,
          phone: input.phone,
          secondaryPhone: input.secondaryPhone ?? null,
          email: input.email ? input.email : null,
          idNumber: input.idNumber ?? null,
          emergencyContact: input.emergencyContact ?? null,
          notes: input.notes ?? null,
          isActive: true,
        },
        include: {
          building: { select: { name: true } },
        },
      });
      await this.auditService.record(
        {
          action: 'TENANT_CREATE',
          entityType: 'Tenant',
          entityId: tenant.id,
          performedByUserId: actorId,
          metadata: {
            buildingId: tenant.buildingId,
            fullName: tenant.fullName,
            brandName: tenant.brandName,
            tinNumber: tenant.tinNumber,
            phone: tenant.phone,
          },
        },
        tx,
      );
      return tenant;
    });

    return this.toTenantRecord(created);
  }

  async updateTenant(id: string, input: UpdateTenantInput, actorId: string): Promise<TenantRecord> {
    const existing = await this.prisma.tenant.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Tenant not found');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.update({
        where: { id },
        data: {
          fullName: input.fullName,
          amharicName: input.amharicName,
          brandName: input.brandName,
          tinNumber: input.tinNumber,
          contactPerson: input.contactPerson,
          phone: input.phone,
          secondaryPhone: input.secondaryPhone,
          email: input.email === undefined ? undefined : input.email || null,
          idNumber: input.idNumber,
          emergencyContact: input.emergencyContact,
          notes: input.notes,
          isActive: input.isActive,
        },
        include: {
          building: { select: { name: true } },
          leases: { where: { status: 'ACTIVE', deletedAt: null }, select: { id: true } },
          documents: { select: { id: true } },
        },
      });
      await this.auditService.record(
        {
          action: 'TENANT_UPDATE',
          entityType: 'Tenant',
          entityId: id,
          performedByUserId: actorId,
          metadata: { fullName: tenant.fullName, isActive: tenant.isActive },
        },
        tx,
      );
      return tenant;
    });

    return this.toTenantRecord(updated);
  }

  async archiveTenant(id: string, actorId: string): Promise<{ archived: true }> {
    const existing = await this.prisma.tenant.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Tenant not found');
    }

    const activeLeases = await this.prisma.lease.count({
      where: { tenantId: id, status: 'ACTIVE', deletedAt: null },
    });
    if (activeLeases > 0) {
      throw new ConflictException('Cannot archive a tenant with an active lease');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.tenant.update({
        where: { id },
        data: { deletedAt: new Date(), isActive: false },
      });
      await this.auditService.record(
        {
          action: 'TENANT_ARCHIVE',
          entityType: 'Tenant',
          entityId: id,
          performedByUserId: actorId,
          metadata: { fullName: existing.fullName },
        },
        tx,
      );
    });

    return { archived: true };
  }

  async listDocuments(tenantId: string): Promise<TenantDocumentRecord[]> {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      select: { id: true },
    });
    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    const docs = await this.prisma.tenantDocument.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });

    return docs.map((d) => ({
      id: d.id,
      tenantId: d.tenantId,
      fileName: d.fileName,
      storedPath: d.storedPath,
      mimeType: d.mimeType,
      sizeBytes: d.sizeBytes,
      createdAt: d.createdAt.toISOString(),
    }));
  }

  async uploadDocument(
    tenantId: string,
    input: UploadTenantDocumentInput,
    actorId: string,
  ): Promise<TenantDocumentRecord> {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
    });
    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    const payloadBase64 = input.base64Data.includes(',')
      ? (input.base64Data.split(',')[1] ?? '')
      : input.base64Data;
    const buffer = Buffer.from(payloadBase64, 'base64');
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_ATTACHMENT_BYTES) {
      throw new BadRequestException('Attachment must be non-empty and at most 10 MB');
    }

    const tenantDir = path.join(this.resolveDocumentsRoot(), tenantId);
    await mkdir(tenantDir, { recursive: true });
    const safeName = sanitizeAttachmentName(input.fileName);
    const mimeType = await resolveVerifiedAttachmentMime(buffer, safeName);
    const stampedName = `${Date.now()}-${safeName}`;
    const storedPath = path.join(tenantDir, stampedName);
    await writeFile(storedPath, buffer);

    const record = await this.prisma.$transaction(async (tx) => {
      const doc = await tx.tenantDocument.create({
        data: {
          tenantId,
          fileName: safeName,
          storedPath,
          mimeType,
          sizeBytes: buffer.byteLength,
          uploadedByUserId: actorId,
        },
      });
      await this.auditService.record(
        {
          action: 'TENANT_DOCUMENT_UPLOAD',
          entityType: 'TenantDocument',
          entityId: doc.id,
          performedByUserId: actorId,
          metadata: { tenantId, fileName: safeName, mimeType, sizeBytes: buffer.byteLength },
        },
        tx,
      );
      return doc;
    });

    return {
      id: record.id,
      tenantId: record.tenantId,
      fileName: record.fileName,
      storedPath: record.storedPath,
      mimeType: record.mimeType,
      sizeBytes: record.sizeBytes,
      createdAt: record.createdAt.toISOString(),
    };
  }

  async deleteDocument(
    tenantId: string,
    documentId: string,
    actorId: string,
  ): Promise<{ deleted: true }> {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      select: { id: true },
    });
    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    const doc = await this.prisma.tenantDocument.findFirst({
      where: { id: documentId, tenantId },
    });
    if (!doc) {
      throw new NotFoundException('Document not found');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.tenantDocument.delete({ where: { id: documentId } });
      await this.auditService.record(
        {
          action: 'TENANT_DOCUMENT_DELETE',
          entityType: 'TenantDocument',
          entityId: documentId,
          performedByUserId: actorId,
          metadata: { tenantId, fileName: doc.fileName },
        },
        tx,
      );
    });

    try {
      await unlink(doc.storedPath);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | undefined)?.code;
      if (code !== 'ENOENT') {
        throw error;
      }
    }

    return { deleted: true };
  }
}
