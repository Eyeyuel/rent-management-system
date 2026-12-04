import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import {
  Box,
  Card,
  CardContent,
  Chip,
  Grid,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import type { BuildingRecord } from '@rent/shared-types';
import { useTranslation } from 'react-i18next';

interface BuildingSummaryCardsProps {
  buildings: BuildingRecord[];
  selectedBuildingId: string;
  canManage: boolean;
  canDelete: boolean;
  onSelectBuilding: (buildingId: string) => void;
  onEditBuilding: (building: BuildingRecord) => void;
  onDeleteBuilding: (building: BuildingRecord) => void;
}

export function BuildingSummaryCards({
  buildings,
  selectedBuildingId,
  canManage,
  canDelete,
  onSelectBuilding,
  onEditBuilding,
  onDeleteBuilding,
}: BuildingSummaryCardsProps) {
  const { t } = useTranslation('buildings');
  const selectable = buildings.length > 1;

  return (
    <Grid container spacing={2}>
      {buildings.map((building) => {
        const selected = selectedBuildingId === building.id;
        return (
          <Grid key={building.id} size={{ xs: 12, sm: 6, md: 4 }}>
            <Card
              variant={selected ? 'elevation' : 'outlined'}
              sx={{
                borderColor: selected ? 'primary.main' : undefined,
                cursor: selectable ? 'pointer' : 'default',
              }}
              onClick={selectable ? () => onSelectBuilding(selected ? '' : building.id) : undefined}
            >
              <CardContent>
                <Stack
                  direction="row"
                  sx={{ justifyContent: 'space-between', alignItems: 'start' }}
                >
                  <Box>
                    <Typography variant="subtitle2" color="primary">
                      {building.code}
                    </Typography>
                    <Typography variant="h3" component="h2">
                      {building.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {building.address} • {t('summary.floors', { count: building.totalFloors })}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={0.5}>
                    {canManage ? (
                      <Tooltip title={t('tooltips.editBuilding')}>
                        <IconButton
                          size="small"
                          aria-label={t('summary.editAria', { name: building.name })}
                          onClick={(event) => {
                            event.stopPropagation();
                            onEditBuilding(building);
                          }}
                        >
                          <EditOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    ) : null}
                    {canDelete ? (
                      <Tooltip title={t('tooltips.deleteBuilding')}>
                        <IconButton
                          size="small"
                          aria-label={t('summary.deleteAria', { name: building.name })}
                          onClick={(event) => {
                            event.stopPropagation();
                            onDeleteBuilding(building);
                          }}
                          sx={{ color: 'text.secondary', '&:hover': { color: 'error.main' } }}
                        >
                          <DeleteOutlineOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    ) : null}
                  </Stack>
                </Stack>
                <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: 'wrap' }} useFlexGap>
                  <Chip
                    size="small"
                    label={t('summary.roomsBadge', { count: building.roomCount })}
                    variant="outlined"
                  />
                  <Chip
                    size="small"
                    label={t('summary.occupiedBadge', { count: building.occupiedRoomCount })}
                    color="primary"
                  />
                  <Chip
                    size="small"
                    label={t('summary.vacantBadge', { count: building.vacantRoomCount })}
                    color="success"
                  />
                  {building.defaultVatEnabled ? (
                    <Chip size="small" label={t('summary.vatBadge')} variant="outlined" />
                  ) : null}
                  {building.defaultWithholdingRateBps > 0 ? (
                    <Chip
                      size="small"
                      label={t('summary.withholdingBadge', {
                        rate: building.defaultWithholdingRateBps / 100,
                      })}
                      variant="outlined"
                    />
                  ) : null}
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        );
      })}
    </Grid>
  );
}
