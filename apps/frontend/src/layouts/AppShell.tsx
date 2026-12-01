import ApartmentIcon from '@mui/icons-material/Apartment';
import AssessmentIcon from '@mui/icons-material/Assessment';
import BackupIcon from '@mui/icons-material/Backup';
import BrightnessAutoIcon from '@mui/icons-material/BrightnessAuto';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import LogoutIcon from '@mui/icons-material/Logout';
import MenuIcon from '@mui/icons-material/Menu';
import MonitorHeartIcon from '@mui/icons-material/MonitorHeart';
import NavigateNextRoundedIcon from '@mui/icons-material/NavigateNextRounded';
import PeopleIcon from '@mui/icons-material/People';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import {
  AppBar,
  Avatar,
  Box,
  Breadcrumbs,
  Chip,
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
import { NavLink, useLocation } from 'react-router-dom';
import { authService } from '../services/auth.service.ts';
import { type ThemePreference, useAppStore } from '../stores/app-store.ts';
import { LAYOUT_TOKENS } from '../theme/tokens.ts';

const DRAWER_WIDTH = LAYOUT_TOKENS.drawerWidth;

interface NavItem {
  label: string;
  to: string;
  icon: ReactNode;
  upcoming?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'System Status', to: '/', icon: <MonitorHeartIcon fontSize="small" /> },
  {
    label: 'Buildings & Rooms',
    to: '/buildings',
    icon: <ApartmentIcon fontSize="small" />,
  },
  {
    label: 'Tenants & Leases',
    to: '/tenants',
    icon: <PeopleIcon fontSize="small" />,
  },
  {
    label: 'Payments & Ledger',
    to: '/payments',
    icon: <ReceiptLongIcon fontSize="small" />,
  },
  {
    label: 'Reports & Exports',
    to: '/reports',
    icon: <AssessmentIcon fontSize="small" />,
  },
  {
    label: 'Backups & Settings',
    to: '/settings',
    icon: <BackupIcon fontSize="small" />,
  },
];

const NEXT_THEME_PREFERENCE: Record<ThemePreference, ThemePreference> = {
  system: 'light',
  light: 'dark',
  dark: 'system',
};

const THEME_LABEL: Record<ThemePreference, string> = {
  system: 'Theme: System (click to switch to Light)',
  light: 'Theme: Light (click to switch to Dark)',
  dark: 'Theme: Dark (click to switch to System)',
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
  const location = useLocation();
  const themePreference = useAppStore((state) => state.themePreference);
  const setThemePreference = useAppStore((state) => state.setThemePreference);
  const mobileNavOpen = useAppStore((state) => state.mobileNavOpen);
  const setMobileNavOpen = useAppStore((state) => state.setMobileNavOpen);
  const currentUser = useAppStore((state) => state.currentUser);
  const clearAuthSession = useAppStore((state) => state.clearAuthSession);

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch {
      // Clear local session even if backend already closed
    } finally {
      clearAuthSession();
    }
  };

  const activeNavTitle =
    NAV_ITEMS.find((item) => item.to === location.pathname)?.label ?? APP_CONFIG.name;

  const userInitial = (currentUser?.fullName || currentUser?.username || 'A')
    .slice(0, 1)
    .toUpperCase();

  const navContent = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Stack
        direction="row"
        spacing={1.25}
        sx={{ px: 1.75, py: 1.5, alignItems: 'center', borderBottom: 1, borderColor: 'divider' }}
      >
        <Box
          aria-hidden="true"
          sx={{
            width: '1.75rem',
            height: '1.75rem',
            flexShrink: 0,
            borderRadius: '999px',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            backgroundImage:
              'linear-gradient(135deg, hsl(210, 98%, 60%) 0%, hsl(210, 100%, 35%) 100%)',
            color: 'hsla(210, 100%, 95%, 0.95)',
            border: '1px solid hsl(210, 100%, 55%)',
            boxShadow: 'inset 0 2px 5px rgba(255, 255, 255, 0.3)',
          }}
        >
          <ApartmentIcon sx={{ fontSize: '1rem' }} />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.2 }} noWrap>
            {APP_CONFIG.name}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }} noWrap>
            Offline Property Suite
          </Typography>
        </Box>
      </Stack>
      <Box component="nav" aria-label="Primary" sx={{ flex: 1, overflowY: 'auto' }}>
        <List dense>
          {NAV_ITEMS.map((item) => {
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
                  {item.upcoming ? <Chip label="Soon" size="small" variant="outlined" /> : null}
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
              {currentUser.role}
            </Typography>
          </Box>
          <Tooltip title="Sign Out">
            <IconButton size="small" aria-label="Sign Out" onClick={() => void handleLogout()}>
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
        Skip to main content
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
            aria-label="Open menu"
            aria-expanded={mobileNavOpen}
            edge="start"
            onClick={() => setMobileNavOpen(!mobileNavOpen)}
            sx={{ mr: 1.5, display: { md: 'none' } }}
          >
            <MenuIcon fontSize="small" />
          </IconButton>
          <Breadcrumbs
            aria-label="breadcrumb"
            separator={<NavigateNextRoundedIcon fontSize="small" />}
            sx={{ flexGrow: 1, minWidth: 0 }}
          >
            <Typography
              variant="body1"
              color="text.secondary"
              sx={{ display: { xs: 'none', sm: 'block' } }}
            >
              Dashboard
            </Typography>
            <Typography variant="body1" sx={{ color: 'text.primary', fontWeight: 600 }} noWrap>
              {activeNavTitle}
            </Typography>
          </Breadcrumbs>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            {currentUser ? (
              <Chip
                label={currentUser.role}
                size="small"
                sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
              />
            ) : null}
            <Tooltip title={THEME_LABEL[themePreference]}>
              <IconButton
                color="inherit"
                size="small"
                aria-label={THEME_LABEL[themePreference]}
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
