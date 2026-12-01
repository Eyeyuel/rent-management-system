import { CssBaseline, ThemeProvider, useColorScheme } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { type ReactNode, useEffect, useMemo } from 'react';
import { HashRouter } from 'react-router-dom';
import { ToastProvider } from '../components/index.ts';
import { useResolvedColorMode } from '../hooks/useResolvedColorMode.ts';
import { type ThemePreference, useAppStore } from '../stores/app-store.ts';
import { createAppTheme, DEFAULT_THEME_PRESET, THEME_PRESETS } from '../theme/theme.ts';

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        refetchOnWindowFocus: false,
      },
    },
  });
}

function ColorSchemeSync({ preference }: { preference: ThemePreference }) {
  const { setMode } = useColorScheme();

  useEffect(() => {
    setMode(preference);
  }, [preference, setMode]);

  return null;
}

export function AppProviders({
  children,
  queryClient,
}: {
  children: ReactNode;
  queryClient?: QueryClient;
}) {
  const mode = useResolvedColorMode();
  const themePreference = useAppStore((state) => state.themePreference);
  const themePreset = useAppStore((state) => state.themePreset);
  const theme = useMemo(() => createAppTheme(mode, themePreset), [mode, themePreset]);
  const client = useMemo(() => queryClient ?? createQueryClient(), [queryClient]);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }
    const preset = THEME_PRESETS[themePreset] ?? THEME_PRESETS[DEFAULT_THEME_PRESET];
    const modeTokens = mode === 'dark' ? preset.dark : preset.light;
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--app-scrollbar-thumb', modeTokens.scrollbarThumb);
    rootStyle.setProperty('--app-scrollbar-track', modeTokens.scrollbarTrack);
  }, [mode, themePreset]);

  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider
        theme={theme}
        defaultMode={themePreference}
        storageManager={null}
        disableTransitionOnChange
      >
        <ColorSchemeSync preference={themePreference} />
        <CssBaseline />
        <QueryClientProvider client={client}>
          <ToastProvider>
            <HashRouter>{children}</HashRouter>
          </ToastProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
