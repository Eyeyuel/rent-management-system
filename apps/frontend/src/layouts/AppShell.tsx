import ApartmentIcon from '@mui/icons-material/Apartment';
import AssessmentIcon from '@mui/icons-material/Assessment';
import BackupIcon from '@mui/icons-material/Backup';
import BrightnessAutoIcon from '@mui/icons-material/BrightnessAuto';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import LightModeIcon from '@mui/icons-material/LightMode';
import LogoutIcon from '@mui/icons-material/Logout';
import MenuIcon from '@mui/icons-material/Menu';
import NavigateNextRoundedIcon from '@mui/icons-material/NavigateNextRounded';
import PeopleIcon from '@mui/icons-material/People';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import RequestQuoteOutlinedIcon from '@mui/icons-material/RequestQuoteOutlined';
import SummarizeOutlinedIcon from '@mui/icons-material/SummarizeOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import {
  AppBar,
  Avatar,
  Box,
  Breadcrumbs,
  Chip,
  Collapse,
  Drawer,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
} from '@mui/material';
import { APP_CONFIG } from '@rent/shared-config';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation } from 'react-router-dom';
import { LanguageSwitcher } from '../components/LanguageSwitcher.tsx';
import { BuildingSwitcher } from '../features/buildings/BuildingSwitcher.tsx';
import { PaymentRemindersBell } from '../features/finance/PaymentRemindersBell.tsx';
import { authService } from '../services/auth.service.ts';
import { buildingsService } from '../services/buildings.service.ts';
import { queryKeys } from '../services/query-keys.ts';
import { type ThemePreference, useAppStore } from '../stores/app-store.ts';
import { LAYOUT_TOKENS } from '../theme/tokens.ts';
import { useQuery } from '@tanstack/react-query';

const DRAWER_WIDTH = LAYOUT_TOKENS.drawerWidth;

interface NavChildConfig {
  labelKey: 'reportsOverview' | 'detailedAccrual';
  to: string;
  icon: ReactNode;
}

interface NavItemConfig {
  labelKey:
    'overview' | 'buildings' | 'tenants' | 'finance' | 'managementReport' | 'reports' | 'settings';
  to: string;
  icon: ReactNode;
  upcoming?: boolean;
  children?: NavChildConfig[];
}

const NAV_ITEM_CONFIGS: NavItemConfig[] = [
  { labelKey: 'overview', to: '/', icon: <DashboardRoundedIcon fontSize="small" /> },
  {
    labelKey: 'buildings',
    to: '/buildings',
    icon: <ApartmentIcon fontSize="small" />,
  },
  {
    labelKey: 'tenants',
    to: '/tenants',
    icon: <PeopleIcon fontSize="small" />,
  },
  {
    labelKey: 'finance',
    to: '/payments',
    icon: <ReceiptLongIcon fontSize="small" />,
  },
  {
    labelKey: 'managementReport',
    to: '/report',
    icon: <SummarizeOutlinedIcon fontSize="small" />,
  },
  {
    labelKey: 'reports',
    to: '/reports',
    icon: <AssessmentIcon fontSize="small" />,
    children: [
      {
        labelKey: 'reportsOverview',
        to: '/reports',
        icon: <TableChartOutlinedIcon fontSize="small" />,
      },
      {
        labelKey: 'detailedAccrual',
        to: '/reports/accrual',
        icon: <RequestQuoteOutlinedIcon fontSize="small" />,
      },
    ],
  },
  {
    labelKey: 'settings',
    to: '/settings',
    icon: <BackupIcon fontSize="small" />,
  },
];

const NEXT_THEME_PREFERENCE: Record<ThemePreference, ThemePreference> = {
  system: 'light',
  light: 'dark',
  dark: 'system',
};

const THEME_LABEL_KEY: Record<ThemePreference, 'themeSystem' | 'themeLight' | 'themeDark'> = {
  system: 'themeSystem',
  light: 'themeLight',
  dark: 'themeDark',
};

