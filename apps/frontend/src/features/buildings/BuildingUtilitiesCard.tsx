import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import type { BuildingRecord, UtilityTemplateRecord } from '@rent/shared-types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDeleteDialog, useToast } from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { buildingsService } from '../../services/buildings.service.ts';
import {
  invalidateFinanceGraph,
  invalidateLeasingGraph,
  invalidatePropertyGraph,
  queryKeys,
} from '../../services/query-keys.ts';
import { UtilityTemplateDialog } from './UtilityTemplateDialog.tsx';

interface BuildingUtilitiesCardProps {
  building: BuildingRecord | null;
  canManage: boolean;
}

export function BuildingUtilitiesCard({ building, canManage }: BuildingUtilitiesCardProps) {
  const { t } = useTranslation('buildings');
  const formatMoney = useFormatMoney();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingUtility, setEditingUtility] = useState<UtilityTemplateRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UtilityTemplateRecord | null>(null);

  const utilitiesQuery = useQuery({
    queryKey: queryKeys.buildingUtilities(building?.id),
    queryFn: () => buildingsService.listUtilities(building!.id),
    enabled: Boolean(building?.id),
  });

  if (!building) {
    return (
      <Card variant="outlined">
        <CardContent>
          <Typography variant="h3" component="h2">
            {t('utilities.title')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {t('utilities.selectBuildingHint')}
          </Typography>
        </CardContent>
      </Card>
    );
  }

  const utilities = utilitiesQuery.data ?? [];

  const handleDeleteUtility = async (item: UtilityTemplateRecord) => {
    try {
      await buildingsService.archiveUtility(item.id);
      showToast(t('utilities.toasts.deleted', { name: item.name }), 'success');
      await invalidatePropertyGraph(queryClient);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('utilities.toasts.deleteError'), 'error');
    }
  };

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 2 }}
        >
          <Box>
            <Typography variant="h3" component="h2">
              {t('utilities.title')}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t('utilities.subtitle', { name: building.name })}
            </Typography>
          </Box>
          {canManage ? (
            <Button
              size="small"
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={() => {
                setEditingUtility(null);
                setDialogOpen(true);
              }}
            >
              {t('utilities.addUtility')}
            </Button>
          ) : null}
        </Stack>

        {utilities.length === 0 ? (
          <Box
            sx={{
              p: 2.5,
              borderRadius: 1.5,
              border: 1,
              borderColor: 'divider',
              bgcolor: 'background.default',
            }}
          >
            <Typography variant="subtitle2">{t('utilities.noUtilitiesTitle')}</Typography>
            <Typography variant="body2" color="text.secondary">
              {t('utilities.noUtilitiesDesc')}
            </Typography>
          </Box>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t('utilities.columns.name')}</TableCell>
                <TableCell>{t('utilities.columns.category')}</TableCell>
                <TableCell>{t('utilities.columns.billingMode')}</TableCell>
                <TableCell align="right">{t('utilities.columns.rateOrAmount')}</TableCell>
                <TableCell>{t('utilities.columns.status')}</TableCell>
                {canManage ? (
                  <TableCell align="right">{t('utilities.columns.actions')}</TableCell>
                ) : null}
              </TableRow>
            </TableHead>
            <TableBody>
              {utilities.map((item) => {
                const rateDisplay =
                  item.billingMode === 'PER_SQM'
                    ? t('utilities.perUnitRate', {
                        rate: formatMoney(item.unitRateCents),
                        unit: item.unitLabel || 'm²',
                      })
                    : formatMoney(item.defaultAmountCents);

                return (
                  <TableRow key={item.id}>
                    <TableCell sx={{ fontWeight: 500 }}>{item.name}</TableCell>
                    <TableCell>
                      {item.lineType === 'SERVICE_FEE'
                        ? t('utilities.categories.SERVICE_FEE')
                        : t('utilities.categories.UTILITY')}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        variant="outlined"
                        label={t(`utilities.modes.${item.billingMode}`)}
                      />
                    </TableCell>
                    <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                      {rateDisplay}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        color={item.isActive ? 'success' : 'default'}
                        label={
                          item.isActive
                            ? t('utilities.statusActive')
                            : t('utilities.statusInactive')
                        }
                      />
                    </TableCell>
                    {canManage ? (
                      <TableCell align="right">
                        <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end' }}>
                          <Tooltip title={t('utilities.editUtility')}>
                            <IconButton
                              size="small"
                              onClick={() => {
                                setEditingUtility(item);
                                setDialogOpen(true);
                              }}
                            >
                              <EditOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title={t('utilities.deleteUtility')}>
                            <IconButton
                              size="small"
                              aria-label={t('utilities.deleteUtility')}
                              onClick={() => setDeleteTarget(item)}
                              sx={{
                                color: 'text.secondary',
                                '&:hover': { color: 'error.main' },
                              }}
                            >
                              <DeleteOutlineOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        <UtilityTemplateDialog
          open={dialogOpen}
          buildingId={building.id}
          editingUtility={editingUtility}
          onClose={() => {
            setDialogOpen(false);
            setEditingUtility(null);
          }}
          onSaved={async () => {
            await Promise.all([
              invalidatePropertyGraph(queryClient),
              invalidateLeasingGraph(queryClient),
              invalidateFinanceGraph(queryClient),
            ]);
          }}
        />

        <ConfirmDeleteDialog
          open={Boolean(deleteTarget)}
          title={t('utilities.deleteConfirm.title')}
          itemLabel={deleteTarget?.name}
          description={t('utilities.deleteConfirm.description', {
            name: deleteTarget?.name ?? '',
          })}
          onClose={() => setDeleteTarget(null)}
          onConfirm={async () => {
            if (!deleteTarget) return;
            await handleDeleteUtility(deleteTarget);
          }}
        />
      </CardContent>
    </Card>
  );
}
