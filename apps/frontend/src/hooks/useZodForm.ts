import { zodResolver } from '@hookform/resolvers/zod';
import {
  type FieldValues,
  type Resolver,
  useForm,
  type UseFormProps,
  type UseFormReturn,
} from 'react-hook-form';
import type { z } from 'zod';

/**
 * Typed React Hook Form wrapper for Zod schemas (supporting coerced and defaulted inputs).
 */
export function useZodForm<TOutput extends FieldValues, TInput extends FieldValues = TOutput>(
  schema: z.ZodType<TOutput, TInput>,
  options?: Omit<UseFormProps<TInput, unknown, TOutput>, 'resolver'>,
): UseFormReturn<TInput, unknown, TOutput> {
  return useForm<TInput, unknown, TOutput>({
    mode: 'onBlur',
    reValidateMode: 'onChange',
    ...options,
    resolver: zodResolver(schema as unknown as z.ZodType<TOutput, TInput>) as unknown as Resolver<
      TInput,
      unknown,
      TOutput
    >,
  });
}
