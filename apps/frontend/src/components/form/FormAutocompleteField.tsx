import { Autocomplete, TextField } from '@mui/material';
import type { HTMLAttributes, ReactNode } from 'react';
import { type Control, Controller, type FieldPath, type FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { translateValidationMessage } from '../../i18n/translate-validation.ts';

interface FormAutocompleteFieldProps<
  TOption,
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues extends FieldValues = TFieldValues,
> {
  name: TName;
  control: Control<TFieldValues, unknown, TTransformedValues>;
  label: string;
  options: TOption[];
  getOptionValue: (option: TOption) => string;
  getOptionLabel: (option: TOption) => string;
  getOptionSearchText?: (option: TOption) => string;
  renderOption?: (props: HTMLAttributes<HTMLLIElement>, option: TOption) => ReactNode;
  placeholder?: string;
  noOptionsText?: string;
  helperText?: string;
  required?: boolean;
  disabled?: boolean;
  onValueChange?: (value: string) => void;
}

/**
 * Searchable single-select MUI Autocomplete bound to React Hook Form.
 * Opens the full option list on focus and filters interactively across custom search text.
 */
export function FormAutocompleteField<
  TOption,
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues extends FieldValues = TFieldValues,
>({
  name,
  control,
  label,
  options,
  getOptionValue,
  getOptionLabel,
  getOptionSearchText,
  renderOption,
  placeholder,
  noOptionsText,
  helperText,
  required = false,
  disabled = false,
  onValueChange,
}: FormAutocompleteFieldProps<TOption, TFieldValues, TName, TTransformedValues>) {
  const { t: tValidation } = useTranslation('validation');

  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => {
        const selectedOption =
          options.find((opt) => getOptionValue(opt) === (field.value ?? '')) ?? null;

        return (
          <Autocomplete<TOption, false, false, false>
            options={options}
            value={selectedOption}
            disabled={disabled}
            openOnFocus
            autoHighlight
            clearOnEscape
            fullWidth
            noOptionsText={noOptionsText}
            getOptionLabel={getOptionLabel}
            isOptionEqualToValue={(a, b) => getOptionValue(a) === getOptionValue(b)}
            filterOptions={(opts, state) => {
              const query = state.inputValue.trim().toLowerCase();
              if (!query) return opts;
              return opts.filter((option) => {
                const haystack = (
                  getOptionSearchText ? getOptionSearchText(option) : getOptionLabel(option)
                ).toLowerCase();
                return haystack.includes(query);
              });
            }}
            onChange={(_, nextOption) => {
              const nextValue = nextOption ? getOptionValue(nextOption) : '';
              field.onChange(nextValue);
              onValueChange?.(nextValue);
            }}
            onBlur={field.onBlur}
            renderOption={
              renderOption
                ? (props, option) => {
                    const { key: optionKey, ...liProps } =
                      props as HTMLAttributes<HTMLLIElement> & {
                        key?: string;
                      };
                    return (
                      <li key={optionKey ?? getOptionValue(option)} {...liProps}>
                        {renderOption(liProps, option)}
                      </li>
                    );
                  }
                : undefined
            }
            renderInput={(params) => (
              <TextField
                {...params}
                label={label}
                placeholder={placeholder}
                required={required}
                error={Boolean(fieldState.error)}
                helperText={
                  translateValidationMessage(tValidation, fieldState.error?.message) ?? helperText
                }
                fullWidth
              />
            )}
          />
        );
      }}
    />
  );
}
