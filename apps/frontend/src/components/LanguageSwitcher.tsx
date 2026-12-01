import LanguageIcon from '@mui/icons-material/Language';
import {
  Button,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
} from '@mui/material';
import { SUPPORTED_LANGUAGES } from '@rent/shared-config';
import type { AppLanguage } from '@rent/shared-types';
import { type MouseEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../stores/app-store.ts';

interface LanguageSwitcherProps {
  compact?: boolean;
}

export function LanguageSwitcher({ compact = false }: LanguageSwitcherProps) {
  const { t } = useTranslation('nav');
  const language = useAppStore((state) => state.language);
  const setLanguage = useAppStore((state) => state.setLanguage);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  const activeEntry =
    SUPPORTED_LANGUAGES.find((entry) => entry.code === language) ?? SUPPORTED_LANGUAGES[0];

  const handleOpen = (event: MouseEvent<HTMLButtonElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handleSelect = (code: AppLanguage) => {
    setLanguage(code);
    handleClose();
  };

  return (
    <>
      <Tooltip title={t('languageSwitcherAria')}>
        <Button
          size="small"
          variant={compact ? 'text' : 'outlined'}
          color="inherit"
          startIcon={<LanguageIcon fontSize="small" />}
          aria-label={t('languageSwitcherAria')}
          aria-haspopup="menu"
          aria-expanded={Boolean(anchorEl)}
          onClick={handleOpen}
          sx={{
            minWidth: 0,
            px: compact ? 1 : 1.25,
            fontWeight: 500,
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          {activeEntry.nativeLabel}
        </Button>
      </Tooltip>
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {SUPPORTED_LANGUAGES.map((entry) => (
          <MenuItem
            key={entry.code}
            selected={entry.code === language}
            onClick={() => handleSelect(entry.code)}
          >
            <ListItemIcon sx={{ minWidth: 28 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {entry.code.toUpperCase()}
              </Typography>
            </ListItemIcon>
            <ListItemText primary={entry.nativeLabel} secondary={entry.label} />
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
