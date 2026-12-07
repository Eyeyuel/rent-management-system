import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import {
  Box,
  Button,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
} from '@mui/material';
import { SUPPORTED_LANGUAGES } from '@rent/shared-config';
import type { AppLanguage } from '@rent/shared-types';
import { type MouseEvent, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../stores/app-store.ts';

interface PrintLanguageMenuButtonProps {
  mode?: 'button' | 'icon';
  label?: string;
  tooltip?: string;
  menuTitle?: string;
  startIcon?: ReactNode;
  variant?: 'contained' | 'outlined' | 'text';
  color?: 'primary' | 'secondary' | 'success' | 'error' | 'warning' | 'inherit';
  size?: 'small' | 'medium';
  disabled?: boolean;
  onSelectLanguage: (lang: AppLanguage) => Promise<void> | void;
}

export function PrintLanguageMenuButton({
  mode = 'button',
  label,
  tooltip,
  menuTitle,
  startIcon,
  variant = 'outlined',
  color = 'primary',
  size = 'small',
  disabled = false,
  onSelectLanguage,
}: PrintLanguageMenuButtonProps) {
  const { t } = useTranslation('common');
  const activeLanguage = useAppStore((s) => s.language);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const open = Boolean(anchorEl);

  const handleOpen = (event: MouseEvent<HTMLButtonElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handleSelect = (lang: AppLanguage) => {
    handleClose();
    void onSelectLanguage(lang);
  };

  return (
    <>
      {mode === 'icon' ? (
        <Tooltip title={tooltip ?? t('actions.choosePdfLanguage')}>
          <span>
            <IconButton
              size="small"
              aria-label={tooltip ?? t('actions.choosePdfLanguage')}
              aria-haspopup="menu"
              aria-expanded={open}
              disabled={disabled}
              onClick={handleOpen}
            >
              {startIcon ?? <PrintOutlinedIcon fontSize="small" />}
            </IconButton>
          </span>
        </Tooltip>
      ) : (
        <Button
          size={size}
          variant={variant}
          color={color}
          startIcon={startIcon ?? <PrintOutlinedIcon />}
          endIcon={<ArrowDropDownIcon />}
          aria-haspopup="menu"
          aria-expanded={open}
          disabled={disabled}
          onClick={handleOpen}
        >
          {label}
        </Button>
      )}
      <Menu
        anchorEl={anchorEl}
        open={open}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      >
        <Box sx={{ px: 2, py: 0.75 }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
            {menuTitle ?? t('actions.choosePdfLanguage')}
          </Typography>
        </Box>
        <Divider />
        {SUPPORTED_LANGUAGES.map((entry) => (
          <MenuItem
            key={entry.code}
            selected={entry.code === activeLanguage}
            onClick={() => handleSelect(entry.code)}
          >
            <ListItemIcon sx={{ minWidth: 28 }}>
              {entry.code === activeLanguage ? (
                <CheckRoundedIcon fontSize="small" color="primary" />
              ) : null}
            </ListItemIcon>
            <ListItemText primary={entry.nativeLabel} secondary={entry.label} />
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
