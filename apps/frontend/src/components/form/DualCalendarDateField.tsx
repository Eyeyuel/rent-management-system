import { Box, Chip, FormHelperText, MenuItem, Stack, TextField, Typography } from '@mui/material';
import {
  type EthiopicDateParts,
  ethiopicToGregorianIso,
  getDaysInEthiopicMonth,
  getEthiopicMonthOptions,
  gregorianIsoToEthiopic,
} from '@rent/shared-utils';
import { useEffect, useId, useMemo, useState } from 'react';
import { type Control, Controller, type FieldPath, type FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { translateValidationMessage } from '../../i18n/translate-validation.ts';
import { useAppStore } from '../../stores/app-store.ts';

interface DualCalendarDateFieldProps<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues extends FieldValues = TFieldValues,
> {
  name: TName;
  control: Control<TFieldValues, unknown, TTransformedValues>;
  label: string;
  required?: boolean;
  disabled?: boolean;
  onDateChange?: (isoDate: string) => void;
}

interface DualCalendarRowProps {
  label: string;
  isoValue: string;
  errorMessage?: string;
  required?: boolean;
  disabled?: boolean;
  onIsoChange: (nextIso: string) => void;
  onBlur: () => void;
}

interface EcDraft {
  lastSyncedIso: string;
  month: number;
  day: string;
  year: string;
  ecError: string | null;
}

function buildEcDraft(iso: string): EcDraft {
  const parts: EthiopicDateParts | null = iso ? gregorianIsoToEthiopic(iso) : null;
  if (!parts) {
    return {
      lastSyncedIso: iso,
      month: 1,
      day: '',
      year: '',
      ecError: null,
    };
  }
  return {
    lastSyncedIso: iso,
    month: parts.month,
    day: String(parts.day),
    year: String(parts.year),
    ecError: null,
  };
}

function DualCalendarRow({
  label,
  isoValue,
  errorMessage,
  required,
  disabled,
  onIsoChange,
  onBlur,
}: DualCalendarRowProps) {
  const { t } = useTranslation(['tenants', 'common']);
  const language = useAppStore((s) => s.language);
  const groupId = useId();
  const normalizedIso = typeof isoValue === 'string' ? isoValue.slice(0, 10) : '';

  const [ecDraft, setEcDraft] = useState<EcDraft>(() => buildEcDraft(normalizedIso));

  useEffect(() => {
    setEcDraft((prev) => {
      if (prev.lastSyncedIso === normalizedIso) {
        return prev;
      }
      return buildEcDraft(normalizedIso);
    });
  }, [normalizedIso]);

  const monthOptions = useMemo(() => getEthiopicMonthOptions(language), [language]);

  const parsedYear = Number.parseInt(ecDraft.year, 10);
  const maxDaysInCurrentMonth =
    Number.isInteger(parsedYear) && parsedYear >= 1900 && parsedYear <= 2200
      ? getDaysInEthiopicMonth(parsedYear, ecDraft.month)
      : ecDraft.month === 13
        ? 6
        : 30;

  const commitEcChange = (nextMonth: number, nextDayRaw: string, nextYearRaw: string) => {
    const yearNum = Number.parseInt(nextYearRaw, 10);
    const dayNum = Number.parseInt(nextDayRaw, 10);

    if (nextYearRaw.trim() === '' || nextDayRaw.trim() === '') {
      setEcDraft({
        lastSyncedIso: normalizedIso,
        month: nextMonth,
        day: nextDayRaw,
        year: nextYearRaw,
        ecError: t('tenants:calendar.incompleteEcDate'),
      });
      return;
    }

    if (!Number.isInteger(yearNum) || yearNum < 1900 || yearNum > 2200) {
      setEcDraft({
        lastSyncedIso: normalizedIso,
        month: nextMonth,
        day: nextDayRaw,
        year: nextYearRaw,
        ecError: t('tenants:calendar.invalidEcYear'),
      });
      return;
    }

    const maxDay = getDaysInEthiopicMonth(yearNum, nextMonth);
    if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > maxDay) {
      setEcDraft({
        lastSyncedIso: normalizedIso,
        month: nextMonth,
        day: nextDayRaw,
        year: nextYearRaw,
        ecError: t('tenants:calendar.invalidEcDay', { max: maxDay }),
      });
      return;
    }

    const convertedIso = ethiopicToGregorianIso(yearNum, nextMonth, dayNum);
    if (!convertedIso) {
      setEcDraft({
        lastSyncedIso: normalizedIso,
        month: nextMonth,
        day: nextDayRaw,
        year: nextYearRaw,
        ecError: t('tenants:calendar.invalidEcDate'),
      });
      return;
    }

    setEcDraft({
      lastSyncedIso: convertedIso,
      month: nextMonth,
      day: String(dayNum),
      year: String(yearNum),
      ecError: null,
    });
    onIsoChange(convertedIso);
  };

  const handleGregorianChange = (nextIso: string) => {
    setEcDraft(buildEcDraft(nextIso));
    onIsoChange(nextIso);
  };

  const combinedError = errorMessage || ecDraft.ecError || undefined;

  return (
    <Box
      role="group"
      aria-labelledby={groupId}
      sx={{
        border: 1,
        borderColor: combinedError ? 'error.main' : 'divider',
        borderRadius: 1.5,
        p: 1.5,
        bgcolor: 'background.paper',
      }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.25 }}>
        <Typography id={groupId} variant="subtitle2" sx={{ fontWeight: 600 }}>
          {label}
          {required ? ' *' : ''}
        </Typography>
        <Chip size="small" variant="outlined" label={t('tenants:calendar.dualBadge')} />
      </Stack>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'minmax(170px, 0.9fr) minmax(240px, 1.35fr)' },
          gap: 1.5,
          alignItems: 'start',
        }}
      >
        <TextField
          type="date"
          size="small"
          fullWidth
          disabled={disabled}
          label={t('tenants:calendar.gregorianLabel')}
          value={normalizedIso}
          onChange={(e) => handleGregorianChange(e.target.value)}
          onBlur={onBlur}
          error={Boolean(errorMessage)}
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: {
              style: { fontVariantNumeric: 'tabular-nums' },
            },
          }}
        />

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'minmax(115px, 1.4fr) minmax(66px, 0.7fr) minmax(82px, 0.9fr)',
            gap: 1,
          }}
        >
          <TextField
            select
            size="small"
            disabled={disabled}
            label={t('tenants:calendar.ethiopianMonthLabel')}
            value={ecDraft.month}
            onChange={(e) => commitEcChange(Number(e.target.value), ecDraft.day, ecDraft.year)}
            onBlur={onBlur}
            error={Boolean(ecDraft.ecError)}
          >
            {monthOptions.map((option) => (
              <MenuItem key={option.month} value={option.month}>
                {option.label}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            type="number"
            size="small"
            disabled={disabled}
            label={t('tenants:calendar.ethiopianDayLabel')}
            value={ecDraft.day}
            onChange={(e) => commitEcChange(ecDraft.month, e.target.value, ecDraft.year)}
            onBlur={onBlur}
            error={Boolean(ecDraft.ecError)}
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: {
                min: 1,
                max: maxDaysInCurrentMonth,
                style: { fontVariantNumeric: 'tabular-nums' },
              },
            }}
          />

          <TextField
            type="number"
            size="small"
            disabled={disabled}
            label={t('tenants:calendar.ethiopianYearLabel')}
            value={ecDraft.year}
            onChange={(e) => commitEcChange(ecDraft.month, ecDraft.day, e.target.value)}
            onBlur={onBlur}
            error={Boolean(ecDraft.ecError)}
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: {
                min: 1900,
                max: 2200,
                style: { fontVariantNumeric: 'tabular-nums' },
              },
            }}
          />
        </Box>
      </Box>

      {combinedError ? (
        <FormHelperText error sx={{ mt: 0.75, mx: 0 }}>
          {combinedError}
        </FormHelperText>
      ) : null}
    </Box>
  );
}

/**
 * Side-by-side Gregorian (GC) and Ethiopian (EC) calendar input bound to an ISO date field.
 */
export function DualCalendarDateField<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues extends FieldValues = TFieldValues,
>({
  name,
  control,
  label,
  required,
  disabled,
  onDateChange,
}: DualCalendarDateFieldProps<TFieldValues, TName, TTransformedValues>) {
  const { t: tValidation } = useTranslation('validation');

  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <DualCalendarRow
          label={label}
          isoValue={typeof field.value === 'string' ? field.value : ''}
          errorMessage={translateValidationMessage(tValidation, fieldState.error?.message)}
          required={required}
          disabled={disabled}
          onIsoChange={(nextIso) => {
            field.onChange(nextIso);
            onDateChange?.(nextIso);
          }}
          onBlur={field.onBlur}
        />
      )}
    />
  );
}
