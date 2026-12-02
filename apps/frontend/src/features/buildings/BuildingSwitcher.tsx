import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ApartmentIcon from '@mui/icons-material/Apartment';
import UnfoldMoreRoundedIcon from '@mui/icons-material/UnfoldMoreRounded';
import ViewModuleRoundedIcon from '@mui/icons-material/ViewModuleRounded';
import {
  Avatar,
  Box,
  Divider,
  ListItemAvatar,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  MenuItem,
  Select,
  type SelectChangeEvent,
  Stack,
  Typography,
} from '@mui/material';
import { APP_CONFIG } from '@rent/shared-config';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { buildingsService } from '../../services/buildings.service.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { useAppStore } from '../../stores/app-store.ts';
import { BuildingFormDialog } from './BuildingFormDialog.tsx';

const ADD_BUILDING_VALUE = '__add_building__';
const SWITCH_PICKER_VALUE = '__switch_picker__';

export function BuildingSwitcher() {
  const { t } = useTranslation(['dashboard', 'nav']);
  const queryClient = useQueryClient();
  const sessionToken = useAppStore((state) => state.sessionToken);
  const activeBuildingId = useAppStore((state) => state.activeBuildingId);
  const setActiveBuildingId = useAppStore((state) => state.setActiveBuildingId);
  const setMobileNavOpen = useAppStore((state) => state.setMobileNavOpen);
  const [addOpen, setAddOpen] = useState(false);

  const buildingsQuery = useQuery({
    queryKey: queryKeys.buildings,
    queryFn: () => buildingsService.listBuildings(),
    enabled: Boolean(sessionToken),
  });

  const buildings = buildingsQuery.data ?? [];
  const selectedBuilding = buildings.find((b) => b.id === activeBuildingId) ?? buildings[0] ?? null;

  const handleChange = (event: SelectChangeEvent<string>) => {
    const value = event.target.value;
    if (value === ADD_BUILDING_VALUE) {
      setAddOpen(true);
      return;
    }
    if (value === SWITCH_PICKER_VALUE) {
      setActiveBuildingId(null);
      setMobileNavOpen(false);
      return;
    }
    setActiveBuildingId(value);
    setMobileNavOpen(false);
  };

  if (buildings.length === 0) {
    return (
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
            {t('nav:offlineSuite')}
          </Typography>
        </Box>
      </Stack>
    );
  }

  return (
    <Box sx={{ p: 1.5, borderBottom: 1, borderColor: 'divider' }}>
      <Select
        fullWidth
        size="small"
        value={selectedBuilding?.id ?? ''}
        onChange={handleChange}
        IconComponent={UnfoldMoreRoundedIcon}
        inputProps={{ 'aria-label': t('dashboard:switcher.ariaLabel') }}
        renderValue={() =>
          selectedBuilding ? (
            <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
              <Avatar
                variant="rounded"
                sx={{
                  width: 28,
                  height: 28,
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  bgcolor: 'primary.main',
                  color: 'primary.contrastText',
                  flexShrink: 0,
                }}
              >
                {selectedBuilding.code.slice(0, 3).toUpperCase()}
              </Avatar>
              <Box sx={{ minWidth: 0, textAlign: 'left' }}>
                <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.2 }} noWrap>
                  {selectedBuilding.name}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: 'block', lineHeight: 1.15 }}
                  noWrap
                >
                  {t('dashboard:gate.roomsCount', { count: selectedBuilding.roomCount })}
                </Typography>
              </Box>
            </Stack>
          ) : (
            t('dashboard:switcher.noBuildings')
          )
        }
        sx={{
          bgcolor: 'background.paper',
          '& .MuiSelect-select': {
            py: 0.75,
            px: 1.25,
            display: 'flex',
            alignItems: 'center',
          },
        }}
      >
        <ListSubheader sx={{ fontSize: '0.7rem', lineHeight: '28px' }}>
          {t('dashboard:switcher.activeProperty')}
        </ListSubheader>
        {buildings.map((building) => (
          <MenuItem key={building.id} value={building.id} sx={{ gap: 1, py: 0.75 }}>
            <ListItemAvatar sx={{ minWidth: 36 }}>
              <Avatar
                variant="rounded"
                sx={{
                  width: 28,
                  height: 28,
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  bgcolor:
                    building.id === selectedBuilding?.id ? 'primary.main' : 'action.selected',
                  color:
                    building.id === selectedBuilding?.id ? 'primary.contrastText' : 'text.primary',
                }}
              >
                {building.code.slice(0, 3).toUpperCase()}
              </Avatar>
            </ListItemAvatar>
            <ListItemText
              primary={building.name}
              secondary={`${building.code} • ${t('dashboard:gate.roomsCount', {
                count: building.roomCount,
              })}`}
              slotProps={{
                primary: { variant: 'body2', noWrap: true, sx: { fontWeight: 600 } },
                secondary: { variant: 'caption', noWrap: true },
              }}
            />
          </MenuItem>
        ))}
        <Divider sx={{ my: 0.5 }} />
        <MenuItem value={ADD_BUILDING_VALUE}>
          <ListItemIcon sx={{ minWidth: 32 }}>
            <AddRoundedIcon fontSize="small" color="primary" />
          </ListItemIcon>
          <ListItemText
            primary={t('dashboard:switcher.addBuilding')}
            slotProps={{
              primary: { variant: 'body2', sx: { fontWeight: 500, color: 'primary.main' } },
            }}
          />
        </MenuItem>
        {buildings.length > 1 ? (
          <MenuItem value={SWITCH_PICKER_VALUE}>
            <ListItemIcon sx={{ minWidth: 32 }}>
              <ViewModuleRoundedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText
              primary={t('dashboard:switcher.switchToPicker')}
              slotProps={{
                primary: { variant: 'body2' },
              }}
            />
          </MenuItem>
        ) : null}
      </Select>

      <BuildingFormDialog
        open={addOpen}
        editingBuilding={null}
        onClose={() => setAddOpen(false)}
        onSaved={async (saved) => {
          await queryClient.invalidateQueries({ queryKey: queryKeys.buildings });
          setActiveBuildingId(saved.id);
        }}
      />
    </Box>
  );
}
