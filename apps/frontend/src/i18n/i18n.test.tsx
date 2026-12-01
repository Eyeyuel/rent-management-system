import { act, fireEvent, render, screen } from '@testing-library/react';
import { AppProviders } from '../app/AppProviders.tsx';
import { DataTable, LanguageSwitcher, StatusChip } from '../components/index.ts';
import { useAppStore } from '../stores/app-store.ts';
import { LAYOUT_TOKENS } from '../theme/tokens.ts';
import { i18n } from './index.ts';
import { resources } from './resources.ts';
import { translateValidationMessage } from './translate-validation.ts';

function assertTreeParity(enNode: unknown, amNode: unknown, tiNode: unknown, path: string): void {
  if (typeof enNode === 'string') {
    expect(
      typeof amNode === 'string' && amNode.trim().length > 0,
      `Missing/empty am at ${path}`,
    ).toBe(true);
    expect(
      typeof tiNode === 'string' && tiNode.trim().length > 0,
      `Missing/empty ti at ${path}`,
    ).toBe(true);
    return;
  }

  expect(enNode && typeof enNode === 'object', `Invalid en object at ${path}`).toBe(true);
  expect(amNode && typeof amNode === 'object', `Invalid am object at ${path}`).toBe(true);
  expect(tiNode && typeof tiNode === 'object', `Invalid ti object at ${path}`).toBe(true);

  const enRecord = enNode as Record<string, unknown>;
  const amRecord = amNode as Record<string, unknown>;
  const tiRecord = tiNode as Record<string, unknown>;

  const enKeys = Object.keys(enRecord).sort();
  expect(Object.keys(amRecord).sort(), `am keys mismatch at ${path}`).toEqual(enKeys);
  expect(Object.keys(tiRecord).sort(), `ti keys mismatch at ${path}`).toEqual(enKeys);

  for (const key of enKeys) {
    assertTreeParity(enRecord[key], amRecord[key], tiRecord[key], `${path}.${key}`);
  }
}

describe('i18n bundles and runtime language switching', () => {
  afterEach(async () => {
    await act(async () => {
      useAppStore.getState().setLanguage('en');
      await i18n.changeLanguage('en');
    });
  });

  it('maintains 100% key parity across en, am, and ti namespaces with non-empty strings', () => {
    const namespaces = Object.keys(resources.en) as Array<keyof typeof resources.en>;
    for (const ns of namespaces) {
      assertTreeParity(resources.en[ns], resources.am[ns], resources.ti[ns], ns);
    }
  });

  it('switches StatusChip, document.documentElement.lang, validation messages, and MUI TablePagination via UI switcher', async () => {
    render(
      <AppProviders>
        <LanguageSwitcher />
        <StatusChip status="VACANT" />
        <DataTable
          data={[{ id: '1', name: 'Room 101' }]}
          columns={[{ accessorKey: 'name', header: 'Room' }]}
        />
      </AppProviders>,
    );

    expect(LAYOUT_TOKENS.fontSans).toContain('Noto Sans Ethiopic');
    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByText('Vacant')).toBeInTheDocument();
    expect(screen.getByText('Rows per page:')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Change interface language' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /አማርኛ/i }));

    await act(async () => {
      await Promise.resolve();
    });

    expect(useAppStore.getState().language).toBe('am');
    expect(document.documentElement.lang).toBe('am');
    expect(screen.getByText('ክፍት')).toBeInTheDocument();
    expect(screen.getByText('ረድፎች በአንድ ገጽ:')).toBeInTheDocument();
    expect(
      translateValidationMessage(i18n.getFixedT('am', 'validation'), 'Username is required'),
    ).toBe('የተጠቃሚ ስም ያስፈልጋል');

    fireEvent.click(screen.getByRole('button', { name: 'የበይነገጽ ቋንቋ ቀይር' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /ትግርኛ/i }));

    await act(async () => {
      await Promise.resolve();
    });

    expect(useAppStore.getState().language).toBe('ti');
    expect(document.documentElement.lang).toBe('ti');
    expect(screen.getByText('ክፍቲ')).toBeInTheDocument();
    expect(screen.getByText('መስመራት ኣብ ሓደ ገጽ:')).toBeInTheDocument();
    expect(
      translateValidationMessage(i18n.getFixedT('ti', 'validation'), 'Username is required'),
    ).toBe('ስም ተጠቃሚ የድሊ እዩ');
  });
});
