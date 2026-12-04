import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ApartmentIcon from '@mui/icons-material/Apartment';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import LogoutIcon from '@mui/icons-material/Logout';
import {
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Divider,
  Grid,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { APP_CONFIG } from '@rent/shared-config';
import type { BuildingRecord } from '@rent/shared-types';
import { type CreateBuildingInput, createBuildingSchema } from '@rent/shared-validation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import {
  ErrorState,
  FormTextField,
  LanguageSwitcher,
  LoadingState,
  useToast,
} from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { authService } from '../../services/auth.service.ts';
import { buildingsService } from '../../services/buildings.service.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { useAppStore } from '../../stores/app-store.ts';
import { BuildingFormDialog } from './BuildingFormDialog.tsx';

type BuildingFormInput = z.input<typeof createBuildingSchema>;

export function BuildingGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation(['dashboard', 'buildings', 'nav']);
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const sessionToken = useAppStore((state) => state.sessionToken);
  const activeBuildingId = useAppStore((state) => state.activeBuildingId);
  const setActiveBuildingId = useAppStore((state) => state.setActiveBuildingId);
  const clearAuthSession = useAppStore((state) => state.clearAuthSession);

  const [stayInOnboarding, setStayInOnboarding] = useState(false);
  const [addDialogOpen, setAddDialogOpen] = useState(false);

  const buildingsQuery = useQuery({
    queryKey: queryKeys.buildings,
    queryFn: () => buildingsService.listBuildings(),
  });

  const buildings = buildingsQuery.data ?? [];

  useEffect(() => {
    if (
      !sessionToken ||
      buildingsQuery.isLoading ||
      buildingsQuery.isError ||
      !buildingsQuery.data
    ) {
      return;
    }

    const list = buildingsQuery.data;
    if (list.length === 0) {
      if (activeBuildingId) {
        setActiveBuildingId(null);
      }
      return;
    }

    if (stayInOnboarding) {
      return;
    }

    if (activeBuildingId && !list.some((b) => b.id === activeBuildingId)) {
      setActiveBuildingId(null);
      return;
    }

    if (!activeBuildingId && list.length === 1 && list[0]) {
      setActiveBuildingId(list[0].id);
    }
  }, [
    activeBuildingId,
    buildingsQuery.data,
    buildingsQuery.isError,
    buildingsQuery.isLoading,
    sessionToken,
    setActiveBuildingId,
    stayInOnboarding,
  ]);

  const {
    control,
    handleSubmit,
    reset,
    watch,
    setFocus,
    formState: { isSubmitting },
  } = useZodForm<CreateBuildingInput, BuildingFormInput>(createBuildingSchema, {
    defaultValues: {
      name: '',
      code: '',
      address: '',
      totalFloors: 1,
    },
  });

  const [watchedName, watchedCode, watchedAddress] = watch(['name', 'code', 'address']);
  const hasFormDraft = Boolean(
    watchedName?.trim() || watchedCode?.trim() || watchedAddress?.trim(),
  );
  const willSubmitOnContinue = buildings.length === 0 || hasFormDraft;

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch {
      // Ignore backend errors on logout cleanup
    } finally {
      clearAuthSession();
    }
  };

  const handleSaveAndAddAnother = async (values: CreateBuildingInput) => {
    try {
      setStayInOnboarding(true);
      await buildingsService.createBuilding(values);
      showToast(t('buildings:toasts.buildingAdded'), 'success');
      reset({ name: '', code: '', address: '', totalFloors: 1 });
      await queryClient.invalidateQueries({ queryKey: queryKeys.buildings });
      setFocus('name');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('buildings:toasts.buildingSaveError'),
        'error',
      );
    }
  };

  const handleSaveAndContinue = async (values: CreateBuildingInput) => {
    try {
      const created = await buildingsService.createBuilding(values);
      showToast(t('buildings:toasts.buildingAdded'), 'success');
      reset({ name: '', code: '', address: '', totalFloors: 1 });
      setStayInOnboarding(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.buildings });
      setActiveBuildingId(created.id);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('buildings:toasts.buildingSaveError'),
        'error',
      );
    }
  };

  const handleContinueFromOnboarding = () => {
    setStayInOnboarding(false);
    if (buildings.length === 1 && buildings[0]) {
      setActiveBuildingId(buildings[0].id);
    }
  };

  const isOnboarding = stayInOnboarding || buildings.length === 0;
  const hasValidActiveBuilding =
    Boolean(activeBuildingId) && buildings.some((b) => b.id === activeBuildingId);

  if (buildingsQuery.isSuccess && !isOnboarding && hasValidActiveBuilding) {
    return <>{children}</>;
  }

  return (
    <Box
      component="main"
      id="main-content"
      sx={{
        minHeight: '100vh',
        bgcolor: 'background.default',
        py: { xs: 3, md: 5 },
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Container maxWidth="lg">
        <Stack
          direction="row"
          spacing={2}
          sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 4 }}
        >
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Avatar
              sx={{
                bgcolor: 'primary.main',
                color: 'primary.contrastText',
                width: 40,
                height: 40,
              }}
            >
              <ApartmentIcon fontSize="small" />
            </Avatar>
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, lineHeight: 1.2 }}>
                {APP_CONFIG.name}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {t('nav:offlineSuite')}
              </Typography>
            </Box>
          </Stack>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <LanguageSwitcher compact />
            <Tooltip title={t('nav:signOut')}>
              <IconButton
                size="small"
                aria-label={t('nav:signOut')}
                onClick={() => void handleLogout()}
              >
                <LogoutIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Stack>
        </Stack>

        {buildingsQuery.isLoading ? (
          <Card variant="outlined">
            <CardContent sx={{ p: 4 }}>
              <LoadingState message={t('dashboard:gate.loading')} />
            </CardContent>
          </Card>
        ) : buildingsQuery.isError ? (
          <Card variant="outlined">
            <CardContent sx={{ p: 4 }}>
              <ErrorState
                title={t('dashboard:gate.loadError')}
                message={
                  buildingsQuery.error instanceof Error
                    ? buildingsQuery.error.message
                    : t('dashboard:gate.loadError')
                }
                onRetry={() => void buildingsQuery.refetch()}
              />
            </CardContent>
          </Card>
        ) : isOnboarding ? (
          <Grid container spacing={3} sx={{ alignItems: 'flex-start' }}>
            <Grid size={{ xs: 12, lg: 7 }}>
              <Card variant="outlined">
                <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
                  <Stack spacing={2.5}>
                    <Box>
                      <Chip
                        label={t('dashboard:gate.onboardingBadge')}
                        size="small"
                        color="primary"
                        variant="outlined"
                        sx={{ mb: 1.25 }}
                      />
                      <Typography variant="h2" component="h1" gutterBottom>
                        {t('dashboard:gate.onboardingTitle')}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {t('dashboard:gate.onboardingSubtitle')}
                      </Typography>
                    </Box>

                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.25,
                        px: 1.75,
                        py: 1.25,
                        borderRadius: 1.5,
                        bgcolor: 'action.hover',
                        border: 1,
                        borderColor: 'divider',
                      }}
                    >
                      <InfoOutlinedIcon color="primary" fontSize="small" sx={{ flexShrink: 0 }} />
                      <Typography variant="caption" color="text.secondary">
                        {t('dashboard:gate.onboardingAlert')}
                      </Typography>
                    </Box>

                    <Stack
                      component="form"
                      spacing={2}
                      onSubmit={(event) => {
                        if (willSubmitOnContinue) {
                          void handleSubmit(handleSaveAndContinue)(event);
                        } else {
                          event.preventDefault();
                          handleContinueFromOnboarding();
                        }
                      }}
                    >
                      <FormTextField
                        name="name"
                        control={control}
                        label={t('buildings:form.buildingName')}
                        required
                      />
                      <Grid container spacing={2}>
                        <Grid size={{ xs: 12, sm: 7 }}>
                          <FormTextField
                            name="code"
                            control={control}
                            label={t('buildings:form.buildingCode')}
                            placeholder="BLD-A"
                            required
                          />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 5 }}>
                          <FormTextField
                            name="totalFloors"
                            control={control}
                            label={t('buildings:form.totalFloors')}
                            helperText={t('buildings:form.totalFloorsHelper')}
                            type="number"
                            slotProps={{ htmlInput: { min: 0, max: 100, step: 1 } }}
                          />
                        </Grid>
                      </Grid>
                      <FormTextField
                        name="address"
                        control={control}
                        label={t('buildings:form.address')}
                        required
                      />
                      <Divider sx={{ pt: 0.5 }} />
                      <Stack
                        direction={{ xs: 'column-reverse', sm: 'row' }}
                        spacing={1.5}
                        sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}
                      >
                        <Button
                          type="button"
                          variant="outlined"
                          startIcon={<AddRoundedIcon />}
                          disabled={isSubmitting}
                          onClick={() => void handleSubmit(handleSaveAndAddAnother)()}
                          sx={{ whiteSpace: 'nowrap' }}
                        >
                          {t('dashboard:gate.saveAndAddAnother')}
                        </Button>
                        <Button
                          type={willSubmitOnContinue ? 'submit' : 'button'}
                          variant="contained"
                          endIcon={<ArrowForwardRoundedIcon />}
                          disabled={isSubmitting}
                          onClick={willSubmitOnContinue ? undefined : handleContinueFromOnboarding}
                          sx={{ whiteSpace: 'nowrap' }}
                        >
                          {isSubmitting
                            ? t('dashboard:gate.savingBuilding')
                            : willSubmitOnContinue
                              ? t('dashboard:gate.saveAndContinue')
                              : t('dashboard:gate.continueToDashboard')}
                        </Button>
                      </Stack>
                    </Stack>
                  </Stack>
                </CardContent>
              </Card>
            </Grid>

            <Grid size={{ xs: 12, lg: 5 }}>
              <Card variant="outlined">
                <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
                  <Stack spacing={2}>
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ justifyContent: 'space-between', alignItems: 'center' }}
                    >
                      <Typography variant="h3">
                        {t('dashboard:gate.buildingsAddedTitle', { count: buildings.length })}
                      </Typography>
                      <Chip
                        size="small"
                        label={buildings.length}
                        color={buildings.length > 0 ? 'success' : 'default'}
                        variant={buildings.length > 0 ? 'filled' : 'outlined'}
                      />
                    </Stack>
                    {buildings.length === 0 ? (
                      <Box
                        sx={{
                          p: 3,
                          borderRadius: 1.5,
                          border: '1px dashed',
                          borderColor: 'divider',
                          textAlign: 'center',
                        }}
                      >
                        <ApartmentIcon color="disabled" sx={{ fontSize: 32, mb: 1 }} />
                        <Typography variant="subtitle2" gutterBottom>
                          {t('buildings:summary.noBuildings')}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {t('dashboard:gate.buildingsEmptyHint')}
                        </Typography>
                      </Box>
                    ) : (
                      <Stack spacing={1.25}>
                        {buildings.map((b) => (
                          <Box
                            key={b.id}
                            sx={{
                              p: 1.5,
                              borderRadius: 1.5,
                              border: 1,
                              borderColor: 'divider',
                              bgcolor: 'background.default',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 1.5,
                            }}
                          >
                            <Avatar
                              variant="rounded"
                              sx={{
                                width: 32,
                                height: 32,
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                bgcolor: 'primary.main',
                                color: 'primary.contrastText',
                                flexShrink: 0,
                              }}
                            >
                              {b.code.slice(0, 3).toUpperCase()}
                            </Avatar>
                            <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                              <Typography variant="subtitle2" noWrap>
                                {b.name}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" noWrap>
                                {b.address} •{' '}
                                {t('dashboard:gate.floorsCount', { count: b.totalFloors })}
                              </Typography>
                            </Box>
                            <CheckCircleIcon color="success" fontSize="small" />
                          </Box>
                        ))}
                      </Stack>
                    )}
                  </Stack>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        ) : (
          <Stack spacing={3}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={2}
              sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}
            >
              <Box>
                <Chip
                  label={t('dashboard:gate.pickerBadge')}
                  size="small"
                  color="primary"
                  variant="outlined"
                  sx={{ mb: 1 }}
                />
                <Typography variant="h2" component="h1" gutterBottom>
                  {t('dashboard:gate.pickerTitle')}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {t('dashboard:gate.pickerSubtitle')}
                </Typography>
              </Box>
              <Button
                variant="outlined"
                startIcon={<AddRoundedIcon />}
                onClick={() => setAddDialogOpen(true)}
                sx={{ alignSelf: { xs: 'flex-start', sm: 'center' }, flexShrink: 0 }}
              >
                {t('dashboard:gate.addNewBuilding')}
              </Button>
            </Stack>

            <Grid container spacing={2}>
              {buildings.map((building: BuildingRecord) => (
                <Grid key={building.id} size={{ xs: 12, sm: 6, md: 4 }}>
                  <Card
                    variant="outlined"
                    sx={{
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      transition: 'border-color 0.15s ease',
                      '&:hover': { borderColor: 'primary.main' },
                    }}
                  >
                    <CardContent sx={{ p: 2.5, flexGrow: 1 }}>
                      <Stack spacing={1.5}>
                        <Stack
                          direction="row"
                          spacing={1.25}
                          sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                        >
                          <Avatar
                            variant="rounded"
                            sx={{
                              width: 36,
                              height: 36,
                              bgcolor: 'primary.main',
                              color: 'primary.contrastText',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                            }}
                          >
                            {building.code.slice(0, 3).toUpperCase()}
                          </Avatar>
                          <Chip
                            size="small"
                            variant="outlined"
                            label={t('dashboard:gate.floorsCount', {
                              count: building.totalFloors,
                            })}
                          />
                        </Stack>

                        <Box>
                          <Typography variant="h3" noWrap>
                            {building.name}
                          </Typography>
                          <Stack
                            direction="row"
                            spacing={0.5}
                            sx={{ alignItems: 'center', color: 'text.secondary', mt: 0.5 }}
                          >
                            <LocationOnOutlinedIcon sx={{ fontSize: '0.95rem' }} />
                            <Typography variant="caption" color="text.secondary" noWrap>
                              {building.address}
                            </Typography>
                          </Stack>
                        </Box>

                        <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                          <Chip
                            size="small"
                            label={t('dashboard:gate.roomsCount', { count: building.roomCount })}
                          />
                          <Chip
                            size="small"
                            color="success"
                            variant="outlined"
                            label={t('dashboard:gate.occupiedCount', {
                              count: building.occupiedRoomCount,
                            })}
                          />
                          <Chip
                            size="small"
                            color="info"
                            variant="outlined"
                            label={t('dashboard:gate.vacantCount', {
                              count: building.vacantRoomCount,
                            })}
                          />
                        </Stack>
                      </Stack>
                    </CardContent>
                    <Box sx={{ px: 2.5, pb: 2.5 }}>
                      <Button
                        fullWidth
                        variant="contained"
                        endIcon={<ArrowForwardRoundedIcon />}
                        onClick={() => setActiveBuildingId(building.id)}
                      >
                        {t('dashboard:gate.manageBuilding')}
                      </Button>
                    </Box>
                  </Card>
                </Grid>
              ))}
            </Grid>
          </Stack>
        )}

        <BuildingFormDialog
          open={addDialogOpen}
          editingBuilding={null}
          onClose={() => setAddDialogOpen(false)}
          onSaved={async (saved) => {
            await queryClient.invalidateQueries({ queryKey: queryKeys.buildings });
            setActiveBuildingId(saved.id);
          }}
        />
      </Container>
    </Box>
  );
}