function ThemeIcon({ preference }: { preference: ThemePreference }) {
  if (preference === 'light') {
    return <LightModeIcon fontSize="small" />;
  }
  if (preference === 'dark') {
    return <DarkModeIcon fontSize="small" />;
  }
  return <BrightnessAutoIcon fontSize="small" />;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation(['nav', 'common']);
  const location = useLocation();
  const themePreference = useAppStore((state) => state.themePreference);
  const setThemePreference = useAppStore((state) => state.setThemePreference);
  const mobileNavOpen = useAppStore((state) => state.mobileNavOpen);
  const setMobileNavOpen = useAppStore((state) => state.setMobileNavOpen);
  const currentUser = useAppStore((state) => state.currentUser);
  const sessionToken = useAppStore((state) => state.sessionToken);
  const activeBuildingId = useAppStore((state) => state.activeBuildingId);
  const clearAuthSession = useAppStore((state) => state.clearAuthSession);

  const buildingsQuery = useQuery({
    queryKey: queryKeys.buildings,
    queryFn: () => buildingsService.listBuildings(),
    enabled: Boolean(sessionToken),
  });
  const activeBuilding = buildingsQuery.data?.find((b) => b.id === activeBuildingId) ?? null;

  const [reportsToggle, setReportsToggle] = useState<{ open: boolean; forPath: string } | null>(
    null,
  );
  const isReportsRoute =
    location.pathname === '/reports' || location.pathname.startsWith('/reports/');
  const isReportsExpanded =
    reportsToggle && reportsToggle.forPath === location.pathname
      ? reportsToggle.open
      : isReportsRoute;

  const navItems = useMemo(
    () =>
      NAV_ITEM_CONFIGS.map((item) => ({
        ...item,
        label: t(`nav:${item.labelKey}`),
        children: item.children?.map((child) => ({
          ...child,
          label: t(`nav:${child.labelKey}`),
        })),
      })),
    [t],
  );

  const themeLabel = t(`nav:${THEME_LABEL_KEY[themePreference]}`);

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch {
      // Clear local session even if backend already closed
    } finally {
      clearAuthSession();
    }
  };

  const breadcrumbTrail = useMemo(() => {
    for (const item of navItems) {
      if (item.children) {
        const matchedChild = item.children.find((child) => child.to === location.pathname);
        if (matchedChild) {
          return [item.label, matchedChild.label];
        }
      }
      if (item.to === location.pathname) {
        return [item.label];
      }
    }
    return [APP_CONFIG.name];
  }, [location.pathname, navItems]);

  const userInitial = (currentUser?.fullName || currentUser?.username || 'A')
    .slice(0, 1)
    .toUpperCase();

  const navContent = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <BuildingSwitcher />
      <Box component="nav" aria-label={t('nav:primaryNav')} sx={{ flex: 1, overflowY: 'auto' }}>
        <List dense>
          {navItems.map((item) => {
            if (item.children && item.children.length > 0) {
              const parentSelected = item.children.some((c) => c.to === location.pathname);
              return (
                <Box key={item.to}>
                  <ListItem disablePadding sx={{ display: 'block' }}>
                    <ListItemButton
                      selected={parentSelected && !isReportsExpanded}
                      aria-expanded={isReportsExpanded}
                      onClick={() =>
                        setReportsToggle({ open: !isReportsExpanded, forPath: location.pathname })
                      }
                    >
                      <ListItemIcon>{item.icon}</ListItemIcon>
                      <ListItemText primary={item.label} />
                      {isReportsExpanded ? (
                        <ExpandLessIcon fontSize="small" color="action" />
                      ) : (
                        <ExpandMoreIcon fontSize="small" color="action" />
                      )}
                    </ListItemButton>
                  </ListItem>
                  <Collapse in={isReportsExpanded} timeout="auto" unmountOnExit>
                    <List component="div" disablePadding dense sx={{ py: 0.25 }}>
                      {item.children.map((child) => {
                        const childSelected = location.pathname === child.to;
                        return (
                          <ListItem key={child.to} disablePadding sx={{ display: 'block' }}>
                            <ListItemButton
                              component={NavLink}
                              to={child.to}
                              selected={childSelected}
                              onClick={() => setMobileNavOpen(false)}
                              sx={{ pl: 4.5 }}
                            >
                              <ListItemIcon>{child.icon}</ListItemIcon>
                              <ListItemText primary={child.label} />
                            </ListItemButton>
                          </ListItem>
                        );
                      })}
                    </List>
                  </Collapse>
                </Box>
              );
            }

            const selected = location.pathname === item.to;
            return (
              <ListItem key={item.to} disablePadding sx={{ display: 'block' }}>
                <ListItemButton
                  component={NavLink}
                  to={item.to}
                  selected={selected}
                  disabled={item.upcoming}
                  onClick={() => setMobileNavOpen(false)}
                >
                  <ListItemIcon>{item.icon}</ListItemIcon>
                  <ListItemText primary={item.label} />
                  {item.upcoming ? (
                    <Chip label={t('nav:soon')} size="small" variant="outlined" />
                  ) : null}
                </ListItemButton>
              </ListItem>
            );
          })}
        </List>
      </Box>
      {currentUser ? (
        <Box
          sx={{
            p: 2,
            borderTop: 1,
            borderColor: 'divider',
            display: 'flex',
            alignItems: 'center',
            gap: 1.25,
          }}
        >
          <Avatar
            sx={{
              width: 36,
              height: 36,
              fontSize: '0.875rem',
              fontWeight: 600,
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
            }}
          >
            {userInitial}
          </Avatar>
          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 500, lineHeight: '16px' }} noWrap>
              {currentUser.fullName}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap>
              {t(`common:status.${currentUser.role}`, currentUser.role)}
            </Typography>
          </Box>
          <Tooltip title={t('nav:signOut')}>
            <IconButton
              size="small"
              aria-label={t('nav:signOut')}
              onClick={() => void handleLogout()}
            >
              <LogoutIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      ) : null}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <button
        type="button"
        className="skip-link"
        onClick={() => {
          document.getElementById('main-content')?.focus();
        }}
      >
        {t('nav:skipToContent')}
      </button>

      <AppBar
        position="fixed"
        sx={{
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          ml: { md: `${DRAWER_WIDTH}px` },
        }}
      >
        <Toolbar sx={{ minHeight: { xs: 56, sm: 60 }, px: { xs: 2, sm: 3 } }}>
          <IconButton
            color="inherit"
            size="small"
            aria-label={t('nav:openMenu')}
            aria-expanded={mobileNavOpen}
            edge="start"
            onClick={() => setMobileNavOpen(!mobileNavOpen)}
            sx={{ mr: 1.5, display: { md: 'none' } }}
          >
            <MenuIcon fontSize="small" />
          </IconButton>
          <Breadcrumbs
            aria-label={t('nav:breadcrumbAria')}
            separator={<NavigateNextRoundedIcon fontSize="small" />}
            sx={{ flexGrow: 1, minWidth: 0 }}
          >
            <Typography
              variant="body1"
              color="text.secondary"
              sx={{ display: { xs: 'none', sm: 'block' } }}
              noWrap
            >
              {activeBuilding ? activeBuilding.name : t('nav:dashboard')}
            </Typography>
            {breadcrumbTrail.map((crumb, index) => {
              const isLast = index === breadcrumbTrail.length - 1;
              return (
                <Typography
                  key={crumb}
                  variant="body1"
                  color={isLast ? undefined : 'text.secondary'}
                  sx={{
                    color: isLast ? 'text.primary' : undefined,
                    fontWeight: isLast ? 600 : 400,
                    display: isLast ? 'block' : { xs: 'none', sm: 'block' },
                  }}
                  noWrap
                >
                  {crumb}
                </Typography>
              );
            })}
          </Breadcrumbs>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            {currentUser ? (
              <Chip
                label={t(`common:status.${currentUser.role}`, currentUser.role)}
                size="small"
                sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
              />
            ) : null}
            <PaymentRemindersBell />
            <LanguageSwitcher compact />
            <Tooltip title={themeLabel}>
              <IconButton
                color="inherit"
                size="small"
                aria-label={themeLabel}
                onClick={() => setThemePreference(NEXT_THEME_PREFERENCE[themePreference])}
              >
                <ThemeIcon preference={themePreference} />
              </IconButton>
            </Tooltip>
          </Stack>
        </Toolbar>
      </AppBar>

      <Box component="aside" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
        <Drawer
          variant="temporary"
          open={mobileNavOpen}
          onClose={() => setMobileNavOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: 'block', md: 'none' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: DRAWER_WIDTH },
          }}
        >
          {navContent}
        </Drawer>
        <Drawer
          variant="permanent"
          open
          sx={{
            display: { xs: 'none', md: 'block' },
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: DRAWER_WIDTH,
              borderRight: 1,
              borderColor: 'divider',
            },
          }}
        >
          {navContent}
        </Drawer>
      </Box>

      <Box
        component="main"
        id="main-content"
        tabIndex={-1}
        sx={{
          flexGrow: 1,
          p: { xs: 2, sm: 3 },
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          outline: 'none',
        }}
      >
        <Toolbar sx={{ minHeight: { xs: 56, sm: 60 } }} />
        <Box sx={{ width: '100%', maxWidth: { sm: '100%', md: '1700px' }, mx: 'auto' }}>
          {children}
        </Box>
      </Box>
    </Box>
  );
}
