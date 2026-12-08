import {
  Autocomplete,
  Button,
  Card,
  CardContent,
  Chip,
  IconButton,
  InputAdornment,
  MenuItem,
  TextField,
} from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { AppProviders } from '../app/AppProviders.tsx';
import { SettingsPage } from '../pages/SettingsPage.tsx';
import { backupsService, notificationsService } from '../services/backups-notifications.service.ts';
import { auditService, usersService } from '../services/users-audit.service.ts';
import { useAppStore } from '../stores/app-store.ts';
import { createAppTheme, DEFAULT_THEME_PRESET, THEME_PRESET_LIST } from './theme.ts';

describe('createAppTheme & Appearance Switching', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useAppStore.getState().clearAuthSession();
    useAppStore.getState().setThemePreference('system');
    useAppStore.getState().setThemePreset(DEFAULT_THEME_PRESET);
  });

  it('uses mui-dashboard as default and builds light and dark CSS-variable themes', () => {
    expect(DEFAULT_THEME_PRESET).toBe('mui-dashboard');

    const light = createAppTheme('light');
    const dark = createAppTheme('dark');

    expect(light.palette.mode).toBe('light');
    expect(dark.palette.mode).toBe('dark');
    expect('colorSchemes' in light).toBe(true);
    expect('colorSchemes' in dark).toBe(true);
    expect(light.palette.background.default).toBe('hsl(0, 0%, 99%)');
    expect(dark.palette.background.default).toBe('hsl(220, 35%, 3%)');
    expect(light.palette.background.default).not.toBe(dark.palette.background.default);
    expect(light.vars?.palette.primary.main).toBeDefined();
  });

  it('supports distinct centralized theme presets', () => {
    const keys = new Set(
      THEME_PRESET_LIST.map((p) => {
        const theme = createAppTheme('light', p.id);
        return `${p.buttonStyle}:${theme.palette.primary.main}`;
      }),
    );
    expect(keys.size).toBe(THEME_PRESET_LIST.length);
  });

  it('switches Color Mode and Brand Theme Preset cleanly in SettingsPage', async () => {
    vi.spyOn(backupsService, 'listBackups').mockResolvedValue([]);
    vi.spyOn(usersService, 'listUsers').mockResolvedValue([]);
    vi.spyOn(auditService, 'listLogs').mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 100,
    });
    vi.spyOn(notificationsService, 'listLogs').mockResolvedValue({
      adapterMode: 'offline-noop',
      items: [],
    });

    useAppStore.getState().setAuthSession('tok', {
      id: 'u1',
      username: 'admin',
      fullName: 'Admin',
      role: 'ADMIN',
      isActive: true,
    });

    const user = userEvent.setup();
    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <SettingsPage />
      </AppProviders>,
    );

    await user.click(screen.getByRole('tab', { name: /Appearance/i }));
    await user.click(screen.getByRole('button', { name: /Dark Mode/i }));
    expect(useAppStore.getState().themePreference).toBe('dark');
    expect(document.documentElement.dataset.colorScheme).toBe('dark');

    await user.click(screen.getByText('Emerald Estate'));
    expect(useAppStore.getState().themePreset).toBe('emerald-estate');
  });

  it('keeps disabled contained buttons readable with no gradient in both Light and Dark modes', () => {
    for (const mode of ['light', 'dark'] as const) {
      useAppStore.getState().setThemePreference(mode);
      const { unmount } = render(
        <AppProviders
          queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <Button variant="contained" disabled>
            Disabled Action
          </Button>
          <Button variant="contained">Enabled Action</Button>
        </AppProviders>,
      );

      const disabledBtn = screen.getByRole('button', { name: 'Disabled Action' });
      const enabledBtn = screen.getByRole('button', { name: 'Enabled Action' });

      expect(getComputedStyle(disabledBtn).backgroundImage).toBe('none');
      expect(getComputedStyle(disabledBtn).backgroundColor).not.toBe(
        getComputedStyle(enabledBtn).backgroundColor,
      );
      unmount();
    }
  });

  it('applies modular MUI Dashboard component customizations for Card, Chip, and TextField', () => {
    const theme = createAppTheme('light', 'mui-dashboard');
    expect(theme.components?.MuiButton).toBeDefined();
    expect(theme.components?.MuiCard).toBeDefined();
    expect(theme.components?.MuiChip).toBeDefined();
    expect(theme.components?.MuiSelect).toBeDefined();
    expect(theme.components?.MuiDialog).toBeDefined();

    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <Card data-testid="outlined-card">
          <CardContent>
            <Chip color="success" label="Active Pill" />
            <TextField size="small" placeholder="Filter units" />
          </CardContent>
        </Card>
      </AppProviders>,
    );

    const chip = screen.getByText('Active Pill').closest('.MuiChip-root');
    expect(chip).not.toBeNull();
    expect(getComputedStyle(chip as Element).borderRadius).toBe('999px');
  });

  it('keeps floating-label TextFields, Select padding, and InputAdornment IconButtons intact', () => {
    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TextField
          label="Password"
          slotProps={{
            input: {
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton aria-label="Show password">
                    <VisibilityIcon />
                  </IconButton>
                </InputAdornment>
              ),
            },
          }}
        />
        <TextField select size="small" label="Building" defaultValue="all">
          <MenuItem value="all">All Buildings</MenuItem>
        </TextField>
      </AppProviders>,
    );

    const toggleBtn = screen.getByRole('button', { name: 'Show password' });
    expect(getComputedStyle(toggleBtn).borderStyle).toBe('none');

    const selectInput = screen.getByRole('combobox');
    expect(getComputedStyle(selectInput).paddingRight).toBe('32px');
  });

  it('keeps Autocomplete clear indicator IconButtons borderless and transparent in Light and Dark modes', () => {
    for (const mode of ['light', 'dark'] as const) {
      useAppStore.getState().setThemePreference(mode);
      const { container, unmount } = render(
        <AppProviders
          queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <Autocomplete
            size="small"
            freeSolo
            options={['Zemen Bank']}
            value="Zemen Bank"
            renderInput={(params) => <TextField {...params} label="Bank" size="small" />}
          />
        </AppProviders>,
      );

      const clearBtn = container.querySelector('.MuiAutocomplete-clearIndicator');
      expect(clearBtn).not.toBeNull();
      const computed = getComputedStyle(clearBtn as Element);
      expect(computed.borderStyle).toBe('none');
      expect(computed.backgroundColor).toBe('rgba(0, 0, 0, 0)');
      unmount();
    }
  });

  it('defines crisp success contained button contrast across all presets in both Light and Dark modes', () => {
    for (const preset of THEME_PRESET_LIST) {
      for (const mode of ['light', 'dark'] as const) {
        const theme = createAppTheme(mode, preset.id);
        expect(theme.palette.success.contrastText).toBe(mode === 'light' ? '#FFFFFF' : '#052E16');

        useAppStore.getState().setThemePreset(preset.id);
        useAppStore.getState().setThemePreference(mode);

        const { unmount } = render(
          <AppProviders
            queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
          >
            <Button variant="contained" color="success">
              Print Receipt PDF
            </Button>
          </AppProviders>,
        );

        const btn = screen.getByRole('button', { name: 'Print Receipt PDF' });
        const computed = getComputedStyle(btn);
        expect(computed.color).not.toBe(computed.backgroundColor);
        unmount();
      }
    }
  });
});
