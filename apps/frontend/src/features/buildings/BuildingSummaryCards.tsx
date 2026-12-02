import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { Box, Card, CardContent, Chip, Grid, IconButton, Stack, Typography } from '@mui/material';
import type { BuildingRecord } from '@rent/shared-types';
import { useTranslation } from 'react-i18next';

interface BuildingSummaryCardsProps {
  buildings: BuildingRecord[];
  selectedBuildingId: string;
  canManage: boolean;
  canArchive: boolean;
  onSelectBuilding: (buildingId: string) => void;
  onEditBuilding: (building: BuildingRecord) => void;
  onArchiveBuilding: (building: BuildingRecord) => void;
}

export function BuildingSummaryCards({
  buildings,
  selectedBuildingId,
  canManage,
  canArchive,
  onSelectBuilding,
  onEditBuilding,
  onArchiveBuilding,
}: BuildingSummaryCardsProps) {
  const { t } = useTranslation('buildings');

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
                cursor: 'pointer',
              }}
              onClick={() => onSelectBuilding(selected ? '' : building.id)}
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
                    ) : null}
                    {canArchive ? (
                      <IconButton
                        size="small"
                        aria-label={t('summary.archiveAria', { name: building.name })}
                        onClick={(event) => {
                          event.stopPropagation();
                          onArchiveBuilding(building);
                        }}
                      >
                        <ArchiveOutlinedIcon fontSize="small" />
                      </IconButton>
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
