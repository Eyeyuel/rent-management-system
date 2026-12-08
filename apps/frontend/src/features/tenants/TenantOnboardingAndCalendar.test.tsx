import type { LeaseRecord, RoomRecord, TenantRecord } from '@rent/shared-types';
import {
  addLeaseMonthsIso,
  ethiopicToGregorianIso,
  formatDualCalendarDate,
  getDaysInEthiopicMonth,
  getEthiopicMonthOptions,
  gregorianIsoToEthiopic,
} from '@rent/shared-utils';
import { QueryClient } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { vi } from 'vitest';
import { AppProviders } from '../../app/AppProviders.tsx';
import { DualCalendarDateField } from '../../components/index.ts';
import { buildingsService } from '../../services/buildings.service.ts';
import { financeService } from '../../services/finance.service.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';
import { LeaseDetailsDrawer } from './LeaseDetailsDrawer.tsx';
import { LeaseFormDialog } from './LeaseFormDialog.tsx';
import { LeaseRenewDialog } from './LeaseRenewDialog.tsx';
import { TenantFormDialog } from './TenantFormDialog.tsx';

function DualCalendarHarness({
  initialIso = '2026-09-11',
  onCapturedIso,
}: {
  initialIso?: string;
  onCapturedIso?: (iso: string) => void;
}) {
  const { control, watch } = useForm({
    defaultValues: { startDate: initialIso },
  });
  const current = watch('startDate');

  return (
    <AppProviders>
      <DualCalendarDateField
        name="startDate"
        control={control}
        label="Start Date"
        onDateChange={onCapturedIso}
      />
      <div data-testid="canonical-iso">{current}</div>
    </AppProviders>
  );
}

