import { QueryClient } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { AppProviders } from '../../app/AppProviders.tsx';
import { authService } from '../../services/auth.service.ts';
import { useAppStore } from '../../stores/app-store.ts';
import { AuthGate } from './AuthGate.tsx';

describe('AuthGate', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useAppStore.getState().clearAuthSession();
  });

  it('shows Initial Admin Setup when needsSetup is true and unlocks workspace after setup', async () => {
    vi.spyOn(authService, 'getSetupStatus').mockResolvedValue({ needsSetup: true });
    const setupSpy = vi.spyOn(authService, 'setupAdmin').mockResolvedValue({
      token: 'session-token-1',
      user: {
        id: 'u1',
        username: 'admin',
        fullName: 'Office Admin',
        role: 'ADMIN',
        isActive: true,
      },
    });

    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <AppProviders queryClient={queryClient}>
        <AuthGate>
          <div>Protected Workspace</div>
        </AuthGate>
      </AppProviders>,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Initial Admin Setup' }),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Full Name/i), 'Office Admin');
    await user.type(screen.getByLabelText(/Admin Username/i), 'admin');
    await user.type(screen.getByLabelText(/^Password/i), 'StrongPass123');
    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Create Admin Account' }));
    });

    await waitFor(() => {
      expect(setupSpy).toHaveBeenCalledWith({
        fullName: 'Office Admin',
        username: 'admin',
        password: 'StrongPass123',
      });
    });

    expect(await screen.findByText('Protected Workspace')).toBeInTheDocument();
  });

  it('shows Sign In form when setup is already complete and authenticates user', async () => {
    vi.spyOn(authService, 'getSetupStatus').mockResolvedValue({ needsSetup: false });
    const loginSpy = vi.spyOn(authService, 'login').mockResolvedValue({
      token: 'session-token-2',
      user: {
        id: 'u1',
        username: 'admin',
        fullName: 'Office Admin',
        role: 'ADMIN',
        isActive: true,
      },
    });

    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <AppProviders queryClient={queryClient}>
        <AuthGate>
          <div>Protected Workspace</div>
        </AuthGate>
      </AppProviders>,
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Sign In' })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Username/i), 'admin');
    await user.type(screen.getByLabelText(/^Password/i), 'StrongPass123');
    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Sign In' }));
    });

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith({
        username: 'admin',
        password: 'StrongPass123',
      });
    });

    expect(await screen.findByText('Protected Workspace')).toBeInTheDocument();
  });
});
