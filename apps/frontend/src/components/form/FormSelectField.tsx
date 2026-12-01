import { MenuItem, TextField, type TextFieldProps } from '@mui/material';
import { type Control, Controller, type FieldPath, type FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { translateValidationMessage } from '../../i18n/translate-validation.ts';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface FormSelectFieldProps<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues extends FieldValues = TFieldValues,
> extends Omit<
  TextFieldProps,
  'name' | 'select' | 'value' | 'onChange' | 'onBlur' | 'defaultValue' | 'children'
> {
  name: TName;
  control: Control<TFieldValues, unknown, TTransformedValues>;
  options: SelectOption[];
  emptyOptionLabel?: string;
  onValueChange?: (value: string) => void;
}

/**
 * Controlled MUI Select TextField bound to React Hook Form with typed options.
 */
export function FormSelectField<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues extends FieldValues = TFieldValues,
>({
  name,
  control,
  options,
  emptyOptionLabel,
  helperText,
  onValueChange,
  ...textFieldProps
}: FormSelectFieldProps<TFieldValues, TName, TTransformedValues>) {
  const { t: tValidation } = useTranslation('validation');

  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <TextField
          {...textFieldProps}
          {...field}
          select
          value={field.value ?? ''}
          onChange={(event) => {
            field.onChange(event);
            onValueChange?.(event.target.value);
          }}
          error={Boolean(fieldState.error)}
          helperText={
            translateValidationMessage(tValidation, fieldState.error?.message) ?? helperText
          }
          fullWidth={textFieldProps.fullWidth ?? true}
        >
          {emptyOptionLabel !== undefined ? <MenuItem value="">{emptyOptionLabel}</MenuItem> : null}
          {options.map((option) => (
            <MenuItem key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </MenuItem>
          ))}
        </TextField>
      )}
    />
  );
}