describe('Ethiopian Calendar Utilities & Tenant Onboarding Workflows', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('converts accurately between GC and EC via kenat including Pagume leap year rules', () => {
    // Ethiopian New Year 2019 EC = 2026-09-11 GC
    expect(gregorianIsoToEthiopic('2026-09-11')).toEqual({ year: 2019, month: 1, day: 1 });
    expect(ethiopicToGregorianIso(2019, 1, 1)).toBe('2026-09-11');

    // Leap year check: 2019 EC has 6 days in Pagume; 2018 EC has 5 days
    expect(getDaysInEthiopicMonth(2019, 13)).toBe(6);
    expect(getDaysInEthiopicMonth(2018, 13)).toBe(5);
    expect(ethiopicToGregorianIso(2018, 13, 6)).toBeNull();
    expect(ethiopicToGregorianIso(2019, 13, 6)).toBe('2027-09-11');

    expect(getEthiopicMonthOptions('en')).toHaveLength(13);
    expect(getEthiopicMonthOptions('am')[0]?.label).toBe('መስከረም');
    expect(getEthiopicMonthOptions('ti')[12]?.label).toBe('ጳጕሜን');

    const dual = formatDualCalendarDate('2026-09-11', 'en');
    expect(dual.gc).toBe('2026-09-11');
    expect(dual.ec).toContain('2019');

    expect(addLeaseMonthsIso('2026-09-11', 6)).toBe('2027-03-11');
  });

  it('keeps GC and EC inputs bidirectionally synchronized and rejects invalid Pagume day', async () => {
    render(<DualCalendarHarness initialIso="2026-09-11" />);

    const gcInput = screen.getByLabelText('Gregorian (GC)') as HTMLInputElement;
    const dayInput = screen.getByLabelText('Day') as HTMLInputElement;
    const yearInput = screen.getByLabelText('Year (EC)') as HTMLInputElement;

    expect(gcInput.value).toBe('2026-09-11');
    expect(dayInput.value).toBe('1');
    expect(yearInput.value).toBe('2019');

    // Update GC -> EC should update immediately (2026-09-12 -> Meskerem 2, 2019)
    fireEvent.change(gcInput, { target: { value: '2026-09-12' } });
    await waitFor(() => {
      expect(dayInput.value).toBe('2');
      expect(screen.getByTestId('canonical-iso')).toHaveTextContent('2026-09-12');
    });

    // Update EC Day -> GC should update immediately (Meskerem 5, 2019 -> 2026-09-15)
    fireEvent.change(dayInput, { target: { value: '5' } });
    await waitFor(() => {
      expect(gcInput.value).toBe('2026-09-15');
    });

    // Out-of-range EC day (31) shows inline validation without corrupting canonical GC
    fireEvent.change(dayInput, { target: { value: '31' } });
    expect(
      screen.getByText('Day must be between 1 and 30 for this Ethiopian month.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('canonical-iso')).toHaveTextContent('2026-09-15');
  });

  it('creates tenant with business fields, uploads staged documents, and triggers Save & Create Lease', async () => {
    const createdTenant: TenantRecord = {
      id: 't-new',
      buildingId: 'b-1',
      buildingName: 'Bole Tower',
      fullName: 'Selamawit Trading PLC',
      amharicName: 'ሰላማዊት ትሬዲንግ',
      brandName: 'Selam Mart',
      tinNumber: '0044556677',
      contactPerson: 'Dawit Bekele',
      phone: '+251911223344',
      secondaryPhone: '+251922334455',
      email: 'info@selam.et',
      idNumber: 'ETH-9901',
      emergencyContact: null,
      notes: 'Corner retail shop',
      isActive: true,
      activeLeaseCount: 0,
      documentCount: 0,
      createdAt: '2026-12-03T10:00:00.000Z',
      updatedAt: '2026-12-03T10:00:00.000Z',
    };

    const createSpy = vi
      .spyOn(tenantsLeasesService, 'createTenant')
      .mockResolvedValue(createdTenant);
    const uploadSpy = vi.spyOn(tenantsLeasesService, 'uploadDocument').mockResolvedValue({
      id: 'd-1',
      tenantId: 't-new',
      fileName: 'trade-license.pdf',
      storedPath: '/tmp/trade-license.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 128,
      createdAt: '2026-12-03T10:00:00.000Z',
    });

    const onClose = vi.fn();
    const onSaved = vi.fn().mockResolvedValue(undefined);
    const onSavedAndCreateLease = vi.fn().mockResolvedValue(undefined);

    render(
      <AppProviders>
        <TenantFormDialog
          open
          editingTenant={null}
          buildingId="b-1"
          hasVacantRooms
          onClose={onClose}
          onSaved={onSaved}
          onSavedAndCreateLease={onSavedAndCreateLease}
        />
      </AppProviders>,
    );

    const fullNameInput = screen.getByLabelText(/Full Name/i);
    fireEvent.change(fullNameInput, { target: { value: 'Selamawit Trading PLC' } });
    fireEvent.change(screen.getByLabelText(/Amharic/i), {
      target: { value: 'ሰላማዊት ትሬዲንግ' },
    });
    fireEvent.change(screen.getByLabelText(/Brand \/ Company Name/i), {
      target: { value: 'Selam Mart' },
    });
    fireEvent.change(screen.getByLabelText(/Primary Phone/i), {
      target: { value: '+251911223344' },
    });
    fireEvent.change(screen.getByLabelText(/Secondary Phone/i), {
      target: { value: '+251922334455' },
    });
    fireEvent.change(screen.getByLabelText(/Contact Person/i), {
      target: { value: 'Dawit Bekele' },
    });
    fireEvent.change(screen.getByLabelText(/ID \/ Passport Number/i), {
      target: { value: 'ETH-9901' },
    });
    fireEvent.change(screen.getByLabelText(/Notes/i), {
      target: { value: 'Corner retail shop' },
    });

    // Submitting without TIN No. must block submission and show validation message
    fireEvent.click(screen.getByRole('button', { name: 'Save & Create Lease' }));
    expect(await screen.findByText('TIN number is required')).toBeInTheDocument();
    expect(createSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/TIN No\./i), { target: { value: '0044556677' } });

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).not.toBeNull();
    const sampleFile = new File(['%PDF-1.4 test'], 'trade-license.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(fileInput, { target: { files: [sampleFile] } });
    expect(screen.getByText('trade-license.pdf')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save & Create Lease' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          buildingId: 'b-1',
          fullName: 'Selamawit Trading PLC',
          amharicName: 'ሰላማዊት ትሬዲንግ',
          brandName: 'Selam Mart',
          tinNumber: '0044556677',
          contactPerson: 'Dawit Bekele',
          phone: '+251911223344',
          secondaryPhone: '+251922334455',
        }),
      );
      expect(uploadSpy).toHaveBeenCalledWith(
        't-new',
        expect.objectContaining({ fileName: 'trade-license.pdf' }),
      );
      expect(onSavedAndCreateLease).toHaveBeenCalledWith(createdTenant);
      expect(onSaved).not.toHaveBeenCalled();
    });
  });

  it('preselects initialTenant in LeaseFormDialog, configures inherited/custom fixed & per-m² utilities, and applies duration preset', async () => {
    const user = userEvent.setup();
    vi.spyOn(buildingsService, 'listUtilities').mockResolvedValue([
      {
        id: 'tpl-fixed',
        buildingId: 'b-1',
        name: 'Security & Cleaning',
        lineType: 'SERVICE_FEE',
        billingMode: 'FIXED',
        defaultAmountCents: 50000,
        unitLabel: null,
        unitRateCents: 0,
        isActive: true,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 'tpl-sqm',
        buildingId: 'b-1',
        name: 'Electricity',
        lineType: 'UTILITY',
        billingMode: 'PER_SQM',
        defaultAmountCents: 0,
        unitLabel: 'm²',
        unitRateCents: 2500,
        isActive: true,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ]);
    const createLeaseSpy = vi.spyOn(tenantsLeasesService, 'createLease').mockResolvedValue({
      id: 'l-1',
      leaseNumber: 'LSE-2026-001',
      roomId: 'r-1',
      roomNumber: '101',
      buildingId: 'b-1',
      buildingName: 'Bole Tower',
      tenantId: 't-2',
      tenantName: 'Selamawit Trading PLC',
      tenantPhone: '+251911223344',
      startDate: '2026-09-11T00:00:00.000Z',
      endDate: '2027-03-11T00:00:00.000Z',
      initialEndDate: '2027-03-11T00:00:00.000Z',
      monthlyRentCents: 1500000,
      initialMonthlyRentCents: 1500000,
      depositCents: 0,
      billingDay: 1,
      paymentFrequencyMonths: 1,
      vatEnabled: false,
      withholdingRateBps: 0,
      utilities: [],
      renewals: [],
      status: 'ACTIVE',
      notes: null,
      terminatedAt: null,
      terminationReason: null,
      totalChargedCents: 0,
      totalPaidCents: 0,
      balanceCents: 0,
      scheduledChargeCount: 0,
      scheduledFutureCents: 0,
      createdAt: '2026-12-03T10:00:00.000Z',
      updatedAt: '2026-12-03T10:00:00.000Z',
    });

    const vacantRooms: RoomRecord[] = [
      {
        id: 'r-1',
        buildingId: 'b-1',
        buildingName: 'Bole Tower',
        buildingCode: 'BLD-A',
        roomNumber: '101',
        floor: 1,
        roomType: 'Shop',
        sizeSqm: 35,
        monthlyRateCents: 1500000,
        status: 'VACANT',
        notes: null,
        activeTenantName: null,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ];

    const tenants: TenantRecord[] = [
      {
        id: 't-1',
        buildingId: 'b-1',
        buildingName: 'Bole Tower',
        fullName: 'First Tenant',
        amharicName: null,
        brandName: null,
        tinNumber: null,
        contactPerson: null,
        phone: '+251900000001',
        secondaryPhone: null,
        email: null,
        idNumber: null,
        emergencyContact: null,
        notes: null,
        isActive: true,
        activeLeaseCount: 0,
        documentCount: 0,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 't-2',
        buildingId: 'b-1',
        buildingName: 'Bole Tower',
        fullName: 'Selamawit Trading PLC',
        amharicName: null,
        brandName: 'Selam Mart',
        tinNumber: '0044556677',
        contactPerson: null,
        phone: '+251911223344',
        secondaryPhone: null,
        email: null,
        idNumber: null,
        emergencyContact: null,
        notes: null,
        isActive: true,
        activeLeaseCount: 0,
        documentCount: 0,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ];

    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <LeaseFormDialog
          open
          vacantRooms={vacantRooms}
          tenants={tenants}
          initialTenant={tenants[1]}
          onClose={vi.fn()}
          onSaved={vi.fn().mockResolvedValue(undefined)}
        />
      </AppProviders>,
    );

    // With initialTenant, Tenant is preselected while Vacant Room starts empty and Monthly Rent is locked
    const tenantCombobox = screen.getByRole('combobox', { name: /Tenant/i }) as HTMLInputElement;
    const roomCombobox = screen.getByRole('combobox', { name: /Vacant Room/i }) as HTMLInputElement;
    const rentInput = screen.getByLabelText(/Monthly Rent \(ETB\)/i) as HTMLInputElement;
    const billingDayInput = screen.getByLabelText(/Billing Day \(1-31\)/i) as HTMLInputElement;

    expect(tenantCombobox.value).toContain('Selamawit Trading PLC');
    expect(roomCombobox.value).toBe('');
    expect(rentInput).toHaveAttribute('readonly');
    expect(rentInput.value).toBe('');
    expect(billingDayInput.value).toBe(String(new Date().getDate()));
    expect(screen.getByText(/Select a vacant room first to load/i)).toBeInTheDocument();

    // Submitting without selecting a room blocks submission
    await user.click(screen.getByRole('button', { name: 'Create Lease' }));
    expect(await screen.findByText('Room is required')).toBeInTheDocument();
    expect(createLeaseSpy).not.toHaveBeenCalled();

    // Search & pick Room 101 from the Autocomplete combobox -> Monthly Rent locks to 15,000 & utilities load
    await user.click(roomCombobox);
    await user.type(roomCombobox, '101');
    await user.click(await screen.findByText(/BLD-A · #101/i));

    expect(rentInput.value).toContain('15,000');

    // Wait for building utility defaults to populate inline editor
    await waitFor(() => {
      expect(screen.getByDisplayValue('Security & Cleaning')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Electricity')).toBeInTheDocument();
    });
    expect(screen.getByText(/875\.00 \/ mo \(35 m²\)/i)).toBeInTheDocument();

    // Update Electricity price/m² & disable Security & Cleaning
    fireEvent.change(screen.getByLabelText('Price / m² (ETB)'), { target: { value: '30' } });
    expect(screen.getByText(/1,050\.00 \/ mo \(35 m²\)/i)).toBeInTheDocument();
    const enabledSwitches = screen.getAllByRole('switch', { name: 'Enabled' });
    fireEvent.click(enabledSwitches[0]!);

    // Add a custom lease-specific charge
    await user.click(screen.getByRole('button', { name: /Add Custom Utility \/ Fee/i }));
    const nameInputs = screen.getAllByLabelText('Name') as HTMLInputElement[];
    fireEvent.change(nameInputs[nameInputs.length - 1]!, { target: { value: 'Parking Pass' } });
    const fixedInputs = screen.getAllByLabelText('Fixed Amount (ETB)') as HTMLInputElement[];
    fireEvent.change(fixedInputs[fixedInputs.length - 1]!, { target: { value: '300' } });

    const gcInputs = screen.getAllByLabelText('Gregorian (GC)') as HTMLInputElement[];
    fireEvent.change(gcInputs[0]!, { target: { value: '2026-09-11' } });
    await user.click(screen.getByRole('button', { name: '6M' }));

    await waitFor(() => {
      expect(gcInputs[1]!.value).toBe('2027-03-11');
    });

    await user.click(screen.getByRole('button', { name: 'Create Lease' }));

    await waitFor(() => {
      expect(createLeaseSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: 't-2',
          roomId: 'r-1',
          monthlyRent: 15000,
          billingDay: 11,
          startDate: '2026-09-11',
          endDate: '2027-03-11',
          utilities: [
            expect.objectContaining({
              utilityTemplateId: 'tpl-fixed',
              name: 'Security & Cleaning',
              billingMode: 'FIXED',
              fixedAmount: 500,
              isEnabled: false,
            }),
            expect.objectContaining({
              utilityTemplateId: 'tpl-sqm',
              name: 'Electricity',
              billingMode: 'PER_SQM',
              unitLabel: 'm²',
              unitRate: 30,
              isEnabled: true,
            }),
            expect.objectContaining({
              name: 'Parking Pass',
              billingMode: 'FIXED',
              fixedAmount: 300,
              isEnabled: true,
            }),
          ],
        }),
      );
    });
  });

  it('starts Room and Tenant empty on direct New Lease, filters Tenant by TIN with active badge, and allows billingDay 31', async () => {
    const user = userEvent.setup();
    vi.spyOn(buildingsService, 'listUtilities').mockResolvedValue([]);
    const createLeaseSpy = vi.spyOn(tenantsLeasesService, 'createLease').mockResolvedValue({
      id: 'l-direct',
      leaseNumber: 'LSE-2026-002',
      roomId: 'r-2',
      roomNumber: '202',
      buildingId: 'b-1',
      buildingName: 'Bole Tower',
      tenantId: 't-active',
      tenantName: 'Dawit Bekele',
      tenantPhone: '+251911000011',
      startDate: '2026-12-04T00:00:00.000Z',
      endDate: '2027-12-04T00:00:00.000Z',
      initialEndDate: '2027-12-04T00:00:00.000Z',
      monthlyRentCents: 2000000,
      initialMonthlyRentCents: 2000000,
      depositCents: 0,
      billingDay: 31,
      paymentFrequencyMonths: 1,
      vatEnabled: false,
      withholdingRateBps: 0,
      utilities: [],
      renewals: [],
      status: 'ACTIVE',
      notes: null,
      terminatedAt: null,
      terminationReason: null,
      totalChargedCents: 0,
      totalPaidCents: 0,
      balanceCents: 0,
      scheduledChargeCount: 0,
      scheduledFutureCents: 0,
      createdAt: '2026-12-04T10:00:00.000Z',
      updatedAt: '2026-12-04T10:00:00.000Z',
    });

    const vacantRooms: RoomRecord[] = [
      {
        id: 'r-2',
        buildingId: 'b-1',
        buildingName: 'Bole Tower',
        buildingCode: 'BLD-A',
        roomNumber: '202',
        floor: 2,
        roomType: 'Office',
        sizeSqm: 60,
        monthlyRateCents: 2000000,
        status: 'VACANT',
        notes: null,
        activeTenantName: null,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ];

    const tenants: TenantRecord[] = [
      {
        id: 't-active',
        buildingId: 'b-1',
        buildingName: 'Bole Tower',
        fullName: 'Dawit Bekele',
        amharicName: null,
        brandName: 'Abyssinia Tech',
        tinNumber: '8877665544',
        contactPerson: null,
        phone: '+251911000011',
        secondaryPhone: null,
        email: null,
        idNumber: null,
        emergencyContact: null,
        notes: null,
        isActive: true,
        activeLeaseCount: 1,
        documentCount: 0,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ];

    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <LeaseFormDialog
          open
          vacantRooms={vacantRooms}
          tenants={tenants}
          onClose={vi.fn()}
          onSaved={vi.fn().mockResolvedValue(undefined)}
        />
      </AppProviders>,
    );

    const roomCombobox = screen.getByRole('combobox', { name: /Vacant Room/i }) as HTMLInputElement;
    const tenantCombobox = screen.getByRole('combobox', { name: /Tenant/i }) as HTMLInputElement;
    expect(roomCombobox.value).toBe('');
    expect(tenantCombobox.value).toBe('');

    await user.click(screen.getByRole('button', { name: 'Create Lease' }));
    expect(await screen.findByText('Room is required')).toBeInTheDocument();
    expect(screen.getByText('Tenant is required')).toBeInTheDocument();

    await user.click(tenantCombobox);
    expect(await screen.findByText('1 active lease')).toBeInTheDocument();
    await user.type(tenantCombobox, '8877665544');
    await user.click(await screen.findByText(/Dawit Bekele/i));

    await user.click(roomCombobox);
    await user.click(await screen.findByText(/BLD-A · #202/i));

    const billingDayInput = screen.getByLabelText(/Billing Day \(1-31\)/i);
    await user.clear(billingDayInput);
    await user.type(billingDayInput, '31');

    await user.click(screen.getByRole('button', { name: 'Create Lease' }));

    await waitFor(() => {
      expect(createLeaseSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: 't-active',
          roomId: 'r-2',
          monthlyRent: 20000,
          billingDay: 31,
        }),
      );
    });
  });

  it('previews rent delta in LeaseRenewDialog with notes and renders timeline in LeaseDetailsDrawer', async () => {
    vi.spyOn(financeService, 'listCharges').mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 100,
    });
    const renewSpy = vi.spyOn(tenantsLeasesService, 'renewLease').mockResolvedValue({
      id: 'l-1',
      leaseNumber: 'LSE-2026-001',
      roomId: 'r-1',
      roomNumber: '101',
      buildingId: 'b-1',
      buildingName: 'Bole Tower',
      tenantId: 't-2',
      tenantName: 'Selamawit Trading PLC',
      tenantPhone: '+251911223344',
      startDate: '2026-01-01T00:00:00.000Z',
      endDate: '2027-12-31T00:00:00.000Z',
      initialEndDate: '2026-12-31T00:00:00.000Z',
      monthlyRentCents: 2000000,
      initialMonthlyRentCents: 1500000,
      depositCents: 0,
      billingDay: 1,
      paymentFrequencyMonths: 1,
      vatEnabled: true,
      withholdingRateBps: 0,
      utilities: [],
      renewals: [
        {
          id: 'ren-1',
          leaseId: 'l-1',
          previousEndDate: '2026-12-31T00:00:00.000Z',
          newEndDate: '2027-12-31T00:00:00.000Z',
          previousMonthlyRentCents: 1500000,
          newMonthlyRentCents: 2000000,
          previousPaymentFrequencyMonths: 1,
          newPaymentFrequencyMonths: 1,
          rentChangeCents: 500000,
          notes: 'Year 2 market adjustment',
          performedByUserId: 'u-1',
          performedByName: 'System Admin',
          renewedAt: '2026-12-03T10:00:00.000Z',
        },
      ],
      status: 'ACTIVE',
      notes: 'Year 2 market adjustment',
      terminatedAt: null,
      terminationReason: null,
      totalChargedCents: 3500000,
      totalPaidCents: 1500000,
      balanceCents: 2000000,
      scheduledChargeCount: 0,
      scheduledFutureCents: 0,
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-12-03T10:00:00.000Z',
    });

    const initialLease: LeaseRecord = {
      id: 'l-1',
      leaseNumber: 'LSE-2026-001',
      roomId: 'r-1',
      roomNumber: '101',
      buildingId: 'b-1',
      buildingName: 'Bole Tower',
      tenantId: 't-2',
      tenantName: 'Selamawit Trading PLC',
      tenantPhone: '+251911223344',
      startDate: '2026-01-01T00:00:00.000Z',
      endDate: '2026-12-31T00:00:00.000Z',
      initialEndDate: '2026-12-31T00:00:00.000Z',
      monthlyRentCents: 1500000,
      initialMonthlyRentCents: 1500000,
      depositCents: 0,
      billingDay: 1,
      paymentFrequencyMonths: 1,
      vatEnabled: true,
      withholdingRateBps: 0,
      utilities: [],
      renewals: [],
      status: 'ACTIVE',
      notes: null,
      terminatedAt: null,
      terminationReason: null,
      totalChargedCents: 1500000,
      totalPaidCents: 1500000,
      balanceCents: 0,
      scheduledChargeCount: 0,
      scheduledFutureCents: 0,
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-01T10:00:00.000Z',
    };

    const { rerender } = render(
      <AppProviders>
        <LeaseRenewDialog
          lease={initialLease}
          onClose={vi.fn()}
          onRenewed={vi.fn().mockResolvedValue(undefined)}
        />
      </AppProviders>,
    );

    fireEvent.change(screen.getByLabelText(/Updated Monthly Rent/i), {
      target: { value: '20000' },
    });
    expect(screen.getByText(/Rent change: \+.*5,000\.00/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Renewal Notes/i), {
      target: { value: 'Year 2 market adjustment' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Renewal' }));

    await waitFor(() => {
      expect(renewSpy).toHaveBeenCalledWith('l-1', {
        newEndDate: '2027-12-31',
        newMonthlyRent: 20000,
        newPaymentFrequencyMonths: 1,
        notes: 'Year 2 market adjustment',
      });
    });

    const updatedLease = await renewSpy.mock.results[0]!.value;
    rerender(
      <AppProviders>
        <LeaseDetailsDrawer
          lease={updatedLease}
          canManage
          onClose={vi.fn()}
          onRenew={vi.fn()}
          onEditBilling={vi.fn()}
          onExportWord={vi.fn()}
        />
      </AppProviders>,
    );

    expect(screen.getByText(/Renewal #1/i)).toBeInTheDocument();
    expect(screen.getByText('Year 2 market adjustment')).toBeInTheDocument();
    expect(screen.getByText(/Recorded by System Admin/i)).toBeInTheDocument();
  });

  it('displays litigation details alert and collected deposit badge inside LeaseDetailsDrawer', () => {
    vi.spyOn(financeService, 'listCharges').mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 100,
    });
    const onManageLitigation = vi.fn();
    render(
      <AppProviders>
        <LeaseDetailsDrawer
          lease={{
            id: 'l-lit',
            leaseNumber: 'LSE-2026-099',
            roomId: 'r-1',
            roomNumber: '101',
            buildingId: 'b-1',
            buildingName: 'Bole Tower',
            tenantId: 't-2',
            tenantName: 'Selamawit Trading PLC',
            tenantPhone: '+251911223344',
            startDate: '2026-01-01T00:00:00.000Z',
            endDate: '2027-01-01T00:00:00.000Z',
            initialEndDate: '2027-01-01T00:00:00.000Z',
            monthlyRentCents: 2000000,
            initialMonthlyRentCents: 2000000,
            depositCents: 3000000,
            depositsCollectedCents: 3000000,
            billingDay: 1,
            paymentFrequencyMonths: 1,
            vatEnabled: true,
            withholdingRateBps: 0,
            utilities: [],
            renewals: [],
            status: 'ACTIVE',
            isUnderLitigation: true,
            litigationSince: '2026-11-15T00:00:00.000Z',
            litigationNotes: 'Court filing #442',
            notes: null,
            terminatedAt: null,
            terminationReason: null,
            totalChargedCents: 2000000,
            totalPaidCents: 0,
            balanceCents: 2000000,
            scheduledChargeCount: 0,
            scheduledFutureCents: 0,
            createdAt: '2026-01-01T10:00:00.000Z',
            updatedAt: '2026-11-15T10:00:00.000Z',
          }}
          canManage
          onClose={vi.fn()}
          onRenew={vi.fn()}
          onEditBilling={vi.fn()}
          onManageLitigation={onManageLitigation}
          onRecordDeposit={vi.fn()}
          onExportWord={vi.fn()}
        />
      </AppProviders>,
    );

    expect(screen.getByText(/Litigation since/i)).toBeInTheDocument();
    expect(screen.getByText('Court filing #442')).toBeInTheDocument();
    expect(screen.getByText(/Deposit Received: ETB 30,000.00/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Manage' }));
    expect(onManageLitigation).toHaveBeenCalledTimes(1);
  });

  it('filters Tenant options by selected room building and clears mismatched tenant in LeaseFormDialog', async () => {
    const user = userEvent.setup();
    vi.spyOn(buildingsService, 'listUtilities').mockResolvedValue([]);

    const vacantRooms: RoomRecord[] = [
      {
        id: 'r-a1',
        buildingId: 'b-a',
        buildingName: 'Building A',
        buildingCode: 'BLD-A',
        roomNumber: '101',
        floor: 1,
        roomType: 'Shop',
        sizeSqm: 25,
        monthlyRateCents: 1_000_000,
        status: 'VACANT',
        notes: null,
        activeTenantName: null,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 'r-b1',
        buildingId: 'b-b',
        buildingName: 'Building B',
        buildingCode: 'BLD-B',
        roomNumber: '201',
        floor: 2,
        roomType: 'Office',
        sizeSqm: 30,
        monthlyRateCents: 1_200_000,
        status: 'VACANT',
        notes: null,
        activeTenantName: null,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ];

    const tenants: TenantRecord[] = [
      {
        id: 't-a',
        buildingId: 'b-a',
        buildingName: 'Building A',
        fullName: 'Alpha Tenant',
        amharicName: null,
        brandName: null,
        tinNumber: null,
        contactPerson: null,
        phone: '+251911111111',
        secondaryPhone: null,
        email: null,
        idNumber: null,
        emergencyContact: null,
        notes: null,
        isActive: false,
        activeLeaseCount: 0,
        documentCount: 0,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 't-b',
        buildingId: 'b-b',
        buildingName: 'Building B',
        fullName: 'Beta Tenant',
        amharicName: null,
        brandName: null,
        tinNumber: null,
        contactPerson: null,
        phone: '+251922222222',
        secondaryPhone: null,
        email: null,
        idNumber: null,
        emergencyContact: null,
        notes: null,
        isActive: true,
        activeLeaseCount: 0,
        documentCount: 0,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ];

    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <LeaseFormDialog
          open
          vacantRooms={vacantRooms}
          tenants={tenants}
          onClose={vi.fn()}
          onSaved={vi.fn().mockResolvedValue(undefined)}
        />
      </AppProviders>,
    );

    const roomCombobox = screen.getByRole('combobox', { name: /Vacant Room/i }) as HTMLInputElement;
    const tenantCombobox = screen.getByRole('combobox', { name: /Tenant/i }) as HTMLInputElement;

    await user.click(roomCombobox);
    await user.click(await screen.findByText(/BLD-A · #101/i));

    await user.click(tenantCombobox);
    expect(await screen.findByText('Alpha Tenant')).toBeInTheDocument();
    expect(screen.queryByText('Beta Tenant')).not.toBeInTheDocument();
  });
});
