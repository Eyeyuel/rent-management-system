import { Autocomplete, Box, InputAdornment, TextField, Typography } from '@mui/material';
import { ETHIOPIAN_BANKS } from '@rent/shared-types';
import { type Control, Controller, type FieldPath, type FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { translateValidationMessage } from '../../i18n/translate-validation.ts';
import { BankIcon } from './BankIcon.tsx';

interface BankAutocompleteFieldProps<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues extends FieldValues = TFieldValues,
> {
  name: TName;
  control: Control<TFieldValues, unknown, TTransformedValues>;
  label: string;
  placeholder: string;
  required?: boolean;
  disabled?: boolean;
}

export function BankAutocompleteField<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues extends FieldValues = TFieldValues,
>({
  name,
  control,
  label,
  placeholder,
  required = false,
  disabled = false,
}: BankAutocompleteFieldProps<TFieldValues, TName, TTransformedValues>) {
  const { t: tValidation } = useTranslation('validation');

  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => {
        const textValue = typeof field.value === 'string' ? field.value : '';
        return (
          <Autocomplete<string, false, false, true>
            freeSolo
            disabled={disabled}
            options={[...ETHIOPIAN_BANKS]}
            value={textValue || null}
            inputValue={textValue}
            onChange={(_e, next) => field.onChange(next ?? '')}
            onInputChange={(_e, next) => field.onChange(next)}
            renderOption={(props, option) => {
              const { key, ...optionProps } = props;
              return (
                <Box
                  component="li"
                  key={key}
                  {...optionProps}
                  sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}
                >
                  <BankIcon bankName={option} size={22} />
                  <Typography variant="body2" noWrap>
                    {option}
                  </Typography>
                </Box>
              );
            }}
            renderInput={(params) => (
              <TextField
                {...params}
                label={label}
                placeholder={placeholder}
                required={required}
                size="small"
                error={Boolean(fieldState.error)}
                helperText={
                  fieldState.error?.message
                    ? translateValidationMessage(tValidation, fieldState.error.message)
                    : undefined
                }
                slotProps={{
                  ...params.slotProps,
                  input: {
                    ...params.slotProps.input,
                    startAdornment: textValue.trim() ? (
                      <>
                        <InputAdornment position="start" sx={{ mr: 0.25 }}>
                          <BankIcon bankName={textValue} size={20} />
                        </InputAdornment>
                        {params.slotProps.input.startAdornment}
                      </>
                    ) : (
                      params.slotProps.input.startAdornment
                    ),
                  },
                }}
              />
            )}
          />
        );
      }}
    />
  );
}
