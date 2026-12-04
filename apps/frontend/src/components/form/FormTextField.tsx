import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import { IconButton, InputAdornment, TextField, type TextFieldProps } from '@mui/material';
import { useState } from 'react';
import { type Control, Controller, type FieldPath, type FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { translateValidationMessage } from '../../i18n/translate-validation.ts';

interface FormTextFieldProps<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues extends FieldValues = TFieldValues,
> extends Omit<TextFieldProps, 'name' | 'value' | 'onChange' | 'onBlur' | 'defaultValue'> {
  name: TName;
  control: Control<TFieldValues, unknown, TTransformedValues>;
  enablePasswordToggle?: boolean;
}

/**
 * Controlled MUI TextField bound to React Hook Form with automatic date label shrinking
 * and optional accessible password visibility toggling.
 */
export function FormTextField<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues extends FieldValues = TFieldValues,
>({
  name,
  control,
  type,
  error,
  helperText,
  enablePasswordToggle = false,
  slotProps,
  ...textFieldProps
}: FormTextFieldProps<TFieldValues, TName, TTransformedValues>) {
  const { t: tCommon } = useTranslation('common');
  const { t: tValidation } = useTranslation('validation');
  const [showPassword, setShowPassword] = useState(false);

  const isPasswordToggle = type === 'password' && enablePasswordToggle;
  const resolvedType = isPasswordToggle ? (showPassword ? 'text' : 'password') : type;
  const isNativePicker = type === 'date' || type === 'month' || type === 'time';

  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <TextField
          {...textFieldProps}
          {...field}
          type={resolvedType}
          value={field.value ?? ''}
          error={Boolean(error || fieldState.error)}
          helperText={
            translateValidationMessage(tValidation, fieldState.error?.message) ?? helperText
          }
          fullWidth={textFieldProps.fullWidth ?? true}
          slotProps={{
            ...slotProps,
            ...(isNativePicker
              ? {
                  inputLabel: {
                    shrink: true,
                    ...(typeof slotProps?.inputLabel === 'object' ? slotProps.inputLabel : {}),
                  },
                }
              : {}),
            ...(isPasswordToggle
              ? {
                  input: {
                    ...(typeof slotProps?.input === 'object' ? slotProps.input : {}),
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          type="button"
                          aria-label={
                            showPassword
                              ? tCommon('actions.hidePassword')
                              : tCommon('actions.showPassword')
                          }
                          aria-pressed={showPassword}
                          onClick={() => setShowPassword((prev) => !prev)}
                          edge="end"
                        >
                          {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  },
                }
              : {}),
          }}
        />
      )}
    />
  );
}
